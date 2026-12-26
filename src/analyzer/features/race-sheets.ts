// Race sheets: pairing the site's signed result sheets with recordings of the same
// race. Reading the external JSON/CSV sheets happens in the compat layer
// (common/telemetry/compat/format/site/race-sheet), not in the analyzer.
import type { Run } from '../model';
import type { RaceSheet, RaceSheetRow } from '@nfsu2/common/telemetry/compat/index';

export type { RaceSheet, RaceSheetRow, RaceStatus } from '@nfsu2/common/telemetry/compat/index';

/** How a sheet's row was recognised as yours. */
export type RowMatch = 'name' | 'time' | 'place';

export interface SheetPair {
  run: Run;
  row: number;
  matchedBy: RowMatch;
}

const SAME_TIME_MS = 400;
/** a sheet is stamped at the end of the race, sometimes a while after the recording stopped */
const STAMP_BEFORE_MS = 60e3;
const STAMP_AFTER_MS = 20 * 60e3;

interface RaceFacts {
  track: string;
  laps: number;
  raceMs: number;
  place: number;
  startedAt: number | null;
  endedAt: number | null;
  car: string;
  driver: string;
}

/** Epoch ms of the site's timestampUtc, or null when it is not a date. */
export const sheetFinishedAt = (sheet: RaceSheet): number | null => {
  const time = Date.parse(sheet.timestampUtc);
  return Number.isNaN(time) ? null : time;
};

/** how sure each way of finding your row is, for picking between recordings */
const MATCH_SCORE: Record<RowMatch, number> = { name: 4, time: 3, place: 1 };

const carKey = (name: string): string => name.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** a recording's name lost what a CSV cell cannot hold */
const nameKey = (name: string): string => name.replace(/[,"]/g, ' ').trim().toLowerCase();
const factCache = new WeakMap<Run, RaceFacts>();

/** What a recording says about its race: track, laps, its race time at the finish, its place. */
function raceFactsOf(run: Run): RaceFacts {
  const cached = factCache.get(run);
  if (cached) return cached;
  const c = run.c;
  const lastValue = (name: string): string | number | null => {
    const column = c[name];
    for (let i = (column?.length ?? 0) - 1; i >= 0; i--) {
      const cell = column?.[i];
      if (cell !== null && cell !== undefined && cell !== '') return cell;
    }
    return null;
  };
  const highest = (name: string): number => {
    const column = c[name];
    let top = 0;
    if (column) for (let i = 0; i < column.length; i++) {
      const cell = column[i];
      if (typeof cell === 'number' && cell > top) top = cell;
    }
    return top;
  };
  // The game's race clock runs on after the finish: read it at the flag when that is known.
  let flag = -1;
  if (c.state_finished) {
    for (let i = 1; i < c.state_finished.length; i++) {
      if (c.state_finished[i] === 1 && c.state_finished[i - 1] !== 1) { flag = i; break; }
    }
  }
  const atFlag = flag >= 0 ? c.race_time_s?.[flag] : null;
  const duration = run.n ? c.time_s[run.n - 1] - c.time_s[0] : 0;
  const facts: RaceFacts = {
    track: String(lastValue('track') ?? ''),
    laps: highest('race_laps'),
    raceMs: (typeof atFlag === 'number' ? atFlag : highest('race_time_s')) * 1000,
    place: Number(lastValue('race_position') ?? 0),
    startedAt: run.when,
    endedAt: run.when === null ? null : run.when + duration * 1000,
    car: carKey(run.car),
    driver: nameKey(run.driver ?? ''),
  };
  factCache.set(run, facts);
  return facts;
}

/** Your row on a sheet: by the name in the recording, else its total time, else place and car. */
function rowOf(sheet: RaceSheet, facts: RaceFacts): { row: number; matchedBy: RowMatch } | null {
  const named = facts.driver ? sheet.results.findIndex((entry) => nameKey(entry.name) === facts.driver) : -1;
  if (named >= 0) return { row: named, matchedBy: 'name' };
  if (facts.raceMs > 0) {
    let row = -1;
    let nearest = SAME_TIME_MS;
    sheet.results.forEach((entry, i) => {
      const distance = Math.abs(entry.totalMs - facts.raceMs);
      if (entry.totalMs > 0 && distance <= nearest) {
        nearest = distance;
        row = i;
      }
    });
    if (row >= 0) return { row, matchedBy: 'time' };
  }
  const row = facts.place ? sheet.results.findIndex((entry) => entry.place === facts.place && carKey(entry.car) === facts.car) : -1;
  return row >= 0 ? { row, matchedBy: 'place' } : null;
}

/** The recording of a sheet's race: same track and laps, made around that time, with a row that is yours. */
export function pairSheet(sheet: RaceSheet, runs: Run[]): SheetPair | null {
  let best: (SheetPair & { score: number }) | null = null;
  for (const run of runs) {
    const facts = raceFactsOf(run);
    const finishedAt = sheetFinishedAt(sheet);
    const timesKnown = finishedAt !== null && facts.startedAt !== null && facts.endedAt !== null;
    if (timesKnown
      && (finishedAt < (facts.startedAt as number) - STAMP_BEFORE_MS
        || finishedAt > (facts.endedAt as number) + STAMP_AFTER_MS)) continue;
    const tracksKnown = Boolean(sheet.track && facts.track);
    if (tracksKnown && sheet.track !== facts.track) continue;
    if (sheet.laps && facts.laps && sheet.laps !== facts.laps) continue;
    const match = rowOf(sheet, facts);
    // A name, or place and car, fit many races: that needs the track or the time of day to agree too.
    if (!match || (match.matchedBy !== 'time' && !timesKnown && !tracksKnown)) continue;
    const score = MATCH_SCORE[match.matchedBy] + Number(tracksKnown) + Number(timesKnown);
    if (!best || score > best.score) best = { run, ...match, score };
  }
  return best && { run: best.run, row: best.row, matchedBy: best.matchedBy };
}

/** Your row: from the paired recording, else by your name; -1 when neither is known. */
export function ownRow(sheet: RaceSheet, pair: SheetPair | null, driverName: string): number {
  if (pair) return pair.row;
  const name = driverName.trim().toLowerCase();
  return name ? sheet.results.findIndex((row) => row.name.toLowerCase() === name) : -1;
}

/** The sheet a recording took part in. */
export function sheetOfRun(run: Run, sheets: RaceSheet[], runs: Run[]): { sheet: RaceSheet; pair: SheetPair } | null {
  for (const sheet of sheets) {
    const pair = pairSheet(sheet, runs);
    if (pair?.run === run) return { sheet, pair };
  }
  return null;
}

/** "1:23.456", or a dash without a time. */
export function sheetTime(timeMs: number): string {
  if (!(timeMs > 0)) return '–';
  const seconds = timeMs / 1000;
  const minutes = Math.floor(seconds / 60);
  return (minutes ? minutes + ':' : '') + (seconds - minutes * 60).toFixed(3).padStart(minutes ? 6 : 5, '0');
}

/** "1st", "2nd", "11th". */
export function ordinal(place: number): string {
  const teens = place % 100 >= 11 && place % 100 <= 13;
  return place + (teens ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th'));
}

export const winnerOf = (sheet: RaceSheet): RaceSheetRow | null =>
  sheet.results.find((row) => row.status === 'finished' && row.totalMs > 0) ?? null;
