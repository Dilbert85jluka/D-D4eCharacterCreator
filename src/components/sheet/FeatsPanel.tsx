import { useState } from 'react';
import type { Character } from '../../types/character';
import { getFeatById, FEATS, featMeetsPrerequisites, isFeatRepeatable } from '../../data/feats';
import { getClassById } from '../../data/classes';
import { getSkillById } from '../../data/skills';
import { getRaceById } from '../../data/races';
import { characterRepository } from '../../db/characterRepository';
import { useCharactersStore } from '../../store/useCharactersStore';
import { Badge } from '../ui/Badge';
import { featsEarnedByLevel } from '../../data/advancement';
import { SUPERIOR_IMPLEMENTS } from '../../data/equipment/superiorImplements';
import { MissingHomebrewPlaceholder, isHomebrew } from '../homebrew/HomebrewBadge';
import { useReadOnly } from './ReadOnlyContext';
import { getPendingMcPowerChoices, getMcGrantedPowerSlots } from '../../utils/multiclass';
import {
  featRequiresChoices,
  featChoiceKey,
  getFeatChoice,
  choiceOptions,
  CHOICE_KIND_LABELS,
  reindexFeatChoicesAfterRemoval,
  featChoicesMustBeDistinct,
  isLanguageChoiceKind,
  type FeatChoiceKind,
} from '../../utils/featChoices';

interface Props {
  character: Character;
}

/**
 * Returns the number of feat slots a character has earned by their current level,
 * per the D&D 4e PHB character advancement table (p.29).
 * Humans receive one bonus feat at level 1.
 */
function expectedFeatCount(character: Character): number {
  return featsEarnedByLevel(character.level) + (character.raceId === 'human' ? 1 : 0);
}

export function FeatsPanel({ character }: Props) {
  const readOnly = useReadOnly();
  const updateCharacter = useCharactersStore((s) => s.updateCharacter);
  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(true);

  // MC choice modals — store the featId awaiting a choice
  const [mcSkillModal, setMcSkillModal] = useState<string | null>(null);
  const [mcProfModal, setMcProfModal]   = useState<string | null>(null);

  // Auto-granted feats from class features (not stored in selectedFeatIds, don't count against budget)
  const AUTO_GRANTED: Record<string, string[]> = {
    wizard: ['ritual-caster'], cleric: ['ritual-caster'], bard: ['ritual-caster'],
    druid: ['ritual-caster'], invoker: ['ritual-caster'], psion: ['ritual-caster'],
  };
  const autoGrantedIds = AUTO_GRANTED[character.classId] ?? [];
  const autoGrantedFeats = autoGrantedIds.map((id) => getFeatById(id)).filter(Boolean);

  const feats = character.selectedFeatIds.map((id) => getFeatById(id)).filter(Boolean);
  const missingHomebrewFeatIds = character.selectedFeatIds.filter((id) => isHomebrew(id) && !getFeatById(id));
  const maxFeats = expectedFeatCount(character);
  const atLimit = character.selectedFeatIds.length >= maxFeats;
  const remaining = maxFeats - character.selectedFeatIds.length;

  const mcFeatSkillChoices     = character.mcFeatSkillChoices     ?? {};
  const mcFeatProficiencyChoices = character.mcFeatProficiencyChoices ?? {};
  const pendingMcPowerFeatIds = new Map(
    getPendingMcPowerChoices(character).map((s) => [s.featId, s]),
  );
  const multiclassFeatNames = [...new Set(character.selectedFeatIds)]
    .map((id) => getFeatById(id))
    .filter((f) => f?.multiclassFor)
    .map((f) => f!.name);

  const patch = async (changes: Partial<Character>) => {
    await characterRepository.patch(character.id, changes);
    updateCharacter({ ...character, ...changes });
  };

  const addFeat = async (id: string) => {
    const feat = getFeatById(id);
    if (atLimit) return;
    if (character.selectedFeatIds.includes(id) && !(feat && isFeatRepeatable(feat))) return;
    const changes: Partial<Character> = {
      selectedFeatIds: [...character.selectedFeatIds, id],
    };
    // Fixed skill (e.g. Arcane Initiate → Arcana): auto-grant, no modal
    if (feat?.mcFixedSkill) {
      if (!character.trainedSkills.includes(feat.mcFixedSkill)) {
        changes.trainedSkills = [...character.trainedSkills, feat.mcFixedSkill];
      }
      changes.mcFeatSkillChoices = { ...mcFeatSkillChoices, [id]: feat.mcFixedSkill };
    }
    // Fixed proficiency (e.g. Sneak of Shadows → Hand Crossbow): auto-store, no modal
    if (feat?.mcFixedProficiency) {
      changes.mcFeatProficiencyChoices = { ...mcFeatProficiencyChoices, [id]: feat.mcFixedProficiency };
    }
    await patch(changes);
    if (remaining === 1) setShowPicker(false);
    // Open choice modals as needed (skill first, proficiency chains after skill pick)
    if (feat?.multiclassFor && !feat.mcFixedSkill) {
      setMcSkillModal(id);
    } else if (feat?.mcProficiencyChoices?.length) {
      setMcProfModal(id);
    }
  };

  const removeFeat = async (id: string, instanceIdx?: number) => {
    const skillToRemove = mcFeatSkillChoices[id];
    const newSkillChoices = { ...mcFeatSkillChoices };
    const newProfChoices  = { ...mcFeatProficiencyChoices };
    delete newSkillChoices[id];
    delete newProfChoices[id];
    const newFeatIds = (() => {
      // For repeatable feats, only remove one instance
      const idx = character.selectedFeatIds.indexOf(id);
      if (idx === -1) return character.selectedFeatIds;
      return [...character.selectedFeatIds.slice(0, idx), ...character.selectedFeatIds.slice(idx + 1)];
    })();
    const changes: Partial<Character> = {
      selectedFeatIds: newFeatIds,
      mcFeatSkillChoices: newSkillChoices,
      mcFeatProficiencyChoices: newProfChoices,
    };
    if (skillToRemove) {
      changes.trainedSkills = character.trainedSkills.filter((s) => s !== skillToRemove);
    }
    // Dropping a multiclass feat takes its granted powers with it. Clear the
    // stored pick plus any spent-use marker or quick-tray pin, or the sheet
    // keeps a dead reference to a power the character no longer has.
    const powerChoices = character.mcFeatPowerChoices ?? {};
    if (powerChoices[id] && !newFeatIds.includes(id)) {
      const droppedIds = new Set(
        getMcGrantedPowerSlots(character)
          .filter((s) => s.featId === id)
          .map((s) => s.power?.id)
          .filter((pid): pid is string => !!pid),
      );
      const newPowerChoices = { ...powerChoices };
      delete newPowerChoices[id];
      changes.mcFeatPowerChoices = newPowerChoices;
      changes.usedEncounterPowers = character.usedEncounterPowers.filter((p) => !droppedIds.has(p));
      changes.usedDailyPowers = character.usedDailyPowers.filter((p) => !droppedIds.has(p));
      changes.quickTrayPowerIds = (character.quickTrayPowerIds ?? []).filter((p) => !droppedIds.has(p));
    }
    // Clean up SIT choice if removing a Superior Implement Training feat
    if (id === 'superior-implement-training' && instanceIdx !== undefined) {
      const oldChoices = character.superiorImplementChoices ?? {};
      const newChoices: Record<number, string> = {};
      // Re-index: instance indices shift down when one is removed
      let newIdx = 0;
      for (let i = 0; i < character.selectedFeatIds.length; i++) {
        if (character.selectedFeatIds[i] === 'superior-implement-training') {
          const oldIdx = getSitInstanceIndex(i);
          if (oldIdx === instanceIdx) continue; // skip the removed one
          if (oldChoices[oldIdx] !== undefined) {
            newChoices[newIdx] = oldChoices[oldIdx];
          }
          newIdx++;
        }
      }
      changes.superiorImplementChoices = newChoices;
    }
    // Same re-indexing problem for the Expertise feats' weapon-group / implement-type
    // choices: removing the first of two instances must not leave the second one
    // reading the removed instance's choice.
    if (featRequiresChoices(id).length > 0 && instanceIdx !== undefined) {
      changes.featChoices = reindexFeatChoicesAfterRemoval(character, id, instanceIdx);
    }
    await patch(changes);
  };

  // Helper: get the SIT instance index for a given position in selectedFeatIds
  const getSitInstanceIndex = (posInFeatIds: number): number => {
    let sitIdx = 0;
    for (let i = 0; i < posInFeatIds; i++) {
      if (character.selectedFeatIds[i] === 'superior-implement-training') sitIdx++;
    }
    return sitIdx;
  };

  // Get superior implements from character's inventory
  const getSuperiorImplementsInInventory = () => {
    return character.equipment.filter((item) =>
      SUPERIOR_IMPLEMENTS.some((si) => si.id === item.itemId)
    );
  };

  // Get available superior implements for a given SIT instance
  const getAvailableSuperiorImplements = (sitInstanceIdx: number) => {
    const allSuperiorItems = getSuperiorImplementsInInventory();
    const choices = character.superiorImplementChoices ?? {};
    const currentChoice = choices[sitInstanceIdx];

    // Collect base types already claimed by other SIT instances
    const usedBaseTypes = new Set<string>();
    const usedInstanceIds = new Set<string>();
    for (const [idx, instanceId] of Object.entries(choices)) {
      if (Number(idx) === sitInstanceIdx) continue;
      usedInstanceIds.add(instanceId);
      const item = character.equipment.find((e) => (e.instanceId ?? e.itemId) === instanceId);
      if (item) {
        const si = SUPERIOR_IMPLEMENTS.find((s) => s.id === item.itemId);
        if (si) usedBaseTypes.add(si.type);
      }
    }

    return allSuperiorItems.filter((item) => {
      const key = item.instanceId ?? item.itemId;
      // Allow current selection
      if (key === currentChoice) return true;
      // Can't use an implement already associated with another SIT feat
      if (usedInstanceIds.has(key)) return false;
      // Can't use same base type as another SIT feat
      const si = SUPERIOR_IMPLEMENTS.find((s) => s.id === item.itemId);
      if (si && usedBaseTypes.has(si.type)) return false;
      return true;
    });
  };

  const setFeatChoice = async (
    featId: string,
    occurrence: number,
    kind: FeatChoiceKind,
    value: string,
  ) => {
    const next = { ...(character.featChoices ?? {}) };
    const key = featChoiceKey(featId, occurrence, kind);
    if (value === '') delete next[key];
    else next[key] = value;
    await patch({ featChoices: next });
  };

  const setSuperiorImplementChoice = async (sitInstanceIdx: number, instanceId: string) => {
    const newChoices = { ...(character.superiorImplementChoices ?? {}) };
    if (instanceId === '') {
      delete newChoices[sitInstanceIdx];
    } else {
      newChoices[sitInstanceIdx] = instanceId;
    }
    await patch({ superiorImplementChoices: newChoices });
  };

  const confirmSkillChoice = async (featId: string, skillId: string) => {
    const feat = getFeatById(featId);
    const changes: Partial<Character> = {
      trainedSkills: character.trainedSkills.includes(skillId)
        ? character.trainedSkills
        : [...character.trainedSkills, skillId],
      mcFeatSkillChoices: { ...mcFeatSkillChoices, [featId]: skillId },
    };
    await patch(changes);
    setMcSkillModal(null);
    // Chain into proficiency modal if needed
    if (feat?.mcProficiencyChoices?.length) setMcProfModal(featId);
  };

  const confirmProfChoice = async (featId: string, proficiency: string) => {
    await patch({ mcFeatProficiencyChoices: { ...mcFeatProficiencyChoices, [featId]: proficiency } });
    setMcProfModal(null);
  };

  // Compute final ability scores: base (includes human +2 if already baked in)
  // + fixed racial bonuses + player's chosen racial bonus
  const raceData = getRaceById(character.raceId);
  const finalAbilityScores: Record<string, number> = { ...character.baseAbilityScores };
  if (raceData?.abilityBonuses) {
    for (const [ab, bonus] of Object.entries(raceData.abilityBonuses)) {
      finalAbilityScores[ab] = (finalAbilityScores[ab] ?? 0) + (bonus as number);
    }
  }
  if (character.racialAbilityChoiceBonus) {
    for (const [ab, bonus] of Object.entries(character.racialAbilityChoiceBonus)) {
      if (bonus) finalAbilityScores[ab] = (finalAbilityScores[ab] ?? 0) + bonus;
    }
  }

  // Combined feat IDs seen by prerequisite checker (selected + auto-granted)
  const allFeatIds = [...character.selectedFeatIds, ...autoGrantedIds];

  // All feats not yet selected (excluding auto-grants), filtered by search + optional eligibility filter
  const pickerFeats = FEATS.filter(
    (f) =>
      (!character.selectedFeatIds.includes(f.id) || isFeatRepeatable(f)) &&
      !autoGrantedIds.includes(f.id) &&
      (!eligibleOnly || featMeetsPrerequisites(
        f, character.raceId, character.classId, character.trainedSkills,
        allFeatIds, character.level, finalAbilityScores, character.deity,
      )) &&
      (search.trim() === '' ||
        f.name.toLowerCase().includes(search.toLowerCase()) ||
        f.benefit.toLowerCase().includes(search.toLowerCase())),
  ).sort((a, b) => a.name.localeCompare(b.name));

  // Helper: class skills available for an MC feat's skill modal
  const getMcSkillOptions = (featId: string) => {
    const feat = getFeatById(featId);
    if (!feat?.multiclassFor) return [];
    const cls = getClassById(feat.multiclassFor);
    return (cls?.availableSkills ?? [])
      .filter((sk) => !character.trainedSkills.includes(sk) || mcFeatSkillChoices[featId] === sk)
      .map((sk) => getSkillById(sk))
      .filter(Boolean);
  };

  return (
    <>
      <div className="bg-white rounded-xl border border-stone-200 overflow-hidden h-full flex flex-col">
        <div className="bg-amber-800 px-4 py-2 flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="text-white font-bold text-sm uppercase tracking-wide">Feats</h3>
            <p className={`text-xs mt-0.5 font-semibold ${atLimit ? 'text-amber-300' : 'text-amber-400'}`}>
              {character.selectedFeatIds.length} / {maxFeats}
              {!atLimit && ` · ${remaining} to choose`}
            </p>
          </div>
          {!readOnly && !atLimit && (
            <button
              onClick={() => { setShowPicker(true); setSearch(''); }}
              className="text-xs px-2 py-1 rounded bg-amber-600 text-white hover:bg-amber-500 font-semibold transition-colors min-h-[30px]"
            >
              + Add Feat
            </button>
          )}
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-stone-100 flex-shrink-0">
          <div
            className={`h-1 transition-all ${atLimit ? 'bg-emerald-500' : 'bg-amber-400'}`}
            style={{ width: `${Math.min(100, (character.selectedFeatIds.length / maxFeats) * 100)}%` }}
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
          {/* Auto-granted class feature feats — no remove button, don't count against budget */}
          {autoGrantedFeats.map((feat) => {
            if (!feat) return null;
            return (
              <div key={feat.id} className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <h4 className="font-semibold text-stone-800 text-sm">{feat.name}</h4>
                    <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-600 text-white flex-shrink-0">
                      Class Feature
                    </span>
                  </div>
                </div>
                <p className="text-xs text-stone-600 mt-1">{feat.benefit}</p>
              </div>
            );
          })}

          {/* A character may hold only one multiclass feat. Surfaced as a
              warning rather than an automatic removal: which one to drop is
              the player's call, not ours. */}
          {multiclassFeatNames.length > 1 && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg">
              <p className="text-xs font-semibold text-amber-800">
                ⚠ {multiclassFeatNames.length} multiclass feats selected
              </p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                A character can multiclass into only one class. Remove all but one of:{' '}
                {multiclassFeatNames.join(', ')}.
              </p>
            </div>
          )}

          {feats.length === 0 && autoGrantedFeats.length === 0 && (
            <p className="text-stone-400 text-sm text-center py-4">No feats selected yet.</p>
          )}
          {feats.map((feat, idx) => {
            if (!feat) return null;
            const chosenSkill = mcFeatSkillChoices[feat.id];
            const chosenProf  = mcFeatProficiencyChoices[feat.id];
            const needsSkill  = feat.multiclassFor && !feat.mcFixedSkill && !chosenSkill;
            const needsProf   = feat.mcProficiencyChoices?.length && !chosenProf;
            const pendingPowerSpec = pendingMcPowerFeatIds.get(feat.id);
            const needsPower  = !!pendingPowerSpec;
            const pendingPowerLabel = pendingPowerSpec?.spec.label;

            // SIT feat: compute instance index and available implements
            const isSit = feat.id === 'superior-implement-training';
            const sitInstanceIdx = isSit
              ? feats.slice(0, idx).filter((f) => f?.id === 'superior-implement-training').length
              : -1;
            const sitAvailable = isSit ? getAvailableSuperiorImplements(sitInstanceIdx) : [];
            const sitCurrentChoice = isSit ? (character.superiorImplementChoices ?? {})[sitInstanceIdx] : undefined;

            // Expertise feats: which choices this instance owes, and its index among
            // this character's instances of the same feat (all three are repeatable).
            const choiceKinds = featRequiresChoices(feat.id);
            const occurrence = feats.slice(0, idx).filter((f) => f?.id === feat.id).length;

            return (
              <div key={`${feat.id}-${idx}`} className="p-3 bg-stone-50 rounded-lg border border-stone-200">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <h4 className="font-semibold text-stone-800 text-sm">{feat.name}</h4>
                    {feat.id.startsWith('homebrew-') && (
                      <span className="text-xs bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded font-semibold">Homebrew</span>
                    )}
                    {feat.multiclassFor && (
                      <Badge color="purple">
                        Multiclass · {getClassById(feat.multiclassFor)?.name ?? feat.multiclassFor}
                      </Badge>
                    )}
                  </div>
                  {!readOnly && (
                    <button
                      onClick={() =>
                        removeFeat(
                          feat.id,
                          isSit ? sitInstanceIdx : choiceKinds.length > 0 ? occurrence : undefined,
                        )
                      }
                      className="text-stone-300 hover:text-red-500 transition-colors text-xl leading-none flex-shrink-0"
                      title="Remove feat"
                    >×</button>
                  )}
                </div>
                {Object.keys(feat.prerequisites).length > 0 && (
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    Req: {[
                      feat.prerequisites.race?.join(' or '),
                      feat.prerequisites.class?.join(' or '),
                      feat.prerequisites.trainedSkill && `Trained in ${feat.prerequisites.trainedSkill.join(' or ')}`,
                      feat.prerequisites.abilities &&
                        Object.entries(feat.prerequisites.abilities)
                          .map(([ab, val]) => `${ab.toUpperCase()} ${val}`)
                          .join(', '),
                      feat.prerequisites.proficiency && `Proficient: ${feat.prerequisites.proficiency}`,
                      feat.prerequisites.otherFeat && `Feat: ${feat.prerequisites.otherFeat}`,
                      feat.prerequisites.anyMulticlassFeat && 'Any multiclass feat',
                      feat.prerequisites.minLevel && `Level ${feat.prerequisites.minLevel}+`,
                    ].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="text-xs text-stone-600 mt-1">{feat.benefit}</p>
                {feat.special && (
                  <p className="text-xs text-amber-700 mt-1"><strong>Special:</strong> {feat.special}</p>
                )}
                {/* MC choices confirmed */}
                {chosenSkill && (
                  <p className="text-xs text-emerald-700 mt-1 font-medium">
                    ✓ Skill: {getSkillById(chosenSkill)?.name ?? chosenSkill}
                  </p>
                )}
                {chosenProf && (
                  <p className="text-xs text-emerald-700 mt-1 font-medium">
                    ✓ Proficiency: {chosenProf}
                  </p>
                )}
                {/* Pending choice warnings */}
                {needsSkill && (
                  <button
                    onClick={() => setMcSkillModal(feat.id)}
                    className="text-xs text-amber-700 font-semibold mt-1.5 underline"
                  >
                    ⚠ Choose a skill from the {getClassById(feat.multiclassFor!)?.name} list
                  </button>
                )}
                {!needsSkill && needsProf && (
                  <button
                    onClick={() => setMcProfModal(feat.id)}
                    className="text-xs text-amber-700 font-semibold mt-1.5 underline"
                  >
                    ⚠ Choose a weapon proficiency
                  </button>
                )}
                {/* Multiclass feats that grant a power the player must pick.
                    The picker itself lives in the Powers tab, where the slot is
                    rendered — this is the signpost, since a player who just took
                    the feat is looking at the feat, not at Powers. */}
                {needsPower && (
                  <p className="text-xs text-amber-700 font-semibold mt-1.5">
                    ⚠ Choose your granted power on the Powers tab
                    {pendingPowerLabel ? ` (${pendingPowerLabel})` : ''}
                  </p>
                )}
                {/* Expertise feats: the weapon group / implement type the feat asks you
                    to choose. Until it's set, the +1/+2/+3 can't be placed on any
                    attack roll, so the label says so rather than the bonus going
                    quietly missing. */}
                {choiceKinds.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-stone-200 space-y-2">
                    {choiceKinds.map((kind) => {
                      const value = getFeatChoice(character, feat.id, occurrence, kind) ?? '';
                      const all = choiceOptions(kind, character, { featId: feat.id, occurrence });
                      // "…choose a different X each time" — withhold what the other
                      // instances of this same feat already took.
                      const taken = featChoicesMustBeDistinct(feat.id)
                        ? new Set(
                            feats
                              .map((f, i) => ({ f, i }))
                              .filter(({ f, i }) => f?.id === feat.id && i !== idx)
                              .map(({ i }) =>
                                getFeatChoice(
                                  character,
                                  feat.id,
                                  feats.slice(0, i).filter((g) => g?.id === feat.id).length,
                                  kind,
                                ),
                              )
                              .filter((v): v is string => !!v),
                          )
                        : new Set<string>();
                      const options = all.filter((o) => o.value === value || !taken.has(o.value));
                      // A stored choice that's no longer offered — a Skill Focus skill
                      // the character has since retrained out of. Shown, not dropped.
                      const orphaned = !!value && !all.some((o) => o.value === value);
                      return (
                        <div key={kind}>
                          <label className="text-[11px] font-bold text-amber-700 uppercase tracking-wide">
                            {CHOICE_KIND_LABELS[kind]}
                            {!value && (
                              <span className="ml-1 normal-case font-semibold">
                                {'—'} {isLanguageChoiceKind(kind) ? 'not chosen yet' : 'not chosen, bonus not applied'}
                              </span>
                            )}
                          </label>
                          {kind === 'skill' && all.length === 0 ? (
                            <p className="text-xs text-stone-400 mt-1 italic">
                              Train a skill first — Skill Focus requires training in the skill you choose.
                            </p>
                          ) : (
                            <select
                              value={orphaned ? '' : value}
                              onChange={(e) => setFeatChoice(feat.id, occurrence, kind, e.target.value)}
                              disabled={readOnly}
                              className="mt-1 w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 min-h-[44px]"
                            >
                              <option value="">— None selected —</option>
                              {options.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                              ))}
                            </select>
                          )}
                          {orphaned && (
                            <p className="text-[11px] text-amber-700 font-semibold mt-1">
                              ⚠ Previously set to “{value}”, which is no longer available
                              {isLanguageChoiceKind(kind) ? '.' : ' — bonus not applied.'}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Superior Implement Training: implement association dropdown */}
                {isSit && (
                  <div className="mt-2 pt-2 border-t border-stone-200">
                    <label className="text-[11px] font-bold text-indigo-700 uppercase tracking-wide">
                      Associated Superior Implement
                    </label>
                    {getSuperiorImplementsInInventory().length === 0 ? (
                      <p className="text-xs text-stone-400 mt-1 italic">
                        Purchase a superior implement in Equipment to associate it with this feat.
                      </p>
                    ) : (
                      <select
                        value={sitCurrentChoice ?? ''}
                        onChange={(e) => setSuperiorImplementChoice(sitInstanceIdx, e.target.value)}
                        disabled={readOnly}
                        className="mt-1 w-full border border-stone-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 min-h-[44px]"
                      >
                        <option value="">— None selected —</option>
                        {sitAvailable.map((item) => {
                          const si = SUPERIOR_IMPLEMENTS.find((s) => s.id === item.itemId);
                          const key = item.instanceId ?? item.itemId;
                          return (
                            <option key={key} value={key}>
                              {si?.name ?? item.name} ({si?.type ?? 'Unknown'})
                              {si?.properties.map((p) => p.name).join(', ') ? ` — ${si?.properties.map((p) => p.name).join(', ')}` : ''}
                            </option>
                          );
                        })}
                      </select>
                    )}
                    {sitCurrentChoice && (() => {
                      const item = character.equipment.find((e) => (e.instanceId ?? e.itemId) === sitCurrentChoice);
                      const si = item ? SUPERIOR_IMPLEMENTS.find((s) => s.id === item.itemId) : undefined;
                      if (!si) return null;
                      return (
                        <div className="mt-1.5 text-xs text-indigo-700 bg-indigo-50 rounded-lg px-3 py-2 border border-indigo-200">
                          <p className="font-semibold">{si.name} <span className="text-stone-500 font-normal">({si.type})</span></p>
                          {si.properties.map((prop) => (
                            <p key={prop.name} className="mt-0.5 text-stone-600">
                              <strong className="text-indigo-600">{prop.name}:</strong> {prop.description}
                            </p>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}

          {/* Missing homebrew feats */}
          {missingHomebrewFeatIds.map((id) => (
            <MissingHomebrewPlaceholder
              key={id}
              label="Feat"
              onRemove={() => removeFeat(id)}
            />
          ))}

          {/* Prompt when slots remain */}
          {!readOnly && !atLimit && feats.length > 0 && (
            <button
              onClick={() => { setShowPicker(true); setSearch(''); }}
              className="w-full py-2 border-2 border-dashed border-amber-200 rounded-lg text-sm text-amber-600 hover:border-amber-400 hover:bg-amber-50 transition-colors"
            >
              + Choose {remaining} more feat{remaining !== 1 ? 's' : ''}
            </button>
          )}
        </div>
      </div>

      {/* Feat picker modal */}
      {!readOnly && showPicker && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 px-3 pb-3 sm:pb-0"
          onClick={(e) => { if (e.target === e.currentTarget) setShowPicker(false); }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
            <div className="bg-amber-800 px-4 py-3 flex items-center justify-between flex-shrink-0">
              <div>
                <h3 className="text-white font-bold">Choose a Feat</h3>
                <p className="text-amber-300 text-xs mt-0.5">
                  {remaining} slot{remaining !== 1 ? 's' : ''} remaining
                </p>
              </div>
              <button
                onClick={() => setShowPicker(false)}
                className="text-amber-200 hover:text-white text-2xl leading-none w-8 h-8 flex items-center justify-center"
              >×</button>
            </div>

            <div className="px-4 py-3 border-b border-stone-100 flex-shrink-0 flex gap-2">
              <input
                type="text"
                placeholder="Search feats…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 border border-stone-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-amber-400 min-h-[44px]"
                autoFocus
              />
              <button
                onClick={() => setEligibleOnly(!eligibleOnly)}
                className={[
                  'px-3 py-2 rounded-lg border text-sm font-medium min-h-[44px] transition-colors whitespace-nowrap',
                  !eligibleOnly ? 'bg-amber-600 text-white border-amber-700' : 'bg-white text-stone-700 border-stone-300',
                ].join(' ')}
              >
                Eligible only
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-3 space-y-2">
              {pickerFeats.length === 0 && (
                <p className="text-stone-400 text-sm text-center py-6">No feats found.</p>
              )}
              {pickerFeats.map((feat) => {
                const canSelect = !atLimit && featMeetsPrerequisites(
                  feat,
                  character.raceId,
                  character.classId,
                  character.trainedSkills,
                  allFeatIds,
                  character.level,
                  finalAbilityScores,
                  character.deity,
                );
                const prereqText = Object.keys(feat.prerequisites).length > 0 ? [
                  feat.prerequisites.race?.join(' or '),
                  feat.prerequisites.class?.join(' or '),
                  feat.prerequisites.trainedSkill && `Trained in ${feat.prerequisites.trainedSkill.join(' or ')}`,
                  feat.prerequisites.abilities &&
                    Object.entries(feat.prerequisites.abilities)
                      .map(([ab, val]) => `${ab.toUpperCase()} ${val}`)
                      .join(', '),
                  feat.prerequisites.proficiency && `Proficient: ${feat.prerequisites.proficiency}`,
                  feat.prerequisites.otherFeat && `Feat: ${feat.prerequisites.otherFeat}`,
                  feat.prerequisites.anyMulticlassFeat && 'Any multiclass feat',
                  feat.prerequisites.minLevel && `Level ${feat.prerequisites.minLevel}+`,
                ].filter(Boolean).join(' · ') : null;

                return (
                  <div
                    key={feat.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border ${
                      canSelect ? 'bg-stone-50 border-stone-200' : 'bg-stone-50/40 border-stone-100'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className={`text-sm font-semibold ${canSelect ? 'text-stone-800' : 'text-stone-400'}`}>
                          {feat.name}
                        </p>
                        {feat.id.startsWith('homebrew-') && (
                          <span className="text-xs bg-violet-100 text-violet-700 px-1.5 py-0.5 rounded font-semibold">Homebrew</span>
                        )}
                        {feat.multiclassFor && (
                          <Badge color="purple">
                            Multiclass · {getClassById(feat.multiclassFor)?.name ?? feat.multiclassFor}
                          </Badge>
                        )}
                      </div>
                      {prereqText && (
                        <p className={`text-[11px] mt-0.5 ${canSelect ? 'text-stone-400' : 'text-red-600 font-bold'}`}>
                          Req: {prereqText}
                        </p>
                      )}
                      <p className={`text-xs mt-0.5 ${canSelect ? 'text-stone-500' : 'text-stone-400'}`}>
                        {feat.benefit}
                      </p>
                    </div>
                    <button
                      onClick={() => canSelect && addFeat(feat.id)}
                      disabled={!canSelect}
                      className={`flex-shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors min-h-[36px] ${
                        canSelect
                          ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                          : 'bg-stone-200 text-stone-400 cursor-not-allowed'
                      }`}
                    >
                      Select
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MC Skill choice modal */}
      {mcSkillModal && (() => {
        const feat = getFeatById(mcSkillModal);
        const cls  = feat?.multiclassFor ? getClassById(feat.multiclassFor) : undefined;
        const skillOptions = getMcSkillOptions(mcSkillModal);
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4"
            onClick={(e) => { if (e.target === e.currentTarget) setMcSkillModal(null); }}
          >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
              <div className="bg-purple-700 px-5 py-4 text-white">
                <h3 className="font-bold text-lg">Choose a Skill</h3>
                <p className="text-sm opacity-80 mt-0.5">
                  {cls?.name} class skill list
                </p>
              </div>
              <div className="px-4 py-3 space-y-2 max-h-72 overflow-y-auto">
                {skillOptions.length === 0 && (
                  <p className="text-stone-400 text-sm text-center py-4">
                    All class skills are already trained.
                  </p>
                )}
                {skillOptions.map((skill) => skill && (
                  <button
                    key={skill.id}
                    onClick={() => confirmSkillChoice(mcSkillModal, skill.id)}
                    className="w-full text-left px-4 py-3 rounded-xl border border-stone-200 bg-stone-50 hover:border-purple-400 hover:bg-purple-50 transition-all flex items-center justify-between min-h-[44px]"
                  >
                    <span className="font-semibold text-stone-800 text-sm">{skill.name}</span>
                    <span className="text-xs text-stone-400 uppercase font-medium">{skill.keyAbility}</span>
                  </button>
                ))}
              </div>
              <div className="px-5 pb-5">
                <button
                  onClick={() => setMcSkillModal(null)}
                  className="w-full py-2.5 border-2 border-stone-200 rounded-xl text-stone-600 font-semibold hover:bg-stone-50 transition-colors"
                >
                  Choose Later
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MC Proficiency choice modal */}
      {mcProfModal && (() => {
        const feat = getFeatById(mcProfModal);
        const cls  = feat?.multiclassFor ? getClassById(feat.multiclassFor) : undefined;
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4"
            onClick={(e) => { if (e.target === e.currentTarget) setMcProfModal(null); }}
          >
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
              <div className="bg-purple-700 px-5 py-4 text-white">
                <h3 className="font-bold text-lg">Choose a Proficiency</h3>
                <p className="text-sm opacity-80 mt-0.5">
                  {cls?.name} multiclass benefit
                </p>
              </div>
              <div className="px-4 py-3 space-y-2">
                {(feat?.mcProficiencyChoices ?? []).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => confirmProfChoice(mcProfModal, opt)}
                    className="w-full text-left px-4 py-3 rounded-xl border border-stone-200 bg-stone-50 hover:border-purple-400 hover:bg-purple-50 transition-all font-semibold text-stone-800 text-sm min-h-[44px]"
                  >
                    {opt}
                  </button>
                ))}
              </div>
              <div className="px-5 pb-5">
                <button
                  onClick={() => setMcProfModal(null)}
                  className="w-full py-2.5 border-2 border-stone-200 rounded-xl text-stone-600 font-semibold hover:bg-stone-50 transition-colors"
                >
                  Choose Later
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
