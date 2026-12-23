// Reading kept race sheets back from settings and merging newly dropped sheets.
import { cleanRaceSheet, MAX_RACE_SHEETS, type RaceSheet } from './schema/RaceSheetSchema';

/** Sheets read back from the settings: checked again, a damaged one is left out. */
export function restoreRaceSheets(saved: unknown): RaceSheet[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    try {
      return [cleanRaceSheet(entry)];
    } catch {
      return [];
    }
  });
}

/** The kept sheets with new ones added: newest first, each once, the newest fifty. */
export function mergeRaceSheets(kept: RaceSheet[], added: RaceSheet[]): RaceSheet[] {
  const known = new Set(kept.map((sheet) => sheet.sheetId));
  const fresh = added.filter((sheet) => !known.has(sheet.sheetId) && known.add(sheet.sheetId));
  const timeOf = (sheet: RaceSheet): number => {
    const time = Date.parse(sheet.timestampUtc);
    return Number.isNaN(time) ? 0 : time;
  };
  return [...kept, ...fresh].sort((a, b) => timeOf(b) - timeOf(a)).slice(0, MAX_RACE_SHEETS);
}
