// Typed runtime object shared by the live overlay modules. The overlay mount wires
// the pieces into this state; modules depend only on the LiveRuntime contract.
import type { SettingsWindow } from '@nfsu2/common/ui/settings-window';
import type { CommonApi } from '@nfsu2/common/bridge/PageBridge';
import type { LiveRuntime, LiveSettings, LiveExtra, FloatingPiece, LiveColors, CarInfo, CarMessage, HistoryPoint } from './types';
import type { LiveCatalog } from './catalog';
import type { OverlayPainter } from './paint';
import type { LiveSettingsStore } from './store';
import { LOOKS } from './looks';
import { SectorSplits } from './sector-splits';

export class LiveRuntimeState implements LiveRuntime {
  embedded = false;
  panel: HTMLElement;
  button: HTMLButtonElement;
  common: CommonApi | null;
  deltaAvailable: boolean;
  box!: HTMLDivElement;
  canvas!: HTMLCanvasElement;
  menu: HTMLElement | null = null;
  settings: SettingsWindow | null = null;
  free: HTMLDivElement | null = null;
  mainG!: CanvasRenderingContext2D;
  g!: CanvasRenderingContext2D;
  state!: LiveSettings;
  save: () => void = () => {};
  saveAtRest: () => void = () => {};
  C: LiveColors = LOOKS.ug;
  themeName = 'ug';
  deltaVersion = 0;
  message: CarMessage | null = null;
  carInfo: CarInfo | null = null;
  nosSeen = 1;
  sectors = new SectorSplits();
  history: HistoryPoint[] = [];
  dirty = false;
  arrangeUntil = 0;
  FULL = new Set<string>();
  pieces = new Map<string, FloatingPiece>();
  EXTRA: LiveExtra[] = [];
  catalog!: LiveCatalog;
  WIDGETS!: LiveCatalog['WIDGETS'];
  STYLES!: LiveCatalog['STYLES'];
  HEIGHT!: LiveCatalog['HEIGHT'];
  PRESETS!: LiveCatalog['PRESETS'];

  paint: LiveRuntime['paint'] = () => false;
  draw: LiveRuntime['draw'] = () => {};
  drawPart: LiveRuntime['drawPart'] = () => {};
  drawPieces: LiveRuntime['drawPieces'] = () => {};
  arranged: LiveRuntime['arranged'] = () => {};
  place: LiveRuntime['place'] = () => {};
  refreshControls: LiveRuntime['refreshControls'] = () => {};
  changed: LiveRuntime['changed'] = () => {};
  grp: HTMLElement | null = null;
  setBtn: HTMLButtonElement | null = null;
  lockBtn: HTMLButtonElement | null = null;
  tint: () => void = () => {};
  lockKeyName: () => string = () => 'Shift+L';
  painter!: OverlayPainter;
  store!: LiveSettingsStore;

  constructor(panel: HTMLElement, button: HTMLButtonElement, common: CommonApi | null, deltaAvailable: boolean) {
    this.panel = panel;
    this.button = button;
    this.common = common;
    this.deltaAvailable = deltaAvailable;
    this.themeName = common ? common.base('live') : 'ug';
  }

  theme = (): string => this.themeName;

  styleOf = (id: string): string => this.catalog?.lookFor(id, this.state?.style?.[id]) ?? '';

  heightOf = (id: string): number => this.catalog?.heightFor(id, this.styleOf(id)) ?? 0;
}
