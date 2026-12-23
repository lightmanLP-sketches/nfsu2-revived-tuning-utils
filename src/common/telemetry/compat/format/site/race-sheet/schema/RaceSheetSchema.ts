// Site signed race sheet schema and normalization. Race sheets carry results only:
// no telemetry samples and no canonical telemetry columns.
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
  sheetId: string;
  /** the site's timestampUtc spelling; empty/odd text is kept as text and parsed by the analyzer */
  timestampUtc: string;
  source: string;
  track: string;
  mode: string;
  laps: number;
  /** site JSON spelling: sig.alg, sig.keyId */
  sig: { alg: string; keyId: string } | null;
  results: RaceSheetRow[];
}

export const RACE_SHEET_STATUSES: readonly RaceStatus[] = ['finished', 'dnf', 'dq', 'dns', 'retired'];
export const MAX_RACE_SHEET_ROWS = 64;
export const MAX_RACE_SHEETS = 50;
export const DEFAULT_RACE_SHEET_SIGNATURE_ALGORITHM = 'Ed25519';

export function raceSheetText(value: unknown, max: number): string {
  return String(value ?? '').replace(/[\u0000-\u001f]/g, '').slice(0, max);
}

export function raceSheetRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

const raceSheetNumber = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const raceSheetPositive = (value: unknown): number => Math.max(0, raceSheetNumber(value));

function cleanRow(source: unknown): RaceSheetRow {
  const row = raceSheetRecord(source);
  const status = String(row.status).toLowerCase() as RaceStatus;
  return {
    place: Math.round(raceSheetPositive(row.place)),
    name: raceSheetText(row.name, 40),
    car: raceSheetText(row.car, 40),
    totalMs: raceSheetPositive(row.totalMs),
    bestLapMs: raceSheetPositive(row.bestLapMs),
    points: raceSheetNumber(row.points),
    status: RACE_SHEET_STATUSES.includes(status) ? status : 'finished',
  };
}

/** A sheet as the analyzer keeps it: these fields only, each checked, since a sheet can come from anyone. */
export function cleanRaceSheet(source: unknown): RaceSheet {
  const sheet = raceSheetRecord(source);
  const signature = raceSheetRecord(sheet.sig);
  const keyId = raceSheetText(signature.keyId ?? sheet.sigKeyId, 24);
  const id = raceSheetText(sheet.sheetId, 40).replace(/[^\w-]/g, '');
  const results = (Array.isArray(sheet.results) ? sheet.results : []).slice(0, MAX_RACE_SHEET_ROWS).map(cleanRow);
  if (!id || !results.length) throw new Error('not a race sheet');
  return {
    sheetId: id,
    timestampUtc: raceSheetText(sheet.timestampUtc, 40),
    source: raceSheetText(sheet.source, 24),
    track: raceSheetText(sheet.track, 16),
    mode: raceSheetText(sheet.mode, 24),
    laps: Math.round(raceSheetPositive(sheet.laps)),
    sig: keyId
      ? { alg: raceSheetText(signature.alg, 16) || DEFAULT_RACE_SHEET_SIGNATURE_ALGORITHM, keyId }
      : null,
    results: results.sort((a, b) => (a.place || MAX_RACE_SHEET_ROWS) - (b.place || MAX_RACE_SHEET_ROWS)),
  };
}
