// The race sheets the analyzer keeps, in its settings, and what the loaded
// recordings say about them.
import type { Run, Settings } from '../model';
import type { RaceSheet } from '@nfsu2/common/telemetry/compat/index';
import { mergeRaceSheets, restoreRaceSheets } from '@nfsu2/common/telemetry/compat/index';
import type { SheetPair } from './race-sheets';
import { pairSheet, sheetOfRun } from './race-sheets';
import { raceStoryOf } from './race-story';

interface LibraryContext {
  S: Settings;
  readonly ALL: Run[];
}

export class RaceSheetLibrary {
  constructor(
    private readonly context: LibraryContext,
    private readonly keep: () => void,
  ) {
    context.S.raceSheets = restoreRaceSheets(context.S.raceSheets);
  }

  get sheets(): RaceSheet[] {
    return this.context.S.raceSheets;
  }

  set sheets(list: RaceSheet[]) {
    this.context.S.raceSheets = list;
    this.keep();
  }

  /** Adds sheets and answers how many were new. */
  add(list: RaceSheet[]): number {
    const before = new Set(this.sheets.map((sheet) => sheet.sheetId));
    this.sheets = mergeRaceSheets(this.sheets, list);
    return this.sheets.filter((sheet) => !before.has(sheet.sheetId)).length;
  }

  remove(id: string): void {
    this.sheets = this.sheets.filter((sheet) => sheet.sheetId !== id);
  }

  pairOf(sheet: RaceSheet): SheetPair | null {
    return pairSheet(sheet, this.context.ALL);
  }

  sheetOf(run: Run): { sheet: RaceSheet; pair: SheetPair } | null {
    return sheetOfRun(run, this.sheets, this.context.ALL);
  }

  /** Recordings of online races (they carry places and gaps), newest first. */
  raceRuns(): Run[] {
    return this.context.ALL.filter((run) => raceStoryOf(run)).sort((a, b) => (b.when ?? 0) - (a.when ?? 0));
  }

  /** There is something to show on Race results. */
  hasResults(): boolean {
    return this.sheets.length > 0 || this.raceRuns().length > 0;
  }
}
