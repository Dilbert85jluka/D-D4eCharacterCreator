import type { Ability, PowerUsage, PowerAction } from './character';
export type { PowerUsage, PowerAction };

export interface RacialSkillBonus {
  skillId: string;
  bonus: number;
}

export interface RacialTrait {
  name: string;
  description: string;
  /** Source book abbreviation: "PHB", "PHB2", "PHB3", "HotFK", "HotFL", "DSCS", "FRPG", etc. */
  source?: string;
  /** True if the bonus is situational ("+1 when bloodied", "+5 vs poison saves") — displayed but NOT auto-applied */
  conditional?: boolean;
  /** Optional link to a PowerData id. When set, the trait's full power (action, range, effect, etc.)
   *  is rendered as a card beneath the trait on the Racial Features panel — so a trait that "grants"
   *  or "refers to" a power (e.g. a homebrew race trait pointing at druid-meld-into-stone) doesn't
   *  require the player to look the power up. For homebrew races, an exact trait-name → power-name
   *  match also resolves automatically when powerId is absent (see RacialFeaturesPanel). */
  powerId?: string;
}

/** Sub-race option (e.g. Shifter → Longtooth or Razorclaw) */
export interface SubraceData {
  id: string;
  name: string;
  abilityBonuses: Partial<Record<Ability, number>>;
  abilityBonusOptions?: { amount: number; options: Ability[] };
  skillBonuses?: RacialSkillBonus[];
  traits: RacialTrait[];
  racialPowerIds: string[];
}

export interface RaceData {
  id: string;
  name: string;
  size: 'Tiny' | 'Small' | 'Medium';
  speed: number;
  vision: 'Normal' | 'Low-light' | 'Darkvision';
  languages: string[];
  /** Always-applied ability bonuses (e.g. Elf always gets +2 DEX) */
  abilityBonuses: Partial<Record<Ability, number>>;
  /** Optional second ability bonus where the player chooses between two options */
  abilityBonusOptions?: { amount: number; options: Ability[] };
  skillBonuses: RacialSkillBonus[];
  traits: RacialTrait[];
  racialPowerIds: string[];
  bonusAtWill?: boolean; // Half-Elf
  bonusFeat?: boolean;   // Human
  bonusSkill?: boolean;  // Human, Eladrin
  /** If set, the bonus skill must be chosen from this list (e.g. Eladrin Education).
   *  If absent, bonus skill is chosen from the class skill list (e.g. Human). */
  bonusSkillOptions?: string[];
  /** If set, the bonus language must be chosen from this specific set (e.g. Goliath: Dwarven or Giant).
   *  If absent, bonus language is chosen from the full CHOOSABLE_LANGUAGES list. */
  bonusLanguageOptions?: string[];
  /** Racial bonus to Fortitude defense (e.g. Human +1) */
  fortitudeBonus?: number;
  /** Racial bonus to Reflex defense (e.g. Human +1) */
  reflexBonus?: number;
  /** Racial bonus to Will defense (e.g. Goliath Mountain's Tenacity: +1) */
  willBonus?: number;
  /** Racial bonus to initiative (e.g. Githzerai Danger Sense: +2) */
  initiativeBonus?: number;
  /** Racial bonus to healing surges per day (e.g. Minotaur Vitality: +1) */
  surgesPerDayBonus?: number;
  /** Sub-race options (e.g. Shifter has Longtooth/Razorclaw). Player must choose one during creation. */
  subraces?: SubraceData[];
}

export interface ClassFeature {
  name: string;
  description: string;
  level: number;
}

/**
 * A class feature that changes how this class's weapons behave.
 *
 * Covers Fighter Weapon Talent (+1 attack with any weapon you're proficient
 * with) and Rogue Weapon Talent (+1 attack with daggers; shuriken damage die
 * d6 instead of d4) with one shape, so `CombatActionsPanel` has a single code
 * path instead of a `classId === …` check per class.
 */
export interface ClassWeaponTalent {
  /** Attack-roll bonus. */
  attackBonus?: number;
  /**
   * Restrict `attackBonus` to these weapon names (case-insensitive, matched
   * against `WeaponData.name`). Omit to apply to every weapon — which is what
   * the Fighter's talent does, gated by `requiresProficiency` instead.
   */
  attackWeaponNames?: string[];
  /** Fighter Weapon Talent applies only to weapons you are proficient with. */
  requiresProficiency?: boolean;
  /** Weapon names whose damage die this feature replaces. */
  damageDieWeaponNames?: string[];
  /** Replacement die, e.g. 'd6' — the dice COUNT from the weapon is kept. */
  damageDie?: string;
  /** Short label for the attack breakdown line, e.g. "talent". */
  label: string;
}

export interface ClassData {
  id: string;
  name: string;
  role: 'Controller' | 'Defender' | 'Leader' | 'Striker';
  powerSource: 'Arcane' | 'Divine' | 'Martial' | 'Primal' | 'Psionic';
  keyAbilities: Ability[];
  armorProficiencies: string[];
  weaponProficiencies: string[];
  shieldProficiency: boolean;
  implements?: string[];
  hpAtFirstLevel: number;
  hpPerLevel: number;
  healingSurgesPerDay: number;
  fortitudeBonus: number;
  reflexBonus: number;
  willBonus: number;
  trainedSkillCount: number;
  availableSkills: string[];
  /** Skills automatically trained with no player choice (e.g. Rogue → Stealth + Thievery) */
  mandatorySkills?: string[];
  /** Player must choose exactly one from this list as an additional mandatory trained skill (e.g. Ranger → Dungeoneering or Nature) */
  mandatorySkillChoice?: string[];
  /**
   * Bonus to UNTRAINED skill checks granted by a class feature — Bard's Skill
   * Versatility ("You gain a +1 bonus to untrained skill checks", PHB2).
   *
   * Data-driven rather than a `classId === 'bard'` check in the derived-stats
   * hook, matching how racial defence bonuses were moved off hardcoded race IDs.
   * It stacks with Jack of All Trades: that feat grants a "+2 FEAT bonus" while
   * Skill Versatility is untyped, and untyped bonuses stack in 4e.
   */
  untrainedSkillBonus?: number;
  /** Label for `untrainedSkillBonus` in the skill breakdown (the feature's name). */
  untrainedSkillBonusSource?: string;
  /**
   * Flat initiative bonus from a class feature — Warlord's Combat Leader
   * ("You and each ally within 10 squares who can see and hear you gain a +2
   * power bonus to initiative", PHB).
   *
   * Only the SELF half is modelled. The ally half needs a party-buff concept
   * the sheet does not have; see the note in CLAUDE.md.
   */
  initiativeBonus?: number;
  /** Name of the class feature granting `initiativeBonus`. */
  initiativeBonusSource?: string;
  /** Weapon-specific attack / damage perks from a class feature. */
  weaponTalent?: ClassWeaponTalent;
  atWillPowerCount: number;
  encounterPowerCount: number;
  dailyPowerCount: number;
  features: ClassFeature[];
  /** Auto-granted class power IDs (analogous to racialPowerIds on RaceData).
   *  These powers are given to all characters of this class and displayed in Class Features. */
  classPowerIds?: string[];
}

export interface PowerData {
  id: string;
  name: string;
  classId: string;
  level: number;
  usage: PowerUsage;
  /** 'attack' = standard attack power; 'utility' = non-attack support/buff power; 'channel-divinity' = Channel Divinity class feature power. Defaults to 'attack' when omitted. */
  powerType?: 'attack' | 'utility' | 'channel-divinity';
  actionType: PowerAction;
  /** Range/delivery: e.g. 'Melee weapon', 'Ranged 10', 'Close burst 2', 'Close blast 3', 'Area burst 1 within 10 squares', 'Personal' */
  range?: string;
  keywords: string[];
  attackAbility?: Ability;
  defense?: 'AC' | 'Fortitude' | 'Reflex' | 'Will';
  weaponMultiplier?: string;
  requirement?: string;
  trigger?: string;
  target?: string;
  attack?: string;
  hit?: string;
  miss?: string;
  effect?: string;
  /** Secondary attack stage — for powers with chained secondary attacks (e.g. Thunder Ram Assault). All optional; render only if at least one is present. */
  secondaryTarget?: string;
  secondaryAttack?: string;
  secondaryHit?: string;
  secondaryMiss?: string;
  secondaryEffect?: string;
  /** Tertiary attack stage — rare 3-step chains (e.g. Druid's Ferocious Maul). */
  tertiaryTarget?: string;
  tertiaryAttack?: string;
  tertiaryHit?: string;
  tertiaryMiss?: string;
  tertiaryEffect?: string;
  special?: string;
  flavor?: string;
  /** True for wizard cantrips (Ghost Sound, Light, Mage Hand, Prestidigitation).
   *  Auto-granted class features — level 0, never consume power slots. */
  cantrip?: boolean;
  /** For warlock pact boon powers: which pact grants this power.
   *  Auto-granted class features — level 0, never consume power slots. */
  pactBoon?: 'infernal' | 'fey' | 'star';
  /**
   * Warlock only — the pact this ATTACK power belongs to.
   *
   * Deliberately separate from `pactBoon` above: a boon is auto-granted and
   * filtered out of every power picker, whereas a pact at-will is a real
   * selectable power. Reusing `pactBoon` for these would make Eyebite,
   * Hellish Rebuke and Dire Radiance vanish from the pickers.
   *
   * Sourced from the PHB Warlock class entry in iws.mx (`class7`), which
   * names each pact's spell outright: Fey Pact "Eyebite: You know the eyebite
   * spell", Infernal Pact → hellish rebuke, Star Pact → dire radiance.
   * Eldritch Blast is listed under "Class features", not under a pact, so it
   * carries no `pact` value.
   */
  pact?: 'infernal' | 'fey' | 'star';
  /** Avenger: which censure grants this auto-grant power */
  censure?: 'pursuit' | 'retribution';
  /** Barbarian: which feral might grants this auto-grant power */
  feralMight?: 'rageblood' | 'thaneborn';
  /** Sorcerer: which spell source grants this auto-grant power */
  sorcererSource?: 'dragon' | 'wild';
}

export interface FeatPrerequisites {
  minLevel?: number;
  race?: string[];
  class?: string[];
  abilities?: Partial<Record<Ability, number>>;
  trainedSkill?: string[];
  proficiency?: string;
  otherFeat?: string;
  /** True if the character must already have taken any multiclass feat */
  anyMulticlassFeat?: boolean;
  /** Deity ID the character must worship (e.g. 'bahamut') */
  deity?: string;
}

/** Passive stat bonuses a feat grants when selected. Applied in useCharacterDerived. */
export interface FeatBonuses {
  /** Flat feat bonus to Fortitude defense */
  fortitude?: number;
  /** Flat feat bonus to Reflex defense */
  reflex?: number;
  /** Flat feat bonus to Will defense */
  will?: number;
  /** Flat feat bonus to AC */
  ac?: number;
  /** Flat feat bonus to initiative checks */
  initiative?: number;
  /** Flat bonus to speed */
  speed?: number;
  /** Extra max HP */
  hp?: number;
  /** Extra healing surges per day */
  surgesPerDay?: number;
  /** Bonus to specific skills — keyed by skill ID (e.g. { perception: 2 }) */
  skills?: Partial<Record<string, number>>;
  /** Flat bonus to all saving throws */
  savingThrowBonus?: number;
  /**
   * If set, the `ac` bonus only applies when the character is wearing this armor type.
   * Matches ArmorData.type (e.g. 'Chainmail', 'Hide', 'Plate', 'Scale').
   * Used for Armor Specialization feats.
   */
  acArmorCondition?: string;
  /**
   * If true, the numeric bonuses above scale upward with character tier:
   *   — defense / ac / initiative bonuses: +1 at 11th level, +1 again at 21st level
   *   — hp bonus: +5 at 11th level, +5 again at 21st level
   *   — speed / surgesPerDay: does NOT scale (always flat)
   * Used for feats like Great Fortitude (+2/+3/+4) and Toughness (+5/+10/+15).
   */
  tieredBonus?: boolean;
}

export interface FeatData {
  id: string;
  name: string;
  tier: 'Heroic' | 'Paragon' | 'Epic';
  prerequisites: FeatPrerequisites;
  benefit: string;
  special?: string;
  /** Passive stat bonuses this feat grants (applied automatically in derived stats) */
  bonuses?: FeatBonuses;
  /** For multiclass feats: the classId of the secondary class this feat enables */
  multiclassFor?: string;
  /** For MC feats: skill ID auto-granted (no choice needed), e.g. 'arcana' for Arcane Initiate */
  mcFixedSkill?: string;
  /** For MC feats: ordered list of proficiency strings the player must pick from */
  mcProficiencyChoices?: string[];
  /** For MC feats: a single fixed proficiency granted (no choice), e.g. 'Hand Crossbow' */
  mcFixedProficiency?: string;
  /** Power IDs granted by this feat (e.g. deity Channel Divinity powers) */
  grantedPowerIds?: string[];
  /** Languages the feat teaches outright, by display name ("Elven" for Fey Bond).
   *  Feats that let you CHOOSE languages (Linguist) go through featChoices instead. */
  grantedLanguages?: string[];
  /**
   * Powers a multiclass feat hands you from its secondary class.
   *
   * Separate from `grantedPowerIds` because a multiclass feat almost always
   * changes HOW OFTEN you may use the power: Arcane Initiate gives you a
   * wizard AT-WILL and lets you use it once per ENCOUNTER, Initiate of the
   * Faith gives you the cleric's encounter-usage Healing Word once per DAY.
   * `grantedPowerIds` has no way to say that, so a power routed through it
   * would show up on the sheet with the wrong recharge.
   *
   * An entry is either a fixed grant (`powerId`) or a player choice
   * (`choose`). At most ONE entry per feat may carry `choose` — the chosen
   * power is stored on the character keyed by feat id alone.
   */
  mcGrantedPowers?: McGrantedPower[];
}

/** One power granted by a multiclass feat. See `FeatData.mcGrantedPowers`. */
export interface McGrantedPower {
  /**
   * How the FEAT lets you use the power. Overrides the source power's own
   * `usage`, which describes how the secondary class uses it.
   */
  usage: 'at-will' | 'encounter' | 'daily';
  /** Fixed grant: exactly this power. Mutually exclusive with `choose`. */
  powerId?: string;
  /** Player choice: pick one power matching this filter. */
  choose?: McPowerChoice;
  /** Shown on the power slot, e.g. "Arcane Initiate — Wizard at-will". */
  label: string;
  /** Extra rule text shown under the slot (e.g. psion "can't be augmented"). */
  note?: string;
}

/** The set of powers a multiclass feat lets the player choose between. */
export interface McPowerChoice {
  /** Secondary class to draw from. */
  classId: string;
  /** Restrict to powers with this usage in the SOURCE class (e.g. at-will). */
  fromUsage?: 'at-will' | 'encounter' | 'daily';
  /** Highest source-power level selectable. */
  maxLevel?: number;
  /** Exclude utility powers — most of these feats say "at-will attack power". */
  attackOnly?: boolean;
  /** Power must carry this keyword (druid: 'Beast Form'). */
  requiredKeyword?: string;
  /**
   * Explicit candidates, for choices a level/usage filter can't express —
   * the monk's two Flurry of Blows powers, the shaman's companion-spirit
   * at-wills. Takes precedence over the filter fields above.
   */
  powerIds?: string[];
}

export interface SkillData {
  id: string;
  name: string;
  keyAbility: Ability;
  armorPenalty: boolean;
}

export interface WeaponData {
  id: string;
  name: string;
  category: 'Simple Melee' | 'Military Melee' | 'Simple Ranged' | 'Military Ranged' | 'Superior Melee' | 'Superior Ranged';
  proficiencyBonus: number;
  damage: string;
  range?: string;
  properties: string[];
  cost: number;
  weight: number;
}

export type ArmorType = 'Cloth' | 'Leather' | 'Hide' | 'Chainmail' | 'Scale' | 'Plate' | 'Shield';

export interface ArmorData {
  id: string;
  name: string;
  type: ArmorType;
  acBonus: number;
  checkPenalty: number;
  speedPenalty: number;
  minStrength?: number;
  cost: number;
  weight: number;
}

/** Masterwork armor — upgraded base armor with better stats, requires min enhancement */
export interface MasterworkArmorData {
  id: string;
  name: string;
  /** Which base armor category this upgrades */
  baseType: ArmorType;
  acBonus: number;
  checkPenalty: number;
  speedPenalty: number;
  minEnhancement: number;
  weight: number;
  source: string;
  description: string;
}

/** A level tier for magic armor — enhancement bonus + cost at that level */
export interface MagicArmorTier {
  level: number;
  enhancement: number;
  cost: number;
}

/** Magic armor enchantment — layers on top of base armor, providing enhancement bonus + properties/powers */
/** Structured bonuses from magic armor properties — only unconditional bonuses that always apply when equipped */
export interface MagicArmorBonuses {
  /** Flat bonus to skills: key = skill id (e.g. 'endurance'), value = bonus amount */
  skills?: Record<string, number>;
  /** Skill bonus that scales with enhancement: key = skill id, value is always 'enhancement' */
  skillsFromEnhancement?: string[];
  /** Flat bonus to defenses */
  fortitude?: number;
  reflex?: number;
  will?: number;
  ac?: number;
  /** Bonus to initiative */
  initiative?: number;
  /** Bonus to speed */
  speed?: number;
  /** Level-scaled skill bonuses: key = skill id, value = array of [minLevel, bonus] tuples */
  skillsByLevel?: Record<string, [number, number][]>;
}

/**
 * Discrete enhancement-bonus targets — used by all four magic item types.
 * Stored as an array so a single homebrew item can grant multiple targets
 * (e.g. +1 Will AND +1 attack rolls). Official items + legacy data keep the
 * `enhancementType` string field; new homebrew uses `enhancementTargets`.
 * `resolveEnhancementTargets(item)` parses either form.
 */
export type EnhancementTarget = 'AC' | 'fortitude' | 'reflex' | 'will' | 'attack' | 'damage';

export const ENHANCEMENT_TARGET_LABELS: Record<EnhancementTarget, string> = {
  AC:        'AC',
  fortitude: 'Fortitude',
  reflex:    'Reflex',
  will:      'Will',
  attack:    'Attack rolls',
  damage:    'Damage rolls',
};

/**
 * Resolve an item's enhancement targets, preferring the structured array form
 * (`enhancementTargets`) and falling back to parsing the legacy string field
 * (`enhancementType`). Used by useCharacterDerived and the combat-actions
 * panel so the displayed/applied bonuses match what the editor saved.
 */
export function resolveEnhancementTargets(item: {
  enhancementType?: string;
  enhancementTargets?: EnhancementTarget[];
}): EnhancementTarget[] {
  if (item.enhancementTargets?.length) return item.enhancementTargets;
  const s = (item.enhancementType ?? '').toLowerCase();
  if (!s) return [];
  // 'ac and reflex' is the shield case — both targets apply
  const out: EnhancementTarget[] = [];
  if (s.includes('ac'))       out.push('AC');
  if (s.includes('attack'))   out.push('attack');
  if (s.includes('damage'))   out.push('damage');
  if (s.includes('fortitude') || /\bfort\b/.test(s)) out.push('fortitude');
  if (s.includes('reflex')    || /\bref\b/.test(s))  out.push('reflex');
  if (s.includes('will'))     out.push('will');
  return out;
}

export interface MagicArmorData {
  id: string;
  name: string;
  description: string;
  /** Which base armor types this enchantment can be applied to (e.g. ['Chain', 'Scale', 'Plate']) */
  armorTypes: ArmorType[] | 'Any' | 'Any shield';
  /** Enhancement bonus target — 'AC' for armor, 'AC and Reflex' for shields */
  enhancementType: string;
  /** Level/enhancement/cost tiers */
  tiers: MagicArmorTier[];
  rarity: 'Common' | 'Uncommon' | 'Rare';
  source: string;
  /** Property text (passive bonuses when worn) */
  property?: string;
  /** Power text (activatable abilities) */
  power?: string;
  /** Structured unconditional bonuses — applied automatically when equipped */
  bonuses?: MagicArmorBonuses;
}

export interface MagicWeaponTier {
  level: number;
  enhancement: number;
  cost: number;
}

export interface MagicWeaponData {
  id: string;
  name: string;
  description: string;
  /** Which weapon types this can be applied to (e.g. ['Axe', 'heavy blade']) or 'Any' / 'Any melee' / 'Any ranged' */
  weaponTypes: string[] | 'Any' | 'Any melee' | 'Any ranged';
  /** Enhancement bonus target — typically 'attack rolls and damage rolls' */
  enhancementType: string;
  /** Critical hit extra damage text */
  critical?: string;
  /** Special rules (e.g. Holy Avenger can be used as holy symbol) */
  special?: string;
  /** Level/enhancement/cost tiers */
  tiers: MagicWeaponTier[];
  rarity: 'Common' | 'Uncommon' | 'Rare';
  source: string;
  /** Property text (passive bonuses when wielded) */
  property?: string;
  /** Power text (activatable abilities) */
  power?: string;
}

// ── Implement types ─────────────────────────────────────────────────────────

export type ImplementType = 'Holy Symbol' | 'Orb' | 'Rod' | 'Staff' | 'Wand' | 'Totem' | 'Ki Focus' | 'Tome';

export interface ImplementData {
  id: string;
  name: string;
  type: ImplementType;
  cost: number;
  weight: number;
  source: string;
  description: string;
}

export interface SuperiorImplementProperty {
  name: string;
  description: string;
}

export interface SuperiorImplementData {
  id: string;
  name: string;
  type: ImplementType;
  cost: number;
  weight: number;
  source: string;
  description?: string;
  properties: SuperiorImplementProperty[];
}

export interface MagicImplementTier {
  level: number;
  enhancement: number;
  cost: number;
}

export interface MagicImplementData {
  id: string;
  name: string;
  type: ImplementType;
  /** Legacy single-string enhancement target — preserved for already-shipped data. */
  enhancementType: string;
  /** Preferred multi-target list — defaults to ['attack', 'damage'] when omitted. */
  enhancementTargets?: EnhancementTarget[];
  critical?: string;
  property?: string;
  power?: string;
  description?: string;
  rarity: 'Common' | 'Uncommon' | 'Rare';
  source: string;
  tiers: MagicImplementTier[];
}

export interface GearData {
  id: string;
  name: string;
  cost: number;
  weight: number;
  description: string;
  costLabel?: string;      // Display override for sub-gp costs (e.g. "1 sp", "1 cp")
  category?: string;       // Sub-category: Gear, Component, Musical Instrument, Food & Drink, Lodging, Mount & Transport
}

export interface ConsumableData {
  id: string;
  name: string;
  level: number;
  category: 'Potion' | 'Elixir' | 'Alchemical' | 'Other';
  effect: string;
  cost: number;
  weight: number;
  /** If the item heals HP when used */
  healType?: 'surge' | 'flat';
  /** surge: bonus HP on top of healing surge value; flat: total flat HP restored */
  healBonus?: number;
}

export type MagicItemSlot = 'head' | 'neck' | 'arms' | 'hands' | 'ring' | 'waist' | 'feet' | 'companion' | 'wondrous';

export interface MagicItemTier {
  level: number;
  enhancement: number;
  cost: number;
}

export interface MagicItemData {
  id: string;
  name: string;
  slot: MagicItemSlot;
  /** Legacy single-string enhancement target — preserved for already-shipped data. */
  enhancementType?: string;
  /** Preferred multi-target list. Lets homebrew grant e.g. just +1 Will, or +1 Will and +1 attack rolls. */
  enhancementTargets?: EnhancementTarget[];
  /** Passive property text */
  property?: string;
  /** Activatable power text */
  power?: string;
  /** Level/enhancement/cost tiers (sorted by level ascending) */
  tiers: MagicItemTier[];
  rarity: 'Common' | 'Uncommon' | 'Rare';
  source: string;
}

export interface ParagonPathBonuses {
  /** Flat bonus added to AC once paragon tier is reached */
  ac?: number;
  /** Flat bonus added to Fortitude once paragon tier is reached */
  fortitude?: number;
  /** Flat bonus added to Reflex once paragon tier is reached */
  reflex?: number;
  /** Flat bonus added to Will once paragon tier is reached */
  will?: number;
  /** Flat bonus added to initiative once paragon tier is reached */
  initiative?: number;
  /** Weapon proficiency groups or specific weapons added (e.g. 'Military Melee') */
  extraWeaponProficiencies?: string[];
  /** Armor types added (e.g. 'Plate') */
  extraArmorProficiencies?: string[];
  /** IDs of specific powers granted by this paragon path (e.g. a cleric gaining a paladin power) */
  grantedPowerIds?: string[];
  /** Flat bonus added to all saving throws once paragon tier is reached */
  savingThrowBonus?: number;
}

export interface RitualData {
  id: string;
  name: string;
  level: number;
  /** Ritual category (e.g. Exploration, Warding, Restoration, Divination, Deception, Creation) */
  category: string;
  /** GP cost of material components consumed when casting */
  componentCost: number;
  /** GP cost to purchase a scroll or copy into a ritual book */
  marketPrice: number;
  /** Primary skill used to perform this ritual */
  keySkill: string;
  castingTime: string;
  /** How long the ritual's effect lasts (e.g. '24 hours', 'Permanent', 'Until triggered') */
  duration: string;
  /** Full description of the ritual's effect */
  description: string;
  /** Displayed instead of a plain number when cost is special (e.g. Make Whole) */
  componentNote?: string;
  /** Tiered skill check result table; present only for rituals whose outcome varies with the roll */
  skillCheckTable?: { result: string; effect: string }[];
  /** Class prerequisite for this ritual (e.g. 'Bard' for PHB2 bard rituals) */
  prerequisite?: string;
}

export interface ParagonPathData {
  id: string;
  name: string;
  /** classId required to enter this path; null means any class */
  classId: string | null;
  /** Human-readable prerequisite text, if any beyond the class requirement */
  prerequisite?: string;
  /** Short thematic overview of the path */
  description: string;
  /** Summary of the features and powers this path grants */
  features: string;
  /** Mechanical bonuses applied to the character sheet at level 11+ */
  bonuses?: ParagonPathBonuses;
}
