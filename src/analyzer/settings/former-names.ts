// Settings saved by the BLACKBOX 4.3 to 5.1 test releases used shorter names for the
// same things. They are read once under their present names, so nobody has to set the
// analyzer up again. A setting already saved under its present name wins.
type Saved = Record<string, unknown>;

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

const isRecord = (value: unknown): value is Saved => typeof value === 'object' && value !== null && !Array.isArray(value);

function cornerPlayerOf(former: Saved): Saved {
  const options = Object.entries(CORNER_PLAYER_OPTIONS).filter(([name]) => typeof former[name] === 'boolean').map(([name, now]) => [now, former[name]]);
  return { ...Object.fromEntries(options), linesDrawn: former.draw === 'whole' || former.draw === undefined ? 'whole' : 'driven' };
}

function raceSheetOf(former: unknown): unknown {
  if (!isRecord(former)) return former;
  const { ts, sig, ...sheet } = former;
  return { ...sheet, finishedAt: ts ?? null, signature: isRecord(sig) ? { algorithm: sig.alg, keyId: sig.keyId } : null };
}

/** The settings under their present names; `cornerPlayerDefaults` fills options the older file lacks. */
export function underPresentNames(saved: Saved, cornerPlayerDefaults: object): Saved {
  const settings = { ...saved };
  const move = (former: string, present: string, convert: (value: unknown) => unknown = (value) => value): void => {
    if (!(former in settings)) return;
    if (!(present in settings)) settings[present] = convert(settings[former]);
    delete settings[former];
  };
  for (const [former, present] of Object.entries(RENAMED)) move(former, present);
  move('gameSec', 'gameSectors', (value) => value !== 0 && value !== false);
  if (isRecord(settings.cp)) move('cp', 'cornerPlayer', (value) => ({ ...cornerPlayerDefaults, ...cornerPlayerOf(value as Saved) }));
  if (Array.isArray(settings.sheets)) move('sheets', 'raceSheets', (value) => (value as unknown[]).map(raceSheetOf));
  return settings;
}
