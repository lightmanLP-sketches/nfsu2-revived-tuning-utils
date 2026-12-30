// Shared types for BLACKBOX: what the delta times keep and answer, and the objects the
// parts of BLACKBOX hang on the page for each other (window.SLPTuningUtils_NFSU2…). Checked with
// `npm run typecheck`.

/** the extension's API where it runs as an extension (absent in the userscript) */
declare const chrome: any;

declare module '*.css' {
  const css: string;
  export default css;
}

declare module '*.woff2' {
  /** the font file's bytes (the build's binary loader inlines it) */
  const bytes: Uint8Array;
  export default bytes;
}
declare module 'virtual:analyzer-assets' {
  // the analyzer's stylesheets, markup and script, made by the build
  export const ANALYZER_CSS: string;
  export const ANALYZER_REPORT_CSS: string;
  export const ANALYZER_MARKUP: string;
  export const ANALYZER_APP: string;
}

/** One stored point of a lap, about 3 m apart:
 * [x, y, time s, brake on (0/1, the foot brake or the handbrake), km/h,
 *  least throttle %, most brake %, most handbrake %, nitrous on (0/1)] (older laps have fewer). */
type DeltaPoint = number[];

/** A lap kept by the delta times: a best (no kind), a race lap ('lap'), or the ideal
 * lap made from your laps ('ideal', never stored). */
interface LapRecord {
  id: string;
  kind?: 'lap' | 'ideal';
  when?: number;
  car: string;
  model?: string;
  /** race name and direction, "Name|f" or "Name|r"; none for an old free-roam run */
  race?: string;
  /** race kind (circuit, sprint …) */
  rk?: string;
  /** the game's route key, "<map>:<track>:<f|r>"; none on laps kept before it existed */
  rkey?: string;
  /** the game said the lap was not clean (a reset, a tow or autopilot): listed, never raced */
  inv?: boolean;
  /** the run that drove it: a best and its own lap share this */
  run?: string;
  x0: number;
  y0: number;
  dir: number[];
  time: number | null;
  len?: number;
  /** null while it waits in storage only (read back with warm) */
  pts: DeltaPoint[] | null;
  /** timed from a standstill */
  ss?: boolean;
  /** the player's name for the lap */
  title?: string;
  /** an old free-roam run's name */
  name?: string;
  bytes?: number;
  warming?: boolean;
}

/** Where you are on the lap you race against (for the parts that follow it). */
interface DeltaOn {
  route?: string;
  pts: DeltaPoint[];
  i: number;
  f: number;
  step: number;
  speed: number;
}

/** What the last lap was, shown for a few seconds after the line. */
interface DeltaFlash {
  time?: number;
  best?: number | null;
  until?: number;
  at?: number;
  tag?: string;
  saved?: boolean;
  replaced?: boolean;
  /** the lap was timed from a standstill */
  standing?: boolean;
  /** a canyon from end to end, no lap */
  isSprint?: boolean;
  note?: string;
}

/** What SLPTuningUtils_NFSU2Delta.read() answers. */
interface DeltaState {
  disabled?: boolean;
  status: 'idle' | 'learning' | 'ok' | 'off' | 'roam';
  delta?: number;
  time?: number;
  best?: number | null;
  tag?: string;
  mode?: string;
  on?: DeltaOn;
  flash?: DeltaFlash | null;
  saved?: number;
  roam?: boolean;
  /** free roam only: what the stretch under way and the one before it are like */
  stretch?: import('@nfsu2/delta/roam/RoamTracker').RoamState;
}

interface BlackboxCommonApi {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  base(part: 'rec' | 'live' | 'analyzer'): string;
  liveLook(): unknown;
  refresh(): void;
  restyle(): void;
  on(listener: () => void): void;
  mount(container: Element, classes: import('./settings/contracts').MenuClassNames): HTMLDivElement;
  exportAll(): void;
}

interface Window {
  SLPTuningUtils_NFSU2Delta?: any;
  SLPTuningUtils_NFSU2BestLap?: any;
  SLPTuningUtils_NFSU2Common?: BlackboxCommonApi;
  SLPTuningUtils_NFSU2Rec?: any;
  SLPTuningUtils_NFSU2Say?: (text: string) => void;
  SLPTuningUtils_NFSU2Feed?: any;
  SLPTuningUtils_NFSU2Live?: any;
  /** names of the add-ons this build has (the updater mentions them) */
  SLPTuningUtils_NFSU2Addons?: string[];
  SLPTuningUtils_NFSU2Opts?: Record<string, any>;
  SLPTuningUtils_NFSU2_NO_LIVE?: boolean;
  SLPTuningUtils_NFSU2_NO_STORE?: boolean;
  SLPTuningUtils_NFSU2Theme?: any;
  SLPTuningUtils_NFSU2DeliverCsv?: (text: string, fileName: string) => boolean;
  SLPTuningUtils_NFSU2DeliverFile?: (bytes: Uint8Array, fileName: string) => boolean;
  SLPTuningUtils_NFSU2DeliverJsonl?: (text: string, fileName: string) => boolean;
  SLPTuningUtils_NFSU2SaveFile?: (fileName: string, blob: Blob) => Promise<void>;
  SLPTuningUtils_NFSU2AskFileName?: (suggested: string) => string | null;
  nfsu2Widget?: import('@nfsu2/common/widget-api').WidgetApi;
}
