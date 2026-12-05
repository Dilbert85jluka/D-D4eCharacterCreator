import { createRoot } from 'react-dom/client';
import '../index.css';
import type { Character } from '../types/character';
import { useCharacterDerived } from '../hooks/useCharacterDerived';
import { PowerCard } from '../components/wizard/shared/PowerCard';
import { CombatActionsPanel } from '../components/sheet/CombatActionsPanel';
import { getPowerById, ALL_POWERS } from '../data/powers';

const c = {
  id: 'h', createdAt: 0, updatedAt: 0, name: 'Test', playerName: 'P', raceId: 'eladrin', classId: 'bard', level: 2, xp: 0,
  levelingMode: 'milestone', alignment: 'Unaligned', deity: '', gender: '', age: '', height: '', weight: '', build: '', eyeColor: '', hairColor: '', background: '',
  selectedLanguages: [], paragonPath: '', epicDestiny: '',
  baseAbilityScores: { str: 10, con: 12, dex: 12, int: 14, wis: 10, cha: 16 }, racialAbilityChoiceBonus: { int: 2 },
  trainedSkills: [], selectedPowers: [], selectedFeatIds: [], mcFeatSkillChoices: {}, mcFeatProficiencyChoices: {},
  equipment: [
    { instanceId: 'a', itemId: 'short-sword', name: 'Short sword', quantity: 1, equipped: true },
    { instanceId: 'b', itemId: 'longsword', name: 'Longsword', quantity: 1, equipped: true, magicWeaponId: 'weapon453', magicWeaponTier: 8 },
    { instanceId: 'c', itemId: 'maul', name: 'Maul', quantity: 1, equipped: true },
    { instanceId: 'e', itemId: 'wand', name: 'Wand', quantity: 1, equipped: true, slot: 'implement' },
    { instanceId: 'd', itemId: 'sling', name: 'Sling', quantity: 1, equipped: true },
  ],
  goldPieces: 0, silverPieces: 0, copperPieces: 0, ritualScrolls: [], ritualBooks: [],
  currentHp: 20, temporaryHp: 0, actionPoints: 1, currentSurges: 7, usedEncounterPowers: [], usedDailyPowers: [],
  notes: '', appearance: '', personality: '', backstory: '',
} as unknown as Character;

const implPower = ALL_POWERS.find(p => p.classId === 'bard' && p.keywords.includes('Implement') && /^\d+d\d+/.test(p.hit ?? ''))!;
function App() {
  const derived = useCharacterDerived(c);
  const ctx = { character: c, derived };
  return <div className="max-w-xl mx-auto p-4 space-y-4">
    <PowerCard power={getPowerById('bard-echoes-of-the-guardian')!} attackContext={ctx} />
    <PowerCard power={implPower} attackContext={ctx} />
    <CombatActionsPanel character={c} derived={derived} />
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
