// Drawing kit every live part draws with: text with a readable edge, bars, the minimap
// ring, speed units, tire state, delta access and the overlay's active canvas/colours.
// Methods are bound arrow fields so parts/add-ons can destructure them safely.
import { revsOf, type Revs } from './engine';
import { deltaApi } from '../common/page-api';
import type { CarInfo, CarMessage, DeltaSnapshot, HistoryPoint, LiveColors, LiveSettings } from './types';
import type { SectorSplits } from './sector-splits';

export const HISTORY_MS = 8000;

/** What a tire is doing, by colour (slip is good: a tire working at its best). */
export const TIRE = { spin: '#ef4444', lock: '#3b82f6', slide: '#f97316', slip: '#22c55e' } as const;

export interface TireState {
  word: string;
  color: string;
  amount: number;
}

export interface KitContext {
  g: CanvasRenderingContext2D;
  C: LiveColors;
  state: LiveSettings;
  message: CarMessage | null;
  carInfo: CarInfo | null;
  nosSeen: number;
  history: HistoryPoint[];
  sectors: SectorSplits;
  arrangeUntil: number;
  deltaVersion: number;
  theme(): string;
  styleOf(id: string): string;
}

const AMBER = '#f59e0b';
export type DeltaReader = () => DeltaSnapshot;

export class DrawingKit {
  private bestMessage: CarMessage | null = null;
  private bestVersion = -1;
  private bestValue: DeltaSnapshot | null = null;

  constructor(private readonly ctx: KitContext, private readonly readDelta: DeltaReader = () => deltaApi().read() as unknown as DeltaSnapshot) {}

  readonly num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

  readonly clamp = (value: number): number => Math.max(0, Math.min(1, value));

  readonly at = (path: number[] | undefined, index: number): number => this.num(path?.[index]);

  /** A part's own heading or legend (DELTA, TIRES, THR...); omitted when Values only is on. */
  readonly label = (text: string, x: number, y: number, size: number, color?: string, align?: CanvasTextAlign, weight?: number): void => {
    if (!this.ctx.state.bare) this.text(text, x, y, size, color, align, weight);
  };

  readonly text = (text: string, x: number, y: number, size: number, color?: string, align?: CanvasTextAlign, weight?: number): void => {
    const g = this.ctx.g;
    const state = this.ctx.state;
    const theme = this.theme();
    const thin = theme === 'min' || theme === 'digi';
    const claude = theme === 'claude';
    g.font = claude
      ? `${(weight || 600) >= 700 ? 700 : 500} ${size <= 10 ? Math.max(11, size + 2) : size + 1}px ${size >= 13 ? 'Georgia, "Iowan Old Style", serif' : "BBXG, 'Arial Narrow', sans-serif"}`
      : `${thin ? '' : 'italic '}${(weight || 600) >= 700 ? (thin ? 600 : 800) : 500} ${size <= 10 ? Math.max(11, size + 2) : size + 1}px BBXG, 'Arial Narrow', sans-serif`;
    g.fillStyle = color || this.ctx.C.fg;
    g.textAlign = align || 'left';
    g.lineJoin = 'round';
    g.lineWidth = 2.5;
    const edge = state.outline === 'strong' ? 4.5 : state.outline === 'off' ? 0 : thin ? 2 : 2.5;
    if (edge) {
      g.strokeStyle = state.outline === 'strong' ? '#000' : thin ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.8)';
      g.lineWidth = edge;
      g.strokeText(text, x, y);
    }
    g.fillText(text, x, y);
  };

  readonly bar = (x: number, y: number, width: number, height: number, value: number, color: string): void => {
    const g = this.ctx.g;
    g.fillStyle = this.ctx.C.track;
    g.fillRect(x, y, width, height);
    g.fillStyle = color;
    g.fillRect(x, y, width * this.clamp(value), height);
  };

  readonly revs = (car: CarMessage | null): Revs => revsOf(car, this.ctx.carInfo);

  readonly redline = (car: CarMessage | null): number => this.revs(car).limit;

  /** 0 below the power band, 1 in it, 2 at "shift now". */
  readonly revZone = (car: CarMessage | null): 0 | 1 | 2 => {
    const rpm = this.num(car?.rpm);
    const bands = this.revs(car);
    if (rpm >= bands.shift - bands.limit * 0.03) return 2;
    if (rpm >= bands.peak) return 1;
    return 0;
  };

  get amber(): string {
    return AMBER;
  }

  readonly lapClock = (seconds: number): string => {
    if (!(seconds > 0)) return '–';
    const centiseconds = Math.round(seconds * 100);
    return `${Math.floor(centiseconds / 6000)}:${((centiseconds % 6000) / 100).toFixed(2).padStart(5, '0')}`;
  };

  /** Double silver ring with four notches, like the in-game map's frame. */
  readonly mapRing = (cx: number, cy: number, radius: number): void => {
    const g = this.ctx.g;
    g.strokeStyle = this.ctx.C.ring;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, radius, 0, 7);
    g.stroke();
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, radius - 4, 0, 7);
    g.stroke();
    g.lineWidth = 4;
    for (let index = 0; index < 4; index++) {
      const angle = (index * Math.PI) / 2 - Math.PI / 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(angle) * (radius - 7), cy + Math.sin(angle) * (radius - 7));
      g.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      g.stroke();
    }
  };

  /** Delta times: cached once per car message / settings change. */
  readonly best = (): DeltaSnapshot => {
    const version = this.ctx.deltaVersion || 0;
    if (this.bestValue && this.bestMessage === this.ctx.message && this.bestVersion === version) return this.bestValue;
    this.bestMessage = this.ctx.message;
    this.bestVersion = version;
    this.bestValue = this.readDelta();
    return this.bestValue;
  };

  /** What one tire is doing: spin, lock, slide, slip (good) or grip. */
  readonly tireState = (car: CarMessage, wheel: number): TireState => {
    const longitudinal = this.at(car.wheels?.slipLong, wheel);
    const lateral = Math.abs(this.at(car.wheels?.slipLat, wheel));
    const amount = this.clamp(Math.max(lateral / 15, Math.abs(longitudinal) / 6));
    if (longitudinal > 1.5) return { word: 'SPIN', color: TIRE.spin, amount };
    if (longitudinal < -1.5) return { word: 'LOCK', color: TIRE.lock, amount };
    if (lateral > 12) return { word: 'SLIDE', color: TIRE.slide, amount };
    if (lateral > 6) return { word: 'slip', color: TIRE.slip, amount };
    return { word: '', color: '', amount };
  };

  /** Speeds follow the game's Speedometer Units option. */
  readonly speedOf = (kmh: number): number => Math.round(this.num(kmh) * (this.mph() ? 2.236936 : 3.6));

  readonly kmhShown = (kmh: number): number => Math.round(this.mph() ? kmh / 1.609344 : kmh);

  readonly unitText = (): string => (this.mph() ? 'mph' : 'km/h');

  private mph(): boolean {
    return this.ctx.message?.units === 'mph';
  }

  get theme(): () => string {
    return () => this.ctx.theme();
  }

  readonly styleOf = (id: string): string => this.ctx.styleOf(id);

  get g(): CanvasRenderingContext2D {
    return this.ctx.g;
  }

  get C(): LiveColors {
    return this.ctx.C;
  }

  get state(): LiveSettings {
    return this.ctx.state;
  }

  get history(): HistoryPoint[] {
    return this.ctx.history;
  }

  get carInfo(): CarInfo | null {
    return this.ctx.carInfo;
  }

  get nosSeen(): number {
    return this.ctx.nosSeen;
  }

  get sectors(): SectorSplits {
    return this.ctx.sectors;
  }

  get arrangeUntil(): number {
    return this.ctx.arrangeUntil;
  }
}

export function createKit(ctx: KitContext, readDelta?: DeltaReader): DrawingKit {
  return new DrawingKit(ctx, readDelta);
}
