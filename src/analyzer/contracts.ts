// UI contracts and shared callback names. Domain shapes live in model.ts;
// this module holds the small dependency structs the screens and UI factories
// receive. No module reaches shared scope: app/index.ts owns the state and
// builds these structs with accessor properties over its bindings.

import type {
  AggregateResult,
  BalanceResult,
  CarEvent,
  Channel,
  Corner,
  PerfResult,
  SegmentStats,
  RouteGroup,
  Run,
  Segment,
  SegmentDetail,
  SegmentMeasurement,
  Settings,
  TableCell,
  TableColumn,
  TableHeader,
  TableModel,
  TableRow,
  TuneGroup,
} from './model';
import type { GameSectorTime } from './analysis/game-sectors';

export type {
  AggregateResult,
  BalanceResult,
  CarEvent,
  Channel,
  Corner,
  PerfResult,
  SegmentStats,
  RouteGroup,
  Run,
  Segment,
  SegmentDetail,
  SegmentMeasurement,
  Settings,
  TableCell,
  TableColumn,
  TableHeader,
  TableModel,
  TableRow,
  TuneGroup,
};

/** Host page operations the analyzer reaches through the scope object. */
export interface Scope {
  document: Document;
  $: ElementLookup;
  h: TextBuilder;
  add: HtmlBuilder;
  h3: (title: string, said?: string) => string;
  opts: (list: Segment[], cur: string | null) => string;
  scroll: {
    readonly y: number;
    to(x: number, y: number, behavior?: ScrollBehavior): void;
    to(options: { top: number; behavior?: ScrollBehavior }): void;
  };
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions) => void;
}

/** Theme lookup and the printer theme swap. */
export interface Themeish {
  look: () => import('./model').ThemePalette;
  accent: () => string;
}

/** The current route/lap selection and loaded library; owned by app/index.ts. */
export type Seg = Segment;

export interface Sel {
  S: Settings;
  ALL: Run[];
  ROUTES: RouteGroup[];
  SEGS: Segment[];
  VALID: Segment[];
  REF: Segment | null;
  LEN: number;
  WIN: { a: number; b: number };
  isCircuit: boolean;
  routeId: string | null;
  carSel: string;
  refKey: string | null;
  library: LibraryEntry[];
  cornerCache: { key: string; list: Corner[] } | null;
}

/** One row of the current library: a route/car pair and its best lap. */
export interface LibraryEntry {
  g: RouteGroup;
  car: string;
  n: number;
  best: Segment | null;
}

/** Which tab is showing and the UI state screens remember. */
export interface View {
  tab: string;
  sort: { k: string; dir: number };
  mxSort?: { c: number; dir: number };
  picked: Set<string> | null;
  extra: string;
  cornerSel: number | null;
  stretch: { a: number; b: number; title?: string; n?: string } | null;
  cornerAuto: boolean;
  suspKey: string | null;
  /** the lap on the per-wheel brake and tire charts */
  brakeKey: string | null;
  /** which wheels the per-wheel charts draw: front left, front right, rear left, rear right */
  wheelsShown: boolean[];
  lapsOpen: boolean;
  jobStop: (() => void) | null;
  /** saved recordings are still being read at startup */
  loadingRecords: boolean;
  clip: { a: number; b: number; title?: string; ref?: string } | null;
  zoom: number[] | null;
  linked: LinkedChart[];
  cursor: number | null;
  mapLap: string | null;
  mapMode: string;
  onCursor: (() => void) | null;
  target: HTMLElement | null;
  va: string | null;
  vb: string | null;
}

/** One linked canvas chart used by the chart/share screens. */
export interface LinkedChart {
  cv: HTMLCanvasElement;
  base?: HTMLCanvasElement;
  series: ChartSeries[];
  height: number;
  zero?: boolean;
  drag?: number[] | null;
}

/** Replay clock and camera state. */
export interface Clock {
  clock: number;
  follow: boolean;
  leader: string | null;
  rate: number;
}

/** DOM element lookup inside the analyzer root; form controls expose value/checked. */
export type AnalyzerElement = HTMLElement & { value: string; checked: boolean };
export type ElementLookup = (id: string) => AnalyzerElement;
/** Append HTML to the current screen or column target. */
export type HtmlBuilder = (html: string) => HTMLDivElement;
/** Append a merged-screen section heading and optional standfirst. */
export type PartBuilder = (title: string, said?: string) => HTMLDivElement;
/** Heading / subheading markup, rendered as HTML. */
export type TextBuilder = (title: string, said?: string) => string;
/** Escape a value for HTML text or an attribute. */
export type EscapeHtml = (value: unknown) => string;
/** Format a number in the operator's current unit setting. */
export type NumberText = (value: number | null | undefined, digits?: number) => string;
/** Format a time in seconds as `12.34 s` or `1:02.34`. */
export type TimeText = (seconds: number | null | undefined) => string;
/** Format metres as kilometres with fixed precision. */
export type KmText = (metres: number) => string;
/** Convert km/h to the currently selected display unit. */
export type SpeedText = (kmh: number | null | undefined) => number | null;
/** The current speed unit label (`km/h` or `mph`). */
export type UnitText = () => string;
/** The label of a lap or run segment. */
export type LabelText = (segment: Segment) => string;
/** Measure a segment between two route distances. */
export type SegmentQuery = (segment: Segment, a: number, b: number) => SegmentMeasurement | null;
export type DetailQuery = (segment: Segment, a: number, b: number) => SegmentDetail | null;
/** Read a channel value at a route distance. */
export type AtQuery = (segment: Pick<Segment, 'x' | 'n' | 'win'>, values: Channel | number[] | null | undefined, x: number) => number | null;
/** Pick one segment out of a list (fastest/newest), or null when empty. */
export type SegmentPick = (list: Segment[]) => Segment | null;
/** Compute a scalar summary over a segment list. */
export type SegmentNumber = (list: Segment[]) => number | null;
/** The laps currently selected for charts/tables. */
export type SelectedSegments = () => Segment[];
/** A boolean setting/state check. */
export type StateFlag = () => boolean;
/** The current reference mode (`lap`, `auto` or `none`). */
export type RefMode = () => string;
/** A no-argument UI callback. */
export type Action = () => void;
/** A table producer bound to the current analyzer state. */
export type TableBuilder = (...args: unknown[]) => TableModel;
/** World point projected onto a map; the optional third value is sample index/distance. */
export type WorldPoint = [number, number, number?];
/** Fit world points into a box and return a projector from world x/y to pixels. */
export type Projector = (
  points: readonly (readonly number[])[],
  X: number,
  Y: number,
  W: number,
  H: number,
  pad?: number,
) => (x: number, y: number) => [number, number];

/** Size a canvas to its container at the current pixel ratio. */
export type CanvasFit = (canvas: HTMLCanvasElement, height: number) => [CanvasRenderingContext2D, number];
/** Draw text in the current canvas theme. */
export type CanvasText = (
  context: CanvasRenderingContext2D,
  value: unknown,
  x: number,
  y: number,
  size: number,
  color?: string,
  weight?: number,
  align?: CanvasTextAlign,
) => void;
/** The route currently selected in the library. */
export type CurrentRoute = () => RouteGroup | null;
/** A replay watch button for a stretch of road. */
export type WatchButton = (
  key: string,
  other: string | null | undefined,
  a: number,
  b: number,
  title?: string,
  text?: string,
) => string;
/** Collapsible long-list helper shared by screens. */
export type FoldList = (
  id: string,
  title: string,
  items: string[],
  options?: { open?: boolean; count?: string; cls?: string; find?: string },
) => string;
/** Split layout: main content first in the DOM order contract, side controlled. */
export type SplitLayout = (main: () => void, side: () => void) => void;

/** Matrix producer result used by the laps section grid. */
export interface MatrixData {
  cols: { a: number; b: number; t: string; tip: string; c?: Corner }[];
  rows: Segment[];
  vals: (number | null)[][];
  mins: number[];
  /** the game's own time of a cell, where it has one */
  game: (GameSectorTime | null)[][];
  fast: Segment | null;
}
/** One corner comparison row between two laps/runs. */
export interface CornerRow {
  c: Corner;
  a: SegmentDetail;
  b: SegmentDetail;
  d: number;
}
/** One computed tune group used by the tune comparison tables. */
export interface TuneComparison {
  g: TuneGroup;
  segs: Segment[];
  color?: string;
  agg: AggregateResult;
  avg: Segment;
  best: Segment;
}
/** The two tune groups compared on the Tune vs tune screen. */
export type TunePair = [TuneComparison, TuneComparison];
/** One loss row in the corner loss table. */
export interface LossRow {
  c: Corner;
  s: Segment;
  loss: number;
  top: Segment;
  why: string;
}

/** Everything table producers read from the analyzer. Rebuilt fresh per call. */
export interface TableDeps {
  /** time past the edges of the game's road; null where that is not known */
  pastEdge: (lap: Segment) => import('./analysis/road-edges').PastEdge | null;
  S: Settings;
  SEGS: Segment[];
  VALID: Segment[];
  REF: Segment | null;
  LEN: number;
  WIN: { a: number; b: number };
  SETUP: string[];
  STATS: import('./model').StatColumn[];
  sort: { k: string; dir: number };
  library: LibraryEntry[];
  isCircuit: boolean;
  fastest: SegmentPick;
  newest: SegmentPick;
  refState: () => string;
  stats: (segment: Segment) => SegmentStats;
  label: LabelText;
  segment: SegmentQuery;
  shared: (segments: Segment[]) => { a: number; b: number };
  sections: () => [number, number][];
  gameTime: (segment: Segment, sector: number) => GameSectorTime | null;
  detail: DetailQuery;
  reasons: (me: SegmentDetail, best: SegmentDetail) => string;
  corners: () => Corner[];
  allCorners: () => Corner[];
  cornerName: (corner: Corner) => string;
  startAffected: (segment: Segment, corner: Corner) => boolean;
  events: (segment: Segment) => CarEvent[];
  isHard: (segment: Segment, event: CarEvent) => boolean;
  unit: UnitText;
  spd: SpeedText;
  km: KmText;
  at: AtQuery;
  aggregate: (segments: Segment[]) => AggregateResult;
  average: (segments: Segment[], name: string, color: string) => Segment;
  lead: (text: unknown, watch: string) => TableCell;
  tuneKey: (subject: Run | Segment) => string;
  tuneName: (subject: Run | Segment) => string;
  carFacts: (subject: Run | Segment) => [string, string][];
  typedFacts: (subject: Run | Segment) => [string, string][];
  balanceOf: (segment: Segment, lo?: number, hi?: number) => BalanceResult | null;
  balanceText: (balance: BalanceResult) => string;
  groupSegs: (group: TuneGroup) => Segment[];
  cornerWatch: (row: LossRow, other: string | null | undefined, text?: string) => string;
  spread: (values: number[]) => number | null;
}

/** Format one acceleration/braking test cell against the best time. */
export type PerfCell = (
  value: PerfResult | null,
  best: number | null | undefined,
  units: string,
) => { t: string; dim?: boolean; best?: boolean };

/** One plotted line in a linked chart. */
export interface ChartSeries {
  name?: string;
  color: string;
  dash?: number[] | null;
  f: (x: number) => number | null | undefined;
}
/** Linked chart engine: shared zoom/cursor canvases and their series helpers. */
export interface ChartKit {
  chart: (title: string, series: ChartSeries[], height: number, zero?: boolean) => void;
  paint: (it: LinkedChart) => void;
  repaint: () => void;
  barsChart: (g: CanvasRenderingContext2D, w: number, H: number, x?: number, y?: number) => void;
  series: (list: Segment[], get: (segment: Segment) => Channel | null | undefined) => ChartSeries[];
  legend: (list: Segment[]) => string;
  diffChannel: (A: Segment, s: Segment) => (x: number) => number | null;
}
/** Map card request from a screen: fields read by the drawer plus optional extras. */
export type MapRequest = () => Record<string, unknown> & {
  lap?: Segment | null;
  other?: Segment | null;
  mode?: string;
};
/** Track map card factory. */
export type MapCard = (request: MapRequest, title?: string) => () => void;
