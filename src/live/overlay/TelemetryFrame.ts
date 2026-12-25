import { revsOf, type Revs } from '../engine';
import type { CarInfo, CarMessage, DeltaSnapshot, HistoryPoint, LiveSettings } from '../types';
import type { SectorSplits } from '../sector-splits';

export const HISTORY_MS = 8000;

/** What a tire is doing, by colour (slip is good: a tire working at its best). */
export const TIRE = { spin: '#ef4444', lock: '#3b82f6', slide: '#f97316', slip: '#22c55e' } as const;

export interface TireState {
  word: string;
  color: string;
  amount: number;
}

export interface TelemetryFrameInput {
  readonly car: CarMessage;
  readonly carInfo: CarInfo | null;
  readonly nosSeen: number;
  readonly history: readonly HistoryPoint[];
  readonly sectors: SectorSplits;
  readonly delta: DeltaSnapshot;
  readonly settings: LiveSettings;
  readonly now: number;
  readonly arrangeUntil: number;
}

/** Read-only telemetry values derived for one rendered frame. */
export class TelemetryFrame {
  readonly car: CarMessage;
  readonly carInfo: CarInfo | null;
  readonly nosSeen: number;
  readonly history: readonly HistoryPoint[];
  readonly sectors: SectorSplits;
  readonly delta: DeltaSnapshot;
  readonly settings: LiveSettings;
  readonly now: number;
  readonly arrangeUntil: number;
  private revsCache: { car: CarMessage; value: Revs } | null = null;

  constructor(input: TelemetryFrameInput) {
    this.car = input.car;
    this.carInfo = input.carInfo;
    this.nosSeen = input.nosSeen;
    this.history = input.history;
    this.sectors = input.sectors;
    this.delta = input.delta;
    this.settings = input.settings;
    this.now = input.now;
    this.arrangeUntil = input.arrangeUntil;
  }

  number(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  }

  clamp(value: number): number {
    return Math.max(0, Math.min(1, value));
  }

  at(values: number[] | undefined, index: number): number {
    return this.number(values?.[index]);
  }

  revs(car: CarMessage = this.car): Revs {
    if (this.revsCache && this.revsCache.car === car) return this.revsCache.value;
    const value = revsOf(car, this.carInfo);
    this.revsCache = { car, value };
    return value;
  }

  redline(car: CarMessage = this.car): number {
    return this.revs(car).limit;
  }

  /** Where the yellow and red rev zones start, in RPM: the panel's own settings,
   *  or the car's power band and shift point when left at 0 (automatic). */
  revZones(car: CarMessage = this.car): { yellow: number; red: number } {
    const bands = this.revs(car);
    const autoRed = bands.shift - bands.limit * 0.03;
    const red = this.settings.rpmRed > 0 ? this.settings.rpmRed : autoRed;
    const yellow = this.settings.rpmYellow > 0 ? Math.min(this.settings.rpmYellow, red) : Math.min(bands.peak, red);
    return { yellow, red };
  }

  /** 0 below the yellow zone, 1 in it, 2 at the red zone ("shift now"). */
  revZone(car: CarMessage = this.car): 0 | 1 | 2 {
    const rpm = this.number(car.rpm);
    const zones = this.revZones(car);
    if (rpm >= zones.red) return 2;
    if (rpm >= zones.yellow) return 1;
    return 0;
  }

  lapClock(seconds: number): string {
    if (!(seconds > 0)) return '–';
    const centiseconds = Math.round(seconds * 100);
    return `${Math.floor(centiseconds / 6000)}:${((centiseconds % 6000) / 100).toFixed(2).padStart(5, '0')}`;
  }

  speedOf(kmh: number): number {
    return Math.round(this.number(kmh) * (this.mph() ? 2.236936 : 3.6));
  }

  kmhShown(kmh: number): number {
    return Math.round(this.mph() ? kmh / 1.609344 : kmh);
  }

  unitText(): string {
    return this.mph() ? 'mph' : 'km/h';
  }

  private mph(): boolean {
    return this.car.units === 'mph';
  }

  nitrousMaximum(): number {
    return this.number(this.carInfo?.nitrousMax) || Math.max(1, this.nosSeen);
  }

  gearText(car: CarMessage = this.car): string {
    const gear = car.gear;
    if (gear !== undefined && gear < 0) return 'R';
    if (gear === 0) return 'N';
    return String(this.number(gear));
  }

  tireState(car: CarMessage, wheel: number): TireState {
    const longitudinal = this.at(car.wheels?.slipLong, wheel);
    const lateral = Math.abs(this.at(car.wheels?.slipLat, wheel));
    const amount = this.clamp(Math.max(lateral / 15, Math.abs(longitudinal) / 6));
    if (longitudinal > 1.5) return { word: 'SPIN', color: TIRE.spin, amount };
    if (longitudinal < -1.5) return { word: 'LOCK', color: TIRE.lock, amount };
    if (lateral > 12) return { word: 'SLIDE', color: TIRE.slide, amount };
    if (lateral > 6) return { word: 'slip', color: TIRE.slip, amount };
    return { word: '', color: '', amount };
  }
}
