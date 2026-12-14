// The shapes the analyzer passes around. Instead of every factory taking thirty
// loose keys (`getS`, `getSEGS`, `$`, `fmtT`, …), the related ones travel as one
// typed struct: the host scope, the formatters, the theme, the status line, the
// route/lap selection, the view state and the replay clock. A factory declares
// only the structs it needs, and `app/index.ts` builds each struct once.
//
// Members are read and written directly (`sel.SEGS`, `view.tab`, `clock.rate`).
// app/index.ts backs them with accessor properties over its own bindings, so the
// state keeps exactly one owner and there is no getter call at every use.
//
// These are deliberately several small structs, not one: a module that draws a
// chart has no business holding the file actions.

/** The settings object. It is rebuilt from the defaults on reset, so it stays loose. */
export type Settings = any;

/** A lap or a run of one recording, as routes.ts and stats.ts produce them. */
export type Seg = any;
/** One recording: the parsed columns plus its id and distances. */
export type Run = any;
/** A route group: the runs on it, its laps and its name. */
export type RouteGroup = any;

/** Everything the app reaches through the host page. */
export interface Scope {
  document: any;
  /** one element by id inside the host root */
  $: (id: string) => any;
  /** an h2 heading, with an optional standfirst under it */
  h: (title: string, said?: string) => any;
  /** append HTML to the screen */
  add: (html: string) => any;
  /** an h2 with an optional standfirst */
  h3: (title: string, said?: string) => string;
  /** <option> markup */
  opts: (list: any[], cur: any) => string;
  scroll: { y: number; to: (...a: any[]) => void };
  /** listeners are registered through the host, so the shadow window can clean up */
  addEventListener: (...a: any[]) => void;
}

/** The number and label formatters from format.ts. */
export interface Fmt {
  esc: (v: any) => string;
  num: (v: any, digits?: number) => string;
  fmtT: (v: any) => string;
  km: (m: any) => string;
  spd: (v: any) => string;
  unit: () => string;
}

/** The current theme and the way the exporter swaps it for the PDF one. */
export interface Themeish {
  theme: (name?: any) => any;
  look: () => any;
  accent: () => string;
}

/** The busy line, the toast and the message the user sees. */
export interface Notice {
  msg: (text: string) => void;
  toast: (text: string) => void;
  job: (text: string, opts?: any) => void;
  keep: () => boolean;
}

/**
 * The route and lap selection: what is loaded, which run is the reference, how
 * long the route is. The file loading path and the library write it, the screens
 * read it.
 */
export interface Sel {
  S: Settings;
  ALL: Run[];
  ROUTES: RouteGroup[];
  SEGS: Seg[];
  VALID: Seg[];
  REF: Seg | null;
  LEN: number;
  /** the clamp window: the stretch of road every recording of the group covers, which is all any calculation may read */
  WIN: { a: number; b: number };
  isCircuit: boolean;
  routeId: string | null;
  carSel: string;
  refKey: string | null;
  library: any[];
  /** set to null (or to the fresh {key, list}) when the reference lap changes, so corner detection recomputes */
  cornerCache: any;
}

/** Which tab is showing and everything the screens remember about how it looks. */
export interface View {
  tab: string;
  sort: any;
  picked: any;
  extra: any;
  cornerSel: any;
  suspKey: any;
  lapsOpen: any;
  jobStop: any;
  clip: any;
  zoom: any;
  linked: any;
  cursor: any;
  mapLap: any;
  mapMode: any;
  onCursor: any;
  target: any;
  va: any;
  vb: any;
}

/** The replay clock and camera: read by the video exporter, the scrubber and the keyboard. */
export interface Clock {
  clock: number;
  follow: boolean;
  leader: any;
  rate: number;
}
