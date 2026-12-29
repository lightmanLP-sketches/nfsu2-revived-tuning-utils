// Analyzer settings: the palette, the setup keys and every default the app
// starts from. Kept apart from app/index.ts so the settings screen, the presets
// and the loading path share one source of truth instead of an inline literal.

import { AUTO } from '@nfsu2/common/i18n/languages';
import type { Settings } from '../model';

/** The colour of the i-th lap, cycled until enough colours have been handed out. */
export const PAL = [
  '#6f8cf0',
  '#f0a04b',
  '#4cc38a',
  '#e5668a',
  '#b48cf0',
  '#d8c84a',
  '#4fc3d9',
  '#e5604d',
  '#8fc652',
  '#d98ad6',
  '#c9a27a',
  '#8b97ad',
];

/** The values on the game's Dyno that a recording cannot give as shown there; typed by the driver. */
export const SETUP = [
  'Front lowering',
  'Rear lowering',
  'Front spring',
  'Rear spring',
  'Front shock',
  'Rear shock',
  'Front sway',
  'Rear sway',
  'Steering ratio',
  'Front tire grip',
  'Rear tire grip',
  'Brake bias',
  'Front downforce',
  'Rear downforce',
];

/**
 * Every analyzer setting and its default. The settings object is rebuilt from
 * these on reset (keeping recordings, groups and presets), so new keys land here
 * with a sane value rather than appearing as undefined in older saved settings.
 */
export const DEF: Settings = {
  settingsVersion: 1,
  // display and view
  units: 'kmh',
  language: AUTO,
  theme: 'ug',
  accent: '#b6f12a',
  skin: 1,
  custom: null,
  simple: false,
  level: 'detailed',
  tabs: null,
  section: 500,
  gameSectors: true,
  charted: 5,
  crop: true,
  circuit: 'auto',
  startMode: 'inner',
  lapView: 'time',
  lapOrder: 'order',
  secView: 'time',
  bestMode: 'sections',
  bestJoin: true,
  bestScope: 'all',
  matrixRows: 'all',
  matrixCols: 'sections',
  boardAll: false,
  lapbar: true,
  gshow: 'avg',
  disp: {},
  tsort: {},
  charts: ['throttle', 'brake', 'steer', 'gear'],
  // analysis thresholds
  hard: 5,
  full: 95,
  pedalOn: 5,
  fullAt: 95,
  under: 1.5,
  over: 0.75,
  overAngle: 6,
  underDeg: 4,
  // controller / pedal calibration
  thrDead: 1.5,
  thrMax: 99.5,
  brkDead: 1.5,
  brkMax: 99.5,
  strDead: 0.4,
  strMax: 100,
  // replay / video
  tyres: true,
  slowmo: false,
  slowrate: 0.35,
  marks: true,
  vcam: 'same',
  vslow: false,
  vq: '720',
  vfps: 30,
  vspeed: 1,
  cspeed: 0.5,
  cloop: true,
  clines: 'car',
  lineWidth: 'normal',
  idealLine: false,
  showBarriers: false,
  showStreets: true,
  cornerPlayer: {
    carTags: false, offRoadLabels: true, cornerPanels: true, rivalDash: false, linesDrawn: 'whole', brakeMarks: true, slowestPoint: true,
    throttleMarks: true, tightestPoints: true, sectorLines: true, directionArrow: true, slowMotion: false,
  },
  cornerPlayerOpen: false,
  declutter: false,
  // tunes, notes, trims, presets
  groups: [],
  ga: null,
  gb: null,
  groupsAuto: false,
  manual: {},
  refs: {},
  trim: {},
  mine: {},
  pdf: null,
  perfNos: false,
  perfFlat: false,
  offRoadLabels: true,
  plannerOnly: false,
  // race sheets dropped in, and the name that marks your row
  raceSheets: [],
  driverName: '',
  seen: '',
  tour: '',
  guides: {},
  guidesOff: false,
  tracksHint: 0,
  tab: null,
  route: null,
};
