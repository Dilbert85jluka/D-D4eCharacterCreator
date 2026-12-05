import type { Character, DerivedStats, Ability } from '../../types/character';
import type { WeaponData } from '../../types/gameData';
import { WEAPONS } from '../../data/equipment/weapons';
import { formatModifier } from '../../utils/abilityScores';
import { isProficientWithWeapon } from '../../utils/proficiencies';
import {
  weaponTalentAttackBonus,
  effectiveWeaponDamage,
  hasDamageDieUpgrade,
} from '../../utils/classWeaponTalent';
import { expertiseAttackBonus } from '../../utils/featChoices';
import { weaponFeatDamageBonus } from '../../utils/powerDamage';
import { magicWeaponEnhancement } from '../../utils/powerAttack';

interface Props {
  character: Character;
  derived: DerivedStats;
}

function weaponAbilityMod(weapon: WeaponData, mods: Record<Ability, number>): number {
  return weapon.category.toLowerCase().includes('ranged') ? mods.dex : mods.str;
}

/** `damage` is the EFFECTIVE die (after any class-feature upgrade), not `weapon.damage`. */
function formatDamageTotal(damage: string, abilityMod: number, featBonus: number): string {
  const total = abilityMod + featBonus;
  if (total === 0) return damage;
  return `${damage}${total > 0 ? '+' : ''}${total}`;
}

export function CombatActionsPanel({ character, derived }: Props) {
  const halfLevel = Math.floor(character.level / 2);
  const mods = derived.abilityModifiers;

  // Only show weapons that are currently equipped
  const equippedWeapons = character.equipment
    .filter((item) => item.equipped)
    .map((item) => ({ item, weapon: WEAPONS.find((w) => w.id === item.itemId) }))
    .filter((entry): entry is { item: typeof entry.item; weapon: WeaponData } => !!entry.weapon);

  const strMod = mods.str;
  const unarmedAttack = strMod + halfLevel;
  const unarmedDamage = 1 + strMod;

  return (
    <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
      {/* Header */}
      <div className="bg-amber-800 px-4 py-2">
        <h3 className="text-white font-bold text-sm uppercase tracking-wide">Combat Actions</h3>
        <p className="text-amber-300 text-xs mt-0.5">Equip weapons and armor from the Inventory tab</p>
      </div>

      <div className="p-3 space-y-3">

        {/* Empty state — no equipped weapons */}
        {equippedWeapons.length === 0 && (
          <p className="text-stone-400 text-sm text-center py-3">
            No weapons equipped — visit the{' '}
            <span className="font-semibold text-amber-600">Inventory</span> tab to equip one.
          </p>
        )}

        {/* Equipped weapon cards */}
        {equippedWeapons.map(({ item, weapon }) => {
          const proficient = isProficientWithWeapon(character, weapon);
          const abilityMod = weaponAbilityMod(weapon, mods);
          const profBonus = proficient ? weapon.proficiencyBonus : 0;
          // Class-feature weapon perks, data-driven off ClassData.weaponTalent:
          // Fighter = +1 with any proficient weapon, Rogue = +1 with daggers
          // and a d6 shuriken die.
          const weaponTalentBonus = weaponTalentAttackBonus(character, weapon, proficient);
          const damageDie = effectiveWeaponDamage(character, weapon);
          const dieUpgraded = hasDamageDieUpgrade(character, weapon);
          // Magic-item enhancements with target 'attack' / 'damage' apply to all weapon
          // attacks/damage rolls while the item is equipped. Magic-weapon enhancement is
          // tracked separately via `weaponEnhancementBonus` and only applies to that weapon.
          const magicItemAttack = derived.magicItemAttackBonus;
          const magicItemDamage = derived.magicItemDamageBonus;
          // A basic attack is a weapon power, so the Expertise feats apply here too.
          // Same resolver as the power cards, so the two can't disagree.
          const expertise = expertiseAttackBonus(character, { weapon });
          // The weapon's OWN enhancement bonus. Previously left out here even though
          // the power cards counted it, so a +2 longsword's basic attack read 2 low.
          const enhAttack = magicWeaponEnhancement(item, 'attack');
          const enhDamage = magicWeaponEnhancement(item, 'damage');
          const attackBonus =
            abilityMod + halfLevel + profBonus + enhAttack + weaponTalentBonus + expertise.bonus + magicItemAttack;
          const isRanged = weapon.category.toLowerCase().includes('ranged');
          const featDmg = weaponFeatDamageBonus(weapon, character);

          return (
            <div
              key={item.instanceId ?? item.itemId}
              className="rounded-lg border border-amber-300 border-l-4 border-l-amber-500 bg-amber-50"
            >
              {/* Weapon name row */}
              <div className="px-3 pt-2.5 pb-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-stone-800 text-sm">{weapon.name}</span>
                  <span className="text-xs bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-semibold">
                    Equipped
                  </span>
                  {proficient ? (
                    <span className="text-xs text-emerald-600 font-semibold">✓ Proficient</span>
                  ) : (
                    <span className="text-xs text-amber-600 font-semibold">⚠ Not proficient</span>
                  )}
                </div>
                {/* Category + properties */}
                <div className="flex flex-wrap gap-1 mt-1">
                  <span className="text-xs bg-stone-200 text-stone-600 px-1.5 py-0.5 rounded">
                    {weapon.category}
                  </span>
                  {weapon.properties.map((prop) => (
                    <span
                      key={prop}
                      className="text-xs bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded border border-stone-200"
                    >
                      {prop}
                    </span>
                  ))}
                  {weapon.range && (
                    <span className="text-xs bg-stone-100 text-stone-500 px-1.5 py-0.5 rounded border border-stone-200">
                      Range {weapon.range}
                    </span>
                  )}
                </div>
              </div>

              {/* Attack / Damage stats */}
              <div className="px-3 pb-2.5 flex items-center gap-6">
                <div className="text-center">
                  <div className="text-xs text-stone-400 font-medium">Attack</div>
                  <div className="text-base font-bold text-stone-800">
                    {formatModifier(attackBonus)} vs AC
                  </div>
                  <div className="text-xs text-stone-400">
                    {formatModifier(abilityMod)} {isRanged ? 'DEX' : 'STR'}
                    {halfLevel > 0 ? ` +${halfLevel} lvl` : ''}
                    {proficient ? ` +${weapon.proficiencyBonus} prof` : ' (no prof)'}
                    {enhAttack > 0 && <span className="text-amber-600"> +{enhAttack} enh</span>}
                    {weaponTalentBonus > 0 ? ` +${weaponTalentBonus} talent` : ''}
                    {expertise.bonus > 0 && (
                      <span className="text-amber-600" title={expertise.sources.join(', ')}>
                        {' '}+{expertise.bonus} feat
                      </span>
                    )}
                    {magicItemAttack > 0 && <span className="text-amber-600"> +{magicItemAttack} magic item</span>}
                  </div>
                </div>
                <div className="w-px h-8 bg-stone-200" />
                <div className="text-center">
                  <div className="text-xs text-stone-400 font-medium">Damage</div>
                  <div className="text-base font-bold text-stone-800">
                    {formatDamageTotal(damageDie, abilityMod, featDmg.bonus + enhDamage + magicItemDamage)}
                  </div>
                  <div className="text-xs text-stone-400">
                    <span className={dieUpgraded ? 'text-amber-600 font-semibold' : undefined}>{damageDie}</span>
                    {' + '}{isRanged ? 'DEX' : 'STR'} {formatModifier(abilityMod)}
                    {enhDamage > 0 && <span className="text-amber-600"> +{enhDamage} enh</span>}
                    {featDmg.bonus > 0 && <span className="text-amber-600"> +{featDmg.bonus} {featDmg.source}</span>}
                    {magicItemDamage > 0 && <span className="text-amber-600"> +{magicItemDamage} magic item</span>}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Divider */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-px bg-stone-200" />
          <span className="text-xs text-stone-400 font-medium uppercase tracking-wide">Always available</span>
          <div className="flex-1 h-px bg-stone-200" />
        </div>

        {/* Unarmed Strike */}
        <div className="bg-stone-50 rounded-lg border border-stone-200 px-3 py-2.5">
          <div className="mb-2">
            <span className="font-bold text-stone-800 text-sm">Unarmed Strike</span>
            <span className="ml-2 text-xs bg-stone-200 text-stone-500 px-1.5 py-0.5 rounded">Melee</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="text-center">
              <div className="text-xs text-stone-400 font-medium">Attack</div>
              <div className="text-base font-bold text-stone-800">
                {formatModifier(unarmedAttack)} vs AC
              </div>
              <div className="text-xs text-stone-400">
                {formatModifier(strMod)} STR{halfLevel > 0 ? ` +${halfLevel} lvl` : ''}
              </div>
            </div>
            <div className="w-px h-8 bg-stone-200" />
            <div className="text-center">
              <div className="text-xs text-stone-400 font-medium">Damage</div>
              <div className="text-base font-bold text-stone-800">
                {Math.max(1, unarmedDamage)}
              </div>
              <div className="text-xs text-stone-400">
                1 + STR {formatModifier(strMod)}
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
