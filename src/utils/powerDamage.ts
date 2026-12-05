import type { Ability, Character } from '../types/character';
import type { WeaponData } from '../types/gameData';

/**
 * Reading the damage a power deals out of its Hit text, so the card can show the
 * actual roll ("2d6+3") next to the attack modifier instead of making the player
 * look up their weapon's die and add it themselves.
 *
 * Hit text is prose, but its opening is remarkably regular: 1,253 of the 1,260
 * damage-dealing Hit lines in the data START with the damage expression —
 * "2[W] + Charisma modifier damage, and …", "1d8 + Wisdom modifier radiant damage".
 * So only an expression at the very start is read. The seven that bury it mid-
 * sentence ("…pull the target 4 squares, and it takes 2[W]…", "1st level 3[W]…")
 * are skipped rather than guessed at — they still read fine in the text above.
 *
 * Only the PRIMARY Hit line is read. Secondary/tertiary stages, Miss ("half
 * damage"), and damage written into Effect text are left as prose.
 */

const ABILITY_BY_WORD: Record<string, Ability> = {
  strength: 'str',
  constitution: 'con',
  dexterity: 'dex',
  intelligence: 'int',
  wisdom: 'wis',
  charisma: 'cha',
};

export interface DamageExpression {
  /** The N in "N[W]"; 0 for a power that rolls fixed dice instead of the weapon. */
  weaponDice: number;
  /** Fixed dice on top of (or instead of) the weapon dice, e.g. ['1d8']. */
  dice: string[];
  /** Ability modifiers added, in the order written (a few powers add two). */
  abilities: Ability[];
  /** "+ half your level" — a handful of powers say this. */
  halfLevel: boolean;
  /** A literal "+ N". */
  flat: number;
}

const LEAD = String.raw`(\d+)\[W\]|(\d+d\d+)`;
const TERM = String.raw`\s*\+\s*(?:(\d+)\[W\]|(\d+d\d+)|(?:your\s+)?(strength|constitution|dexterity|intelligence|wisdom|charisma)\s*modifier|(half your level)|(\d+)(?!\s*(?:d\d|\[)))`;

/** Parse an expression that starts at position 0 of `text`. */
function parseExpressionAtStart(text: string): DamageExpression | null {
  const lead = new RegExp(`^\\s*(?:${LEAD})`, 'i').exec(text);
  if (!lead) return null;

  const expr: DamageExpression = { weaponDice: 0, dice: [], abilities: [], halfLevel: false, flat: 0 };
  if (lead[1]) expr.weaponDice = Number(lead[1]);
  else expr.dice.push(lead[2].toLowerCase());

  const term = new RegExp(`^${TERM}`, 'i');
  let rest = text.slice(lead[0].length);
  for (let m = term.exec(rest); m; m = term.exec(rest)) {
    if (m[1]) expr.weaponDice += Number(m[1]);
    else if (m[2]) expr.dice.push(m[2].toLowerCase());
    else if (m[3]) expr.abilities.push(ABILITY_BY_WORD[m[3].toLowerCase()]);
    else if (m[4]) expr.halfLevel = true;
    else if (m[5]) expr.flat += Number(m[5]);
    rest = rest.slice(m[0].length);
  }
  return expr;
}

/** An override that names only dice ("Increase damage to 2[W]") changes the dice and
 *  keeps the base expression's modifiers; one that names modifiers replaces it all. */
function applyOverride(base: DamageExpression, over: DamageExpression): DamageExpression {
  const diceOnly = over.abilities.length === 0 && !over.halfLevel && over.flat === 0;
  return diceOnly ? { ...base, weaponDice: over.weaponDice, dice: over.dice } : over;
}

/**
 * The damage expression for `hit` at the character's level, or null when the Hit
 * text doesn't open with one.
 *
 * At-will (and some other) powers scale in the same line: "1[W] + Strength modifier
 * damage … Level 21: 2[W] + Strength modifier damage." or, in PHB1 phrasing,
 * "Increase damage to 2[W] at 21st level." The highest step at or below the
 * character's level wins.
 */
export function parseHitDamage(hit: string | undefined, level: number): DamageExpression | null {
  if (!hit) return null;
  const base = parseExpressionAtStart(hit);
  if (!base) return null;

  let best: { level: number; expr: DamageExpression } | null = null;
  const consider = (lvl: number, text: string) => {
    if (lvl > level || (best && best.level >= lvl)) return;
    const expr = parseExpressionAtStart(text);
    if (expr) best = { level: lvl, expr };
  };

  for (const m of hit.matchAll(/Level\s+(\d+)\s*:\s*/gi)) {
    consider(Number(m[1]), hit.slice((m.index ?? 0) + m[0].length));
  }
  for (const m of hit.matchAll(/Increase damage to\s+(.+?)\s+at\s+(\d+)(?:st|nd|rd|th) level/gi)) {
    consider(Number(m[2]), m[1]);
  }

  return best ? applyOverride(base, (best as { expr: DamageExpression }).expr) : base;
}

// ── Dice arithmetic ─────────────────────────────────────────────────────────

/** "1d8" × 2 → "2d8"; "2d4" × 3 → "6d4". Returns null for a die string it can't read. */
export function multiplyDice(die: string, times: number): string | null {
  const m = /^(\d+)d(\d+)$/i.exec(die.trim());
  if (!m || times <= 0) return null;
  return `${Number(m[1]) * times}d${m[2]}`;
}

/** Combine same-sized dice and order largest die first: ['2d8','1d6','1d8'] → '3d8+1d6'. */
export function combineDice(dice: string[]): string {
  const bySize = new Map<number, number>();
  for (const d of dice) {
    const m = /^(\d+)d(\d+)$/i.exec(d);
    if (!m) continue;
    const size = Number(m[2]);
    bySize.set(size, (bySize.get(size) ?? 0) + Number(m[1]));
  }
  return [...bySize.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([size, count]) => `${count}d${size}`)
    .join('+');
}

/** "2d6" + 3 → "2d6+3"; + 0 → "2d6"; − 1 → "2d6-1". */
export function formatDamage(dice: string, flat: number): string {
  if (!dice) return String(flat);
  if (flat === 0) return dice;
  return `${dice}${flat > 0 ? '+' : ''}${flat}`;
}

// ── Weapon-specific damage bonuses ──────────────────────────────────────────

/**
 * Feat damage bonuses tied to a weapon group. Shared by the basic-attack cards in
 * `CombatActionsPanel` and the power-card damage rows, so the two can't disagree
 * about a dwarf's axe.
 */
export function weaponFeatDamageBonus(
  weapon: WeaponData,
  character: Character,
): { bonus: number; source: string } {
  const feats = character.selectedFeatIds;
  const props = weapon.properties.map((p) => p.toLowerCase());
  const nameLower = weapon.name.toLowerCase();
  const level = character.level;
  let bonus = 0;
  let source = '';

  // Dwarven Weapon Training: +2 damage with axes and hammers
  if (feats.includes('dwarven-weapon-training') && (props.includes('axe') || props.includes('hammer'))) {
    bonus += 2;
    source = 'Dwarven Weapon Training';
  }

  // Eladrin Soldier: +2 damage with longswords and spears
  if (feats.includes('eladrin-soldier') && (nameLower === 'longsword' || props.includes('spear'))) {
    bonus += 2;
    source = source ? `${source}, Eladrin Soldier` : 'Eladrin Soldier';
  }

  // Goliath Greatweapon Prowess: +2/+3/+4 damage with two-handed simple/military melee weapons
  if (feats.includes('goliath-greatweapon-prowess') &&
      props.includes('two-handed') &&
      (weapon.category === 'Simple Melee' || weapon.category === 'Military Melee')) {
    const gwpBonus = level >= 21 ? 4 : level >= 11 ? 3 : 2;
    bonus += gwpBonus;
    source = source ? `${source}, Goliath Greatweapon` : 'Goliath Greatweapon';
  }

  return { bonus, source };
}
