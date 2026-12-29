// Domain model shared by the analyzer: raw take columns, runs, lap segments,
// route groups, settings and the derived stats. These shapes are intentionally
// separate from the UI contracts in contracts.ts.

import type { CarInfo, CarInfoSnapshot } from './car-info';
import type { TrackOutline } from './track-outline';
import type { RaceSheet } from '@nfsu2/common/telemetry/compat/index';
import type { TelemetryColumnData, TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';

/** One canonical column value after parsing: numbers, text flags/labels or blank. */
export type CellValue = number | string | null;
/** A canonical channel as stored on a parsed run. */
export type Channel = TelemetryColumnData | CellValue[];
/** Numeric channel; every measured channel in a normal take is numeric. */
export type NumericChannel = Float64Array | number[];

/** All analyzer columns on one take, by canonical snake_case name. */
export interface RunColumns {
  [name: string]: Channel;
  time_s: NumericChannel;
  pos_x: NumericChannel;
  pos_y: NumericChannel;
  pos_z?: NumericChannel;
  speed_mps: NumericChannel;
  throttle?: NumericChannel;
  brake?: NumericChannel;
  steer?: NumericChannel;
  steer_deg?: NumericChannel;
  handbrake?: NumericChannel;
  clutch?: NumericChannel;
  gear?: NumericChannel;
  rpm?: NumericChannel;
  rpm_max?: NumericChannel;
  rpm_redline?: NumericChannel;
  yaw?: NumericChannel;
  ang_vel_z?: NumericChannel;
  accel_x?: NumericChannel;
  accel_y?: NumericChannel;
  airborne?: NumericChannel;
  slip_deg?: NumericChannel;
  nitrous?: NumericChannel;
  nitrous_on?: NumericChannel;
  lap_time_s?: NumericChannel;
  race_lap_time?: NumericChannel;
  race_race_time?: NumericChannel;
  race_last_lap?: NumericChannel;
  race_reverse?: Channel;
  race_name?: Channel;
  race_progress?: NumericChannel;
  track?: Channel;
  map?: Channel;
  district?: Channel;
  state_finished?: NumericChannel;
  car_model?: Channel;
  wheel_slip_lat_0?: NumericChannel;
  wheel_slip_lat_1?: NumericChannel;
  wheel_slip_lat_2?: NumericChannel;
  wheel_slip_lat_3?: NumericChannel;
  wheel_slip_long_0?: NumericChannel;
  wheel_slip_long_1?: NumericChannel;
  wheel_slip_long_2?: NumericChannel;
  wheel_slip_long_3?: NumericChannel;
  wheel_surface_0?: Channel;
  wheel_surface_1?: Channel;
  wheel_surface_2?: Channel;
  wheel_surface_3?: Channel;
  wheel_susp_0?: NumericChannel;
  wheel_susp_1?: NumericChannel;
  wheel_susp_2?: NumericChannel;
  wheel_susp_3?: NumericChannel;
  wheel_ground_0?: NumericChannel;
  wheel_ground_1?: NumericChannel;
  wheel_ground_2?: NumericChannel;
  wheel_ground_3?: NumericChannel;
  events_impacts?: NumericChannel;
  events_impact_dv?: NumericChannel;
  events_impact_speed?: NumericChannel;
  events_impact_dir_x?: NumericChannel;
  events_impact_dir_y?: NumericChannel;
  events_impact_dir_z?: NumericChannel;
  events_impact_with?: Channel;
  events_resets?: NumericChannel;
  events_landings?: NumericChannel;
  events_landing_air?: NumericChannel;
  events_landing_speed?: NumericChannel;
  events_repairs?: NumericChannel;
  events_nitrous_starts?: NumericChannel;
}

export interface ManualCorner {
  id: string;
  a: number;
  b: number;
  name: string;
}

/** A hand-set trim for one recording, in metres from where its lap/run starts. */
export interface TrimRange {
  from?: number;
  to?: number;
}

export interface InputRanges {
  throttle?: [number, number] | null;
  brake?: [number, number] | null;
  handbrake?: [number, number] | null;
  steer?: [number, number] | null;
}

export interface InputKind {
  pedals: boolean;
  steer: boolean;
}

/** One tuned car/tune identity group from the Tune vs tune screen. */
export interface TuneGroup {
  id: string;
  name: string;
  keys: string[];
  color?: string;
}

/** Persisted recording metadata; derived columns and stats are rebuilt on load. */
export interface StoredRun {
  id: string;
  name: string;
  text: string;
  setup?: Record<string, string>;
  notes?: string;
  routeName?: string;
  fin?: number | null;
  excl?: number[];
  why?: string;
  date?: string | null;
  trim?: TrimRange | null;
  calibration?: unknown;
}

/** A parsed recording: the columns plus metadata and derived distances. */
export interface Run {
  id: string;
  name: string;
  text: string;
  setup: Record<string, string>;
  notes: string;
  routeName: string;
  fin: number | null;
  excl: number[];
  why: string;
  date: string | null;
  trim: TrimRange | null;
  info: CarInfo | null;
  info_snapshots: CarInfoSnapshot[];
  /** the game's own outline of the track, when the take carries it */
  outline: TrackOutline | null;
  recorded_at: string | null;
  best_lap: string | null;
  /** your name in the game's standings; empty when the take has none */
  driver: string;
  seen: InputRanges;
  input: InputKind;
  c: RunColumns;
  n: number;
  car: string;
  when: number | null;
  d: number[];
  /** the samples that are not on the track (analysis/lost-ground.ts); null when all are */
  offTrack: Uint8Array | null;
  i0: number;
  restSamples: number;
  partialStart: boolean;
  standing: boolean;
  calibration?: unknown;
  perf?: { key: string; list: PerfResult[] };
  perfFrom?: number;
  perfTo?: number;
  /** live take columns this run was built from; absent for stored/imported runs */
  sourceTake?: TelemetryTake;
}

export interface ClampWindow {
  a: number;
  b: number;
}

export interface StartLine {
  x: number;
  y: number;
  hx: number;
  hy: number;
}

/** A route group: the recordings that drove the same path. */
export interface RouteGroup {
  rep: Run;
  runs: Run[];
  id: string;
  name: string;
  /** its laps, once the library worked them out for the route shown; the other routes have none */
  cache?: Segment[];
  line: StartLine;
  circuit: boolean;
  /** m from the start where a run is timed to; written by `routeSegs`, only for a route that is no circuit */
  finish?: number;
  trim?: TrimRange | null;
}

export interface CarEvent {
  i: number;
  label: string;
  info?: string;
  speed?: number;
}

export interface Corner {
  a: number;
  b: number;
  k?: number;
  n?: number;
  manual?: boolean;
  dir?: string;
  id?: string;
  derived?: boolean;
  /** where the car really turns, without the approach and the exit drawn around it */
  core?: [number, number];
  /** the way it turns; null when it turns both ways */
  side?: 'left' | 'right' | null;
  /** degrees turned in all */
  turn?: number;
}

export interface BalancePhase {
  n: number;
  over: number;
  under: number;
}

export interface BalanceResult {
  over: number;
  under: number;
  word: string;
  /** oversteer share minus understeer share, -1..1 */
  q: number;
  n: number;
  phase: Partial<Record<'entry' | 'mid' | 'exit', BalancePhase | null>>;
  where: string | null;
  gap: number;
}

export interface BalanceSamples {
  key: string;
  none?: boolean;
  cls?: Int8Array;
  ph?: Int8Array;
  gap?: Float32Array;
}

export interface SegmentStats {
  time: number;
  top: number | null;
  avg: number | null;
  thr: number | null;
  brk: number | null;
  part: number | null;
  bavg: number | null;
  trail: number | null;
  move: number;
  coast: number | null;
  spin: number | null;
  lock: number | null;
  nos: number | null;
  nosUsed: number | null;
  hand: number | null;
  limit: number | null;
  slide: number | null;
  both: number | null;
  apps: number | null;
  taps: number;
  flips: number;
  hits: number | null;
  impacts: number | null;
  rough: number | null;
  air: number | null;
  g: number | null;
  rpm: number | null;
  us: number | null;
  slipRatio: number | null;
  balance: number | null;
  bal: BalanceResult | null;
  shift: Record<string, number>;
}

/** One lap or sprint segment: own channels, clock, distance and stats. */
export interface Segment {
  t0: number;
  key: string;
  run: Run;
  lap: number;
  n: number;
  c: RunColumns;
  t: number[];
  tRaw?: number[];
  d: number[];
  x: number[];
  /** as on the run, for this lap's samples */
  offTrack: Uint8Array | null;
  kmh: number[];
  car: string;
  complete: boolean;
  standing: boolean;
  time: number;
  i0: number;
  slipF: number[] | null;
  slipR: number[] | null;
  excluded: boolean;
  official?: boolean;
  partialStart?: boolean;
  avg?: boolean;
  name?: string;
  color?: string;
  group?: boolean;
  shift?: number;
  trim?: number;
  end?: number;
  win?: ClampWindow;
  st?: SegmentStats | null;
  stKey?: string;
  ev?: CarEvent[];
  evUnits?: string;
  bal?: BalanceSamples | null;
  bad?: { key: string; list: number[] } | null;
  nb?: NosBurst[];
}

/** Basic measured values over a stretch of one segment. */
export interface SegmentMeasurement {
  time: number;
  in: number | null;
  min: number;
  out: number | null;
}

/** Segment detail returned by stats.detail. */
export interface SegmentDetail extends SegmentMeasurement {
  brake: number | null;
  apex: number;
  full: number | null;
  hit: boolean;
  avg: number | null;
}

export interface PerfResult {
  name: string;
  kind: 'go' | 'stop';
  t: number;
  d: number;
  trap?: number;
  nos: boolean;
  slope: number;
  run: Run;
}

export interface PerfSettings {
  units: string;
  pedalOn: number;
  brkDead: number;
  thrDead: number;
  perfNos: boolean;
  perfFlat: boolean;
}

export interface PerfSpecs {
  from: [string, number, number][];
  brake: [string, number, number][];
  dist: [string, number];
}

/** Tables: every cell is either plain text or a typed cell descriptor. */
export interface TableCell {
  t: string | number;
  bg?: string;
  sw?: string;
  dim?: boolean;
  best?: boolean;
  color?: string;
  s?: string | null;
  html?: string;
  wrap?: boolean;
  top?: boolean;
  part?: boolean;
  ref?: boolean;
  need?: boolean;
  warn?: boolean;
  tip?: string;
}
export interface TableColumn {
  t: string;
  s?: string | null;
  a?: number;
  b?: number;
  tip?: string;
  k?: string;
  color?: string;
}
export type TableHeader = string | TableColumn;
export interface TableRow {
  cells: (TableCell | string | number)[];
  /** what a click on the row is about: `data-` attributes by name */
  data?: Record<string, string | number>;
  color?: string;
  key?: string;
  c?: number;
  a?: number;
  b?: number;
  tip?: string;
  t?: string;
  title?: string;
  html?: string;
}
export interface TableModel {
  cols: TableHeader[];
  rows: TableRow[];
}

/** Colours of a user theme file, keyed by role. */
export interface ThemeColors {
  background: string; panel: string; line: string; text: string; dim: string;
  accent: string; accent2: string; good: string; bad: string; needle: string;
}

/** User theme file written by the recorder or the analyzer theme editor. */
export interface ThemeFile {
  kind: 'nfsu2-blackbox-theme';
  version: number;
  name: string;
  base: string;
  colors: ThemeColors;
}

/** Canvas palette produced from a theme name and the current settings. */
export interface ThemePalette extends Record<string, string | boolean | undefined> {
  bg: string; card: string; fg: string; dim: string; line: string; track: string;
  accent: string; upright?: boolean;
}

/** One continuous nitrous burst inside a segment. */
export interface NosBurst {
  i: number;
  j: number;
  dur?: number;
  used?: number | null;
}

/** Aggregate statistics over a list of segments. */
export interface AggregateResult {
  best: Segment | null;
  bestStats: SegmentStats | null | undefined;
  avg: Record<string, number | null>;
  theory: number | null;
  sd: number | null;
  n: number;
}

/** One aggregate statistics table column: key, label, formatter, direction. */
export type StatColumn = [keyof SegmentStats, string, (value: number) => string, number];

/** Every setting the analyzer owns; defaults live in settings/defaults.ts. */
/** What the player on Corners shows (its Customize panel). */
export interface CornerPlayerOptions {
  carTags: boolean;
  offRoadLabels: boolean;
  cornerPanels: boolean;
  /** the second car's own small dash */
  rivalDash: boolean;
  /** 'whole' or 'driven': the line up to where the car is */
  linesDrawn: string;
  brakeMarks: boolean;
  slowestPoint: boolean;
  throttleMarks: boolean;
  tightestPoints: boolean;
  sectorLines: boolean;
  directionArrow: boolean;
  slowMotion: boolean;
}

export interface Settings {
  /** persisted settings-compat migration version */
  settingsVersion: number;
  units: string;
  /** 'auto' or a language code */
  language: string;
  theme: string;
  accent: string;
  skin: number;
  custom: ThemeFile | null;
  simple: boolean;
  level: string;
  tabs: string[] | null;
  section: number;
  /** use the game's own sectors as the sections, where it reported them */
  gameSectors: boolean;
  charted: number;
  crop: boolean;
  circuit: string;
  startMode: string;
  lapView: string;
  lapOrder: string;
  secView: string;
  bestMode: string;
  bestJoin: boolean;
  bestScope: string;
  matrixRows: string;
  matrixCols: string;
  boardAll: boolean;
  lapbar: boolean;
  gshow: string;
  disp: Record<string, Record<string, boolean>>;
  tsort: Record<string, { c: number; dir: number }>;
  charts: string[];
  hard: number;
  full: number;
  pedalOn: number;
  fullAt: number;
  under: number;
  over: number;
  overAngle: number;
  underDeg: number;
  thrDead: number;
  thrMax: number;
  brkDead: number;
  brkMax: number;
  strDead: number;
  strMax: number;
  tyres: boolean;
  slowmo: boolean;
  slowrate: number;
  marks: boolean;
  vcam: string;
  vslow: boolean;
  vq: string;
  vfps: number;
  vspeed: number;
  cspeed: number;
  cloop: boolean;
  clines: string;
  /** the driven lines on the maps, in Corners and in Replay: 'thin', 'normal' or 'thick' */
  lineWidth: string;
  idealLine: boolean;
  /** the race's barriers beside the road, on every map */
  showBarriers: boolean;
  /** the city's streets around a free roam drive in the replay */
  showStreets: boolean;
  cornerPlayer: CornerPlayerOptions;
  cornerPlayerOpen: boolean;
  declutter: boolean;
  raceSheets: RaceSheet[];
  driverName: string;
  groups: TuneGroup[];
  ga: string | null;
  gb: string | null;
  groupsAuto: boolean | string;
  manual: Record<string, ManualCorner[]>;
  avgMode?: string;
  avgWho?: string;
  refs: Record<string, unknown>;
  trim: Record<string, TrimRange>;
  mine: Record<string, unknown>;
  pdf: unknown;
  perfNos: boolean;
  perfFlat: boolean;
  /** Replay: a label by a car with wheels off the road */
  offRoadLabels: boolean;
  /** Tuning without the Dyno cards, the tune planner first */
  plannerOnly: boolean;
  seen: string;
  /** the guided tour: to be offered ('new'), or answered ('seen') */
  tour: '' | 'new' | 'seen';
  /** local page guides already answered, so they do not offer again */
  guides: Record<string, 'done' | 'skipped'>;
  /** global off switch for automatic guide offers (Help & guide) */
  guidesOff: boolean;
  tracksHint: number;
  tab: string | null;
  route: string | null;
  trail?: string;
  cardKey?: string;
  gearCar?: string;
  tuneCar?: string;
  __defAccent?: string;
}

/** Optional overrides for the replay drawer (camera, trails, HUD toggles). */
export interface ReplayEase {
  clock?: number;
  live?: boolean;
  mode?: string;
  at?: number;
  k?: number | null;
  cx?: number | null;
  cy?: number | null;
  rot?: number | null;
}

export interface ReplayMoment {
  a?: number;
  b?: number;
  sa?: number;
  sb?: number;
  n?: number;
  title: string;
  text: string;
  corner?: number;
  key?: string;
  btn?: string;
  [key: string]: unknown;
}

export interface ReplayFocus {
  key: string;
  w: number;
  m?: { a?: number; b?: number; sa?: number; sb?: number; f?: number } | null;
}

export interface ReplayMark {
  a?: number;
  b?: number;
  sa?: number;
  sb?: number;
  f?: number;
  n?: number;
  label?: string;
  title?: string;
  [key: string]: unknown;
}

export interface ReplayHit {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Optional overrides for the replay drawer (camera, trails, HUD toggles). */
export interface ReplayFrameOptions {
  cam?: string;
  follow?: boolean;
  trail?: string;
  sync?: string;
  zoomMul?: number;
  zoom?: number;
  px?: number;
  py?: number;
  board?: boolean;
  tags?: boolean;
  names?: boolean;
  dash?: boolean;
  /** a label by a car that has wheels off the road */
  offRoad?: boolean;
  minimap?: boolean;
  splits?: boolean;
  valid?: Segment[];
  marks?: ReplayMark[] | null;
  ease?: ReplayEase | null;
  /** the colour behind the picture, where it is not the card's */
  paper?: string;
  leader?: string | null;
  caption?: string;
  t?: number;
  moments?: ReplayMoment[];
  focus?: ReplayFocus | null;
  hit?: ReplayHit[];
  off?: Record<string, number> | number | null;
  /** slow down and zoom in at the key moments, whatever the replay's own setting is */
  slowmo?: boolean;
  pts?: readonly (readonly number[])[];
}
