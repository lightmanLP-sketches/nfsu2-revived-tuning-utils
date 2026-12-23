// Race sheets. After an online race nfsu2.xyz seals a signed result sheet (F9 →
// Friends & crews: a link to JSON, or a CSV) with the finishing order, cars, total
// times and gaps of every racer, and no telemetry. This module reads the sheets and
// pairs each one with a recording of the same race. The signature is shown as carried;
// checking it needs the site's public key, online.
import type { Run } from '../model';

export type RaceStatus = 'finished' | 'dnf' | 'dq' | 'dns' | 'retired';

export interface RaceSheetRow {
  place: number;
  name: string;
  car: string;
  totalMs: number;
  bestLapMs: number;
  points: number;
  status: RaceStatus;
}

export interface RaceSheet {
  id: string;
  /** when the race ended, epoch ms */
  finishedAt: number | null;
  source: string;
  track: string;
  mode: string;
  laps: number;
  signature: { algorithm: string; keyId: string } | null;
  rows: RaceSheetRow[];
}

/** How a sheet's row was recognised as yours. */
export type RowMatch = 'time' | 'place';

export interface SheetPair {
  run: Run;
  row: number;
  matchedBy: RowMatch;
}

const STATUSES: readonly RaceStatus[] = ['finished', 'dnf', 'dq', 'dns', 'retired'];
const SHEET_COLUMNS = ['sheetId', 'place', 'totalMs', 'status'];
const SIGNATURE_ALGORITHM = 'Ed25519';
const MAX_ROWS = 64;
const MAX_SHEETS = 50;
/** a row's total this close to the recording's race time is the same drive */
const SAME_TIME_MS = 400;
/** a sheet is stamped at the end of the race, sometimes a while after the recording stopped */
const STAMP_BEFORE_MS = 60e3;
const STAMP_AFTER_MS = 20 * 60e3;

const withoutBom = (text: string): string => text.replace(/^\uFEFF/, '');

const isSheetCsv = (text: string): boolean => {
  const head = withoutBom(text.slice(0, 2000)).split(/\r?\n/, 1)[0].split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
  return SHEET_COLUMNS.every((column) => head.includes(column)) && !head.includes('frame');
};
const isSheetJson = (text: string): boolean =>
  /^\uFEFF?\s*\{/.test(text) && /"sheetId"\s*:/.test(text.slice(0, 20000)) && /"results"\s*:/.test(text);

export const isRaceSheet = (text: string): boolean => isSheetJson(text) || isSheetCsv(text);

/** CSV rows with quoted cells: names can hold commas, quotes and line breaks. */
function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = (): void => {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

const text = (value: unknown, max: number): string =>
  String(value ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, max);
const number = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const positive = (value: unknown): number => Math.max(0, number(value));
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

function cleanRow(source: unknown): RaceSheetRow {
  const row = record(source);
  const status = String(row.status).toLowerCase() as RaceStatus;
  return {
    place: Math.round(positive(row.place)),
    name: text(row.name, 40),
    car: text(row.car, 40),
    totalMs: positive(row.totalMs),
    bestLapMs: positive(row.bestLapMs),
    points: number(row.points),
    status: STATUSES.includes(status) ? status : 'finished',
  };
}

/** A sheet as the analyzer keeps it: these fields only, each checked, since a sheet can come from anyone. */
function cleanSheet(source: unknown): RaceSheet {
  const sheet = record(source);
  const signature = record(sheet.sig);
  const keyId = text(signature.keyId ?? sheet.sigKeyId, 24);
  const id = text(sheet.sheetId, 40).replace(/[^\w-]/g, '');
  const rows = (Array.isArray(sheet.results) ? sheet.results : []).slice(0, MAX_ROWS).map(cleanRow);
  if (!id || !rows.length) throw new Error('not a race sheet');
  const finishedAt = Date.parse(String(sheet.timestampUtc));
  return {
    id,
    finishedAt: Number.isNaN(finishedAt) ? null : finishedAt,
    source: text(sheet.source, 24),
    track: text(sheet.track, 16),
    mode: text(sheet.mode, 24),
    laps: Math.round(positive(sheet.laps)),
    signature: keyId ? { algorithm: text(signature.alg, 16) || SIGNATURE_ALGORITHM, keyId } : null,
    rows: rows.sort((a, b) => (a.place || MAX_ROWS) - (b.place || MAX_ROWS)),
  };
}

/** The sheets of a file: one in a JSON file, one or more in a CSV. */
export function readRaceSheets(fileText: string): RaceSheet[] {
  const body = withoutBom(fileText);
  if (isSheetJson(body)) return [cleanSheet(JSON.parse(body))];
  const [head, ...rows] = csvRows(body);
  const names = head.map((name) => name.trim());
  const sheets = new Map<string, Record<string, unknown> & { results: unknown[] }>();
  for (const cells of rows) {
    const row: Record<string, unknown> = Object.fromEntries(names.map((name, i) => [name, cells[i] ?? '']));
    const id = String(row.sheetId);
    if (!sheets.has(id)) sheets.set(id, { ...row, sig: null, results: [] });
    sheets.get(id)?.results.push(row);
  }
  return [...sheets.values()].map(cleanSheet);
}

/** Sheets read back from the settings: checked again, a damaged one is left out. */
export function restoreRaceSheets(saved: unknown): RaceSheet[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((entry) => {
    const sheet = record(entry);
    const finishedAt = typeof sheet.finishedAt === 'number' ? new Date(sheet.finishedAt).toISOString() : '';
    const signature = record(sheet.signature);
    try {
      return [cleanSheet({
        ...sheet, sheetId: sheet.id, timestampUtc: finishedAt, results: sheet.rows,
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
  return [...kept, ...fresh].sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)).slice(0, MAX_SHEETS);
}

interface RaceFacts {
  track: string;
  laps: number;
  raceMs: number;
  place: number;
  startedAt: number | null;
  endedAt: number | null;
  car: string;
}

const carKey = (name: string): string => name.toUpperCase().replace(/[^A-Z0-9]/g, '');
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
  const highest = (name: string): number =>
    (c[name] ?? []).reduce<number>((top, cell) => (typeof cell === 'number' && cell > top ? cell : top), 0);
  // The game's race clock runs on after the finish: read it at the flag when that is known.
  const flag = c.state_finished?.findIndex((cell, i, column) => cell === 1 && i > 0 && column[i - 1] !== 1) ?? -1;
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
  };
  factCache.set(run, facts);
  return facts;
}

/** Your row on a sheet by what a recording measured: the total time first, then place and car. */
function rowOf(sheet: RaceSheet, facts: RaceFacts): { row: number; matchedBy: RowMatch } | null {
  if (facts.raceMs > 0) {
    let row = -1;
    let nearest = SAME_TIME_MS;
    sheet.rows.forEach((entry, i) => {
      const distance = Math.abs(entry.totalMs - facts.raceMs);
      if (entry.totalMs > 0 && distance <= nearest) {
        nearest = distance;
        row = i;
      }
    });
    if (row >= 0) return { row, matchedBy: 'time' };
  }
  const row = facts.place ? sheet.rows.findIndex((entry) => entry.place === facts.place && carKey(entry.car) === facts.car) : -1;
  return row >= 0 ? { row, matchedBy: 'place' } : null;
}

/** The recording of a sheet's race: same track and laps, made around that time, with a row that is yours. */
export function pairSheet(sheet: RaceSheet, runs: Run[]): SheetPair | null {
  let best: (SheetPair & { score: number }) | null = null;
  for (const run of runs) {
    const facts = raceFactsOf(run);
    const timesKnown = sheet.finishedAt !== null && facts.startedAt !== null && facts.endedAt !== null;
    if (timesKnown
      && ((sheet.finishedAt as number) < (facts.startedAt as number) - STAMP_BEFORE_MS
        || (sheet.finishedAt as number) > (facts.endedAt as number) + STAMP_AFTER_MS)) continue;
    const tracksKnown = Boolean(sheet.track && facts.track);
    if (tracksKnown && sheet.track !== facts.track) continue;
    if (sheet.laps && facts.laps && sheet.laps !== facts.laps) continue;
    const match = rowOf(sheet, facts);
    // Place and car alone fit many races: that needs the track or the time of day to agree too.
    if (!match || (match.matchedBy === 'place' && !timesKnown && !tracksKnown)) continue;
    const score = (match.matchedBy === 'time' ? 3 : 1) + Number(tracksKnown) + Number(timesKnown);
    if (!best || score > best.score) best = { run, ...match, score };
  }
  return best && { run: best.run, row: best.row, matchedBy: best.matchedBy };
}

/** Your row: from the paired recording, else by your name; -1 when neither is known. */
export function ownRow(sheet: RaceSheet, pair: SheetPair | null, driverName: string): number {
  if (pair) return pair.row;
  const name = driverName.trim().toLowerCase();
  return name ? sheet.rows.findIndex((row) => row.name.toLowerCase() === name) : -1;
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
  sheet.rows.find((row) => row.status === 'finished' && row.totalMs > 0) ?? null;
