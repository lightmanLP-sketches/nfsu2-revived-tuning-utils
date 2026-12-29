// Typed model shared by the live overlay modules. No Blackbox imports here.
import type { LoadMessages } from '@nfsu2/common/i18n/Translator';
import type { SettingsWindow } from '@nfsu2/common/ui/settings-window';
import type { CommonApi } from '@nfsu2/common/bridge/PageBridge';
import type { SectorSplits } from './sector-splits';
import type { CanvasSurface } from './overlay/CanvasSurface';
import type { LiveCatalog } from './catalog';
import type { LiveSettingsStore } from './store';
import type { OverlayPainter } from './paint';

export interface LivePosition {
  x: number;
  y: number;
}

export interface LiveSettings {
  open: boolean;
  locked: boolean;
  x: number | null;
  y: number | null;
  w: number;
  /** See-through: how solid the whole widget is, 1 = fully */
  opacity: number;
  /** how dark the background behind the widget is, 0 = none */
  backing: number;
  columns: 1 | 2;
  fps: 'game' | number;
  noSpeedo: boolean;
  v: number;
  show: string[];
  borderless: boolean;
  bare: boolean;
  outline: 'off' | 'normal' | 'strong';
  /** used only while the recorder, whose language setting is for every tool, is not there */
  language: string;
  free: boolean;
  reversed: boolean;
  /** RPM where the dial's complementary blue zone ends; 0 = off (no blue zone). */
  rpmComplementary: number;
  /** RPM where the dial's yellow zone starts; 0 = automatic (the power band). */
  rpmYellow: number;
  /** RPM where the dial's red zone starts; 0 = automatic (the shift point). */
  rpmRed: number;
  pos: Record<string, LivePosition>;
  wscale: Record<string, number>;
  /** per-part narrow free-layout state; kept for reuse by wide layout later */
  minimal: Record<string, boolean>;
  style: Record<string, string>;
  fitHint: boolean;
  [key: string]: unknown;
}

export type TelemetryUnits = 'kmh' | 'mph';

export interface CarWheels {
  slipLong?: number[];
  slipLat?: number[];
}

export interface CarRaceState {
  kind?: string;
  name?: string;
  position?: number;
  racers?: number;
  laps?: number;
  lap?: number;
  lapTime?: number;
  raceTime?: number;
}

export interface CarVehicleState {
  world?: boolean;
  menu?: boolean;
  paused?: boolean;
  roam?: boolean;
  driving?: boolean;
  photo?: boolean;
  drone?: boolean;
  skate?: boolean;
  hudHidden?: boolean;
}

export interface CarMessage {
  nfsu2?: string;
  speed?: number;
  rpm?: number;
  rpmRedline?: number;
  rpmMax?: number;
  gear?: number;
  throttle?: number;
  brake?: number;
  steer?: number;
  handbrake?: number;
  boost?: number;
  nitrous?: number;
  nitrousOn?: boolean;
  wheels?: CarWheels;
  accel?: number[];
  race?: CarRaceState;
  units?: TelemetryUnits;
  district?: string;
  state?: CarVehicleState;
  carModel?: string;
  [key: string]: unknown;
}

export interface CarCurve {
  rpm?: number[];
  torque?: number[];
}

export interface CarInfo {
  curve?: CarCurve;
  gearRatios?: number[];
  nitrousMax?: number;
  [key: string]: unknown;
}

export interface DeltaFlash {
  at?: number;
  time?: number;
  best?: number | null;
  tag?: string;
  saved?: boolean;
  standing?: boolean;
  /** a canyon from end to end, no lap */
  isSprint?: boolean;
  replaced?: boolean;
  note?: string;
}

/** Free roam: the stretch of street under way and the one before it. */
export interface DeltaStretch {
  note?: 'off' | 'no-map' | 'waiting' | 'sprint';
  isKnown?: boolean;
  isNew?: boolean;
  split?: { time: number; gap: number | null; isBest: boolean; at: number } | null;
}

export interface DeltaSnapshot {
  status: 'idle' | 'learning' | 'ok' | 'off' | 'roam';
  disabled?: boolean;
  delta?: number;
  best?: number | null;
  tag?: string;
  mode?: string;
  flash?: DeltaFlash | null;
  saved?: number;
  roam?: boolean;
  stretch?: DeltaStretch;
  on?: unknown;
}

export interface HistoryPoint {
  time: number;
  speed: number;
  r: number;
  t: number;
  b: number;
}

export interface LiveColors {
  fg: string;
  soft: string;
  cool: string;
  go: string;
  stop: string;
  needle: string;
  track: string;
  ring: string;
  face: string;
}

export interface PartStyle {
  id: string;
  label: string;
  height: number;
}

export type CompatPartStyle = readonly [id: string, label: string, height: number];

export interface AddonSectionInput {
  dataset: Record<string, string | undefined>;
  value?: string;
  checked?: boolean;
  closest(selector: string): Element | null;
  blur(): void;
}

export interface AddonPartDefinition {
  id: string;
  name: string;
  height: number;
  after?: string;
  styles?: readonly (PartStyle | CompatPartStyle)[];
  racesOnly?: boolean;
  ready?: (delta: DeltaSnapshot) => boolean;
  fullBox?: boolean;
  section?: string;
  draw(kit: AddonDrawingKit, car: CarMessage, width: number): void;
  alt?: Record<string, (kit: AddonDrawingKit, car: CarMessage, width: number) => void>;
  input?(element: HTMLElement, state: LiveSettings): boolean;
  refresh?(menu: HTMLElement): void;
}

export interface AddonDrawingKit {
  g: CanvasRenderingContext2D;
  C: LiveColors;
  text: CanvasSurface['text'];
  label: CanvasSurface['label'];
  bare(): boolean;
  arranging(): boolean;
  bar: CanvasSurface['bar'];
  clamp(value: number): number;
  num(value: unknown): number;
  lapClock(seconds: number): string;
  kmhShown(kmh: number): number;
  unitText(): string;
  best(): DeltaSnapshot;
  styleOf(id: string): string;
  theme: string;
}

export interface LiveExtra extends AddonPartDefinition {
  refresh?(menu: HTMLElement): void;
  input?(element: HTMLElement, state: LiveSettings): boolean;
}

export interface FloatingPiece {
  el: HTMLDivElement;
  cv: HTMLCanvasElement;
  crop: { x: number; y: number; w: number; h: number } | null;
  key: string;
  looks: number;
  lookedAt: number;
  placed?: string;
}

export interface LoopStats {
  draws: number;
  ms: number;
  looping: boolean;
}

export interface LiveLoop {
  stats: LoopStats;
  start(): void;
  stop(): void;
  wake(): void;
  running(): boolean;
}

export interface LiveFitHint {
  start(): void;
  stop(): void;
  running(): boolean;
}

export interface LiveHostControls {
  grp: HTMLElement;
  /** only where the overlay is by itself */
  setBtn: HTMLButtonElement | null;
  lockBtn: HTMLButtonElement;
  tint: () => void;
  lockKeyName: () => string;
}

export interface LiveRuntime {
  /** drawn inside a widget page, which has no window, menu or free layout */
  embedded: boolean;
  panel: HTMLElement;
  button: HTMLButtonElement;
  common: CommonApi | null;
  deltaAvailable: boolean;
  box: HTMLDivElement;
  canvas: HTMLCanvasElement;
  /** the overlay's pages in the settings window */
  menu: HTMLElement | null;
  settings: SettingsWindow | null;
  free: HTMLDivElement | null;
  mainG: CanvasRenderingContext2D;
  g: CanvasRenderingContext2D;
  state: LiveSettings;
  save: () => void;
  saveAtRest: () => void;
  C: LiveColors;
  themeName: string;
  deltaVersion: number;
  message: CarMessage | null;
  carInfo: CarInfo | null;
  nosSeen: number;
  sectors: SectorSplits;
  history: HistoryPoint[];
  dirty: boolean;
  arrangeUntil: number;
  FULL: Set<string>;
  pieces: Map<string, FloatingPiece>;
  EXTRA: LiveExtra[];
  catalog: LiveCatalog;
  WIDGETS: LiveCatalog['WIDGETS'];
  STYLES: LiveCatalog['STYLES'];
  HEIGHT: LiveCatalog['HEIGHT'];
  PRESETS: LiveCatalog['PRESETS'];
  styleOf(id: string): string;
  heightOf(id: string): number;
  theme(): string;
  paint(canvas: HTMLCanvasElement, ids: string[], columns: 1 | 2, width: number, partWidth?: number): boolean;
  draw(): void;
  drawPart(id: string, car: CarMessage, width: number): void;
  drawPieces(ids: string[]): void;
  arranged(ms?: number): void;
  place(): void;
  refreshControls(): void;
  changed(): void;
  grp: HTMLElement | null;
  setBtn: HTMLButtonElement | null;
  lockBtn: HTMLButtonElement | null;
  tint: () => void;
  lockKeyName: () => string;
  painter: OverlayPainter;
  store: LiveSettingsStore;
}

export interface BrakingOptions {
  lead?: number;
  lift?: boolean;
  throttle?: boolean;
}

export interface LiveDeltaHost {
  available: boolean;
  install?: () => void;
  read: () => DeltaSnapshot;
  setTarget?: (mode: string, pick: string) => void;
}

export interface LiveSetupOptions {
  panel?: HTMLElement;
  button?: Element | null;
  container?: HTMLElement;
  embedded?: boolean;
  /** explicit host services for embedded/widget mounts; omitted mounts resolve page APIs */
  common?: CommonApi | null;
  delta?: LiveDeltaHost;
  braking?: BrakingOptions;
  /** where the languages are; without it the overlay stays English */
  loadMessages?: LoadMessages;
}
