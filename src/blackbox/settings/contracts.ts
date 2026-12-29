// Shared contracts for the settings modules: one validated store, a context that
// owns open settings copies and the theme being edited, and section controllers.
import type { ThemeLook } from './theme-look';
import type { ThemeMaker } from './theme-maker';

export interface ThemeColors {
  [key: string]: string;
}

export interface ThemeFile {
  kind: 'nfsu2-blackbox-theme';
  version: number;
  name: string;
  base: string;
  colors: ThemeColors;
}

export interface ThemeDraft {
  n: number;
  id: string | null;
  name: string;
  base: string;
  colors: ThemeColors;
  dirty?: boolean;
}

export interface SettingsStore {
  hotkey: string;
  saveKey: string;
  themeRec: string;
  themeLive: string;
  themeAnalyzer: string;
  dTarget: string;
  dPick: string;
  dEnabled: boolean;
  dSave: boolean;
  /** delta times in free roam too */
  dRoam: boolean;
  dRoamLaps: boolean;
  sizeCheck: boolean;
  /** the live delta flashes the game's sector times */
  secFlash: boolean;
  /** the menus leave their notes and tips out */
  declutter: boolean;
  bestCsv: boolean;
  /** 'auto' follows the recorder telemetry format; otherwise csv/zip/jsonl */
  bestFormat: string;
  bestAuto: boolean;
  autoUpdate: boolean;
  sec: Record<string, boolean>;
  customThemes: Record<string, ThemeFile>;
  [key: string]: unknown;
}

export interface SettingsMount {
  el: HTMLElement;
  onResize?: () => void;
}

export interface DeltaApi {
  read(): DeltaState;
  list(): any[];
  get(id: string): any;
  setTarget(mode: string, pick: string): void;
  target(): any;
  setSave(on: boolean): void;
  saving(): boolean;
  setEnabled(on: boolean): void;
  enabled(): boolean;
  remove(id: string): boolean;
  forget(id: string): boolean;
  rename(id: string, title: string): boolean;
  removeRun(runId: string): boolean;
  keepFastest(count: number, keepIds?: string[]): number;
  bytes(): Promise<number>;
  backup(): Promise<LapRecord[]>;
  restore(list: any[]): Promise<{ added: number; skipped: number; bad: number }>;
  clear(): void;
  setRoam(on: boolean): void;
  setRoamLaps(on: boolean): void;
  roam(): { stretches: number; cars: number; bytes: number };
  clearRoam(): void;
  backupRoam(): unknown[];
  restoreRoam(list: unknown): number;
  inRace?(message: any): boolean;
}

export interface SettingsContext {
  panel: HTMLElement;
  store: SettingsStore;
  save(): void;
  listeners: Array<() => void>;
  mounts: SettingsMount[];
  draft: ThemeDraft | null;
  delta(): DeltaApi | null;
  customCss(): void;
  refresh(el: HTMLElement): void;
  notify(): void;
  refreshAll(): void;
  changed(): void;
}

export interface MenuPart {
  html?(...args: any[]): string;
  refresh?(...args: any[]): void;
  click?(button: HTMLButtonElement): string;
  input?(control: HTMLInputElement | HTMLSelectElement): string | boolean;
  change?(target: EventTarget | null, element: HTMLElement): boolean;
}

export interface SettingsLook {
  customOf(value: unknown): ThemeFile | null;
  showing(): boolean;
  baseOf(value: unknown): string;
  liveTheme(): ThemeFile | null;
  liveLook(theme: ThemeFile): Record<string, string>;
  customCss(): void;
  themeSheet(css: string): void;
  importTheme(): void;
  setTheme(part: 'rec' | 'live' | 'analyzer', value: string, fromAnalyzer?: boolean): void;
  setAll(name: string, fromAnalyzer?: boolean): void;
  base(part: 'rec' | 'live' | 'analyzer'): string;
  readonly maker?: ThemeMaker;
}

export interface MenuClassNames {
  sec: string;
  sum: string;
  line: string;
  row: string;
  note: string;
  sub?: string;
  divider?: string;
  credit?: string;
  keys?: boolean;
  delta?: boolean;
  [key: string]: unknown;
}
