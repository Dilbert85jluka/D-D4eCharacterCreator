import { useMemo } from 'react';
import { LANGUAGES, resolveLanguageName } from '../../data/languages';

export interface PartyLanguageMember {
  id: string;
  name: string;
  /** null when the character's languages aren't available (a player character whose
   *  full sheet hasn't synced to the campaign yet). */
  languages: string[] | null;
  /** Has the Linguist feat, whose three extra languages the app doesn't record. */
  hasLinguist: boolean;
}

interface LanguageRow {
  name: string;
  speakers: string[];
}

/**
 * A DM's at-a-glance answer to "can anyone in the party read this?": every language
 * the campaign's PCs speak, who speaks it, and which PHB languages nobody does.
 *
 * Languages are stored either as a display name ("Common") or an id ("deep-speech")
 * depending on how the character was created, so both are folded to one key.
 */
export function PartyLanguagesPanel({ members }: { members: PartyLanguageMember[] }) {
  const { rows, unknown, unrecorded, linguists, unspoken, known } = useMemo(() => {
    const byKey = new Map<string, LanguageRow>();
    const unknown: string[] = [];     // sheet not synced to the campaign
    const unrecorded: string[] = [];  // sheet available, but no languages on it
    const linguists: string[] = [];
    let known = 0;

    for (const m of members) {
      if (m.hasLinguist) linguists.push(m.name);
      if (!m.languages) { unknown.push(m.name); continue; }
      if (m.languages.length === 0) { unrecorded.push(m.name); continue; }
      known++;
      for (const entry of new Set(m.languages.map(resolveLanguageName))) {
        const key = entry.toLowerCase();
        const row = byKey.get(key) ?? { name: entry, speakers: [] };
        row.speakers.push(m.name);
        byKey.set(key, row);
      }
    }

    const rows = [...byKey.values()].sort(
      (a, b) => b.speakers.length - a.speakers.length || a.name.localeCompare(b.name),
    );
    const unspoken = LANGUAGES
      .filter((l) => !byKey.has(l.name.toLowerCase()))
      .map((l) => l.name)
      .sort((a, b) => a.localeCompare(b));
    return { rows, unknown, unrecorded, linguists, unspoken, known };
  }, [members]);

  if (members.length === 0) return null;

  return (
    <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 overflow-hidden">
      <div className="px-3 py-2 border-b border-stone-200 flex items-baseline gap-2">
        <h4 className="text-xs font-bold text-stone-600 uppercase tracking-wide">Party Languages</h4>
        <span className="text-[11px] text-stone-400">
          {rows.length} language{rows.length !== 1 ? 's' : ''} across {known} character{known !== 1 ? 's' : ''}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="px-3 py-3 text-xs text-stone-400 italic">No languages recorded yet.</p>
      ) : (
        <ul className="divide-y divide-stone-200">
          {rows.map((row) => {
            const everyone = known > 1 && row.speakers.length === known;
            return (
              <li key={row.name} className="px-3 py-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-sm text-stone-800 min-w-[6.5rem]">{row.name}</span>
                <span className="text-[11px] font-semibold text-stone-400 tabular-nums">
                  {row.speakers.length}/{known}
                </span>
                {everyone ? (
                  <span className="text-xs font-semibold text-emerald-700">Whole party</span>
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {row.speakers.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800 border border-amber-200"
                      >
                        {s}
                      </span>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {unspoken.length > 0 && rows.length > 0 && (
        <p className="px-3 py-2 border-t border-stone-200 text-[11px] text-stone-500">
          <span className="font-semibold">Nobody speaks:</span> {unspoken.join(', ')}
        </p>
      )}
      {unknown.length > 0 && (
        <p className="px-3 py-2 border-t border-stone-200 text-[11px] text-amber-700">
          Languages not available for {unknown.join(', ')} — the player needs to open their
          character sheet so it syncs to the campaign.
        </p>
      )}
      {unrecorded.length > 0 && (
        <p className="px-3 py-2 border-t border-stone-200 text-[11px] text-amber-700">
          No languages recorded on {unrecorded.join(', ')}'s sheet.
        </p>
      )}
      {linguists.length > 0 && (
        <p className="px-3 py-2 border-t border-stone-200 text-[11px] text-amber-700">
          {linguists.join(', ')} {linguists.length === 1 ? 'has' : 'have'} the Linguist feat — its
          three extra languages aren't recorded in the app, so ask the player.
        </p>
      )}
    </div>
  );
}
