// Settings saved by BLACKBOX 4.3 to 5.1 test releases used shorter names for the
// same things. Version 1 reads them once under their present names; a setting
// already saved under its present name wins.
import type { Settings } from '../../../../model';
import type { SavedSettings, SettingsMigration } from '../../SettingsMigration';

const RENAMED: Record<string, string> = {
  lineW: 'lineWidth',
  ideal: 'idealLine',
  cpOpen: 'cornerPlayerOpen',
  myName: 'driverName',
};
const CORNER_PLAYER_OPTIONS: Record<string, string> = {
  tags: 'carTags', panels: 'cornerPanels', dash: 'rivalDash', brake: 'brakeMarks', min: 'slowestPoint', thr: 'throttleMarks',
  tight: 'tightestPoints', sectors: 'sectorLines', arrow: 'directionArrow', slow: 'slowMotion',
};

const isRecord = (value: unknown): value is SavedSettings => typeof value === 'object' && value !== null && !Array.isArray(value);

function cornerPlayerOf(former: SavedSettings): SavedSettings {
  const options = Object.entries(CORNER_PLAYER_OPTIONS).filter(([name]) => typeof former[name] === 'boolean').map(([name, now]) => [now, former[name]]);
  return { ...Object.fromEntries(options), linesDrawn: former.draw === 'whole' || former.draw === undefined ? 'whole' : 'driven' };
}

function raceSheetOf(former: unknown): unknown {
  if (!isRecord(former)) return former;
  const { ts, sig, id, rows, finishedAt, signature, ...sheet } = former;
  const timestampUtc = typeof ts === 'number' && Number.isFinite(ts)
    ? new Date(ts).toISOString()
    : String(former.timestampUtc ?? '');
  const signatureSource = isRecord(sig) ? sig : isRecord(signature) ? signature : null;
  return {
    ...sheet,
    sheetId: String(id ?? former.sheetId ?? ''),
    timestampUtc,
    sig: signatureSource ? { alg: signatureSource.alg ?? signatureSource.algorithm, keyId: signatureSource.keyId } : null,
    results: Array.isArray(rows) ? rows : Array.isArray(former.results) ? former.results : [],
  };
}

/** The settings under their present names; `cornerPlayerDefaults` fills options the older file lacks. */
export function underPresentNames(saved: SavedSettings, cornerPlayerDefaults: object): SavedSettings {
  const settings = { ...saved };
  const move = (former: string, present: string, convert: (value: unknown) => unknown = (value) => value): boolean => {
    if (!(former in settings)) return false;
    if (!(present in settings)) settings[present] = convert(settings[former]);
    delete settings[former];
    return true;
  };
  let changed = false;
  for (const [former, present] of Object.entries(RENAMED)) if (move(former, present)) changed = true;
  if (move('gameSec', 'gameSectors', (value) => value !== 0 && value !== false)) changed = true;
  if (isRecord(settings.cp) && move('cp', 'cornerPlayer', (value) => ({ ...cornerPlayerDefaults, ...cornerPlayerOf(value as SavedSettings) }))) changed = true;
  if (Array.isArray(settings.sheets) && move('sheets', 'raceSheets', (value) => (value as unknown[]).map(raceSheetOf))) changed = true;
  return settings;
}

export class FormerSettingNamesV1 implements SettingsMigration {
  readonly version = 1;
  readonly name = 'former setting names';

  apply(settings: SavedSettings, defaults: Settings): boolean {
    const converted = underPresentNames(settings, defaults.cornerPlayer);
    const changed = Object.keys(converted).length !== Object.keys(settings).length || Object.entries(converted).some(([key, value]) => settings[key] !== value);
    for (const key of Object.keys(settings)) delete settings[key];
    Object.assign(settings, converted);
    return changed;
  }
}

export const formerSettingNamesV1 = new FormerSettingNamesV1();
