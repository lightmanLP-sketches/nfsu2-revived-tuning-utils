// Reading kept race sheets back from settings and merging newly dropped sheets.
import { cleanRaceSheet, MAX_RACE_SHEETS, raceSheetRecord, type RaceSheet } from './schema/RaceSheetSchema';

/** Sheets read back from the settings: checked again, a damaged one is left out. */
export function restoreRaceSheets(saved: unknown): RaceSheet[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    const sheet = raceSheetRecord(entry);
    const finishedAt = typeof sheet.finishedAt === 'number' ? new Date(sheet.finishedAt).toISOString() : '';
    const signature = raceSheetRecord(sheet.signature);
    try {
      return [cleanRaceSheet({
        ...sheet,
        sheetId: sheet.id,
        timestampUtc: finishedAt,
        results: sheet.rows,
        sig: { alg: signature.algorithm, keyId: signature.keyId },
      })];
    } catch {
      return [];
    }
  });
}

/** The kept sheets with new ones added: newest first, each once, the newest fifty. */
export function mergeRaceSheets(kept: RaceSheet[], added: RaceSheet[]): RaceSheet[] {
  const known = new Set(kept.map((sheet) => sheet.id));
  const fresh = added.filter((sheet) => !known.has(sheet.id) && known.add(sheet.id));
  return [...kept, ...fresh].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)).slice(0, MAX_RACE_SHEETS);
}
