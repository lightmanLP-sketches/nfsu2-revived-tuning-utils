// The settings that belong to the person rather than to the recordings loaded
// now: what a personal preset or a settings file carries, and the validation
// applied to settings arriving from a file someone else made.
import type { Settings } from '../model';
import { underPresentNames } from './compat/versions/v1/FormerSettingNamesV1';
import { SAFE_SETTING_TEXT } from '@nfsu2/common/settings/validation';

export const PERSONAL = [
  'units',
  'theme',
  'accent',
  'custom',
  'level',
  'tabs',
  'disp',
  'tsort',
  'thrDead',
  'thrMax',
  'brkDead',
  'brkMax',
  'strDead',
  'strMax',
  'charts',
  'section',
  'pedalOn',
  'fullAt',
  'hard',
  'full',
  'overAngle',
  'underDeg',
  'vcam',
  'vslow',
  'vq',
  'vfps',
  'vspeed',
  'charted',
  'lapbar',
  'gshow',
  'cspeed',
  'cloop',
  'clines',
  'slowmo',
  'slowrate',
  'marks',
  'pdf',
  'bestMode',
  'bestJoin',
  'bestScope',
  'secView',
  'lapView',
  'lapOrder',
  'matrixRows',
  'matrixCols',
  'boardAll',
  'perfNos',
  'perfFlat',
  'offRoadLabels',
  'plannerOnly',
  'crop',
  'circuit',
  'startMode',
  'gameSectors',
  'lineWidth',
  'idealLine',
  'showBarriers',
  'showStreets',
  'cornerPlayer',
  'declutter',
  'driverName',
  'guides',
  'guidesOff',
];

export const personalOf = (S: Settings): Partial<Settings> =>
  JSON.parse(
    JSON.stringify(
      Object.fromEntries(PERSONAL.filter((key) => key in S).map((key) => [key, S[key as keyof Settings]])),
    ),
  ) as Partial<Settings>;

/** Copy known, type-checked settings from a file into S. */
export function takeSettings(S: Settings, source: unknown, defaults: Settings): void {
  if (!source || typeof source !== 'object') return;
  const src = underPresentNames(source as Record<string, unknown>, defaults.cornerPlayer);
  const target = S as unknown as Record<string, unknown>;
  const DEF = defaults as unknown as Record<string, unknown>;
  for (const k of PERSONAL) {
    if (!(k in src)) continue;
    const v = src[k];
    const d = DEF[k];
    if (d === undefined) {
      if (
        (typeof v === 'number' && isFinite(v)) ||
        typeof v === 'boolean' ||
        (typeof v === 'string' && /^[\w .#:,%-]{0,64}$/.test(v))
      )
        target[k] = v;
      continue;
    }
    if (typeof v !== typeof d || Array.isArray(v) !== Array.isArray(d)) continue;
    if (typeof v === 'string' && !SAFE_SETTING_TEXT.test(v)) continue;
    if (typeof v === 'number' && !isFinite(v)) continue;
    target[k] = typeof v === 'object' && v ? JSON.parse(JSON.stringify(v)) : v;
  }
}

export const settingsFile = (S: Settings): Record<string, unknown> => ({
  app: 'blackbox-analyzer',
  kind: 'settings',
  version: 1,
  settings: personalOf(S),
  mine: S.mine || {},
});
