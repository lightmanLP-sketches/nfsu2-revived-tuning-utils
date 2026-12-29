// The times of free roam: per car and stretch of street the best drive and the newest one.
// Kept apart from the race laps, one record per stretch, through the same shared storage.
import { drivingGate } from '@nfsu2/common/async/DrivingGate';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { profiler } from '@nfsu2/common/diag/Profiler';
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import { jsonInSlices } from '@nfsu2/common/async/jsonInSlices';
import { DeferredRecordWriter } from '../DeferredRecordWriter';

export const ROAM_RECORD_PREFIX = 'record:delta:roam:';

/** One place of a drive: x and y in metres, seconds since the stretch began. */
export type RoamPoint = [x: number, y: number, time: number];

export interface RoamDrive {
  time: number;
  /** metres driven */
  length: number;
  when: number;
  points: RoamPoint[];
}

export interface RoamStretch {
  car: string;
  model: string;
  /** the gate it begins at and the one it ends at, each with the way it is crossed */
  from: string;
  to: string;
  best: RoamDrive;
  newest: RoamDrive;
}

export interface RoamSummary {
  stretches: number;
  cars: number;
  bytes: number;
}

/** a newest drive this many times as long as the best one went another way */
const DETOUR = 1.3;
const LONGEST_NAME = 120;
const MOST_POINTS = 2000;
const GATE_KEY = /^(?:[a-z0-9]{1,20}:)?-?\d{1,6},-?\d{1,6}[+-]$/;
/** what a point takes in storage, about */
const BYTES_PER_POINT = 22;
const BYTES_PER_RECORD = 200;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isPoint = (value: unknown): value is RoamPoint => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

function isDrive(value: unknown): value is RoamDrive {
  return isRecord(value) && isPositive(value.time) && isPositive(value.length) && isPositive(value.when)
    && Array.isArray(value.points) && value.points.length > 1 && value.points.length <= MOST_POINTS && value.points.every(isPoint);
}

/** Whether something out of a file or the storage is a stretch. */
export function isStretch(value: unknown): value is RoamStretch {
  return isRecord(value) && typeof value.car === 'string' && value.car.length <= LONGEST_NAME
    && typeof value.model === 'string' && value.model.length <= LONGEST_NAME
    && typeof value.from === 'string' && GATE_KEY.test(value.from) && typeof value.to === 'string' && GATE_KEY.test(value.to)
    && isDrive(value.best) && isDrive(value.newest);
}

const keyOf = ({ car, from, to }: Pick<RoamStretch, 'car' | 'from' | 'to'>): string => [car, from, to].map(encodeURIComponent).join(':');
const startOf = (car: string, from: string): string => car + '\u0001' + from;

export class RoamStore {
  private readonly stretches = new Map<string, RoamStretch>();
  /** the same stretches by car and the gate they begin at */
  private readonly starts = new Map<string, RoamStretch[]>();
  private readonly writes = new DeferredRecordWriter();
  private readonly persistent = settingsStorage.hasBackend();
  private saving: boolean;
  private ready: Promise<void> = Promise.resolve();

  constructor(saving: boolean) {
    this.saving = saving;
    if (saving) this.ready = this.load();
  }

  whenIdle(): Promise<void> {
    return this.ready.then(() => this.writes.settled());
  }

  setSave(on: boolean): void {
    if (on === this.saving) return;
    this.saving = on;
    if (!on) this.writes.clear();
    if (on) this.ready = this.load().then(() => this.stretches.forEach((stretch) => this.write(stretch)));
  }

  /** Every stretch of a car that begins at a gate, the one driven last first. */
  from(car: string, gate: string): RoamStretch[] {
    return [...(this.starts.get(startOf(car, gate)) ?? [])].sort((a, b) => b.newest.when - a.newest.when);
  }

  find(car: string, from: string, to: string): RoamStretch | null {
    return this.stretches.get(keyOf({ car, from, to })) ?? null;
  }

  /** Keeps a drive. True when it is the best one of its stretch. */
  keep(car: string, model: string, from: string, to: string, drive: RoamDrive): boolean {
    const known = this.find(car, from, to);
    const isBest = !known || drive.time < known.best.time;
    if (known && !isBest && drive.length > known.best.length * DETOUR) return false;
    const stretch: RoamStretch = { car, model, from, to, best: known && !isBest ? known.best : drive, newest: drive };
    this.put(stretch);
    this.write(stretch);
    return isBest;
  }

  summary(): RoamSummary {
    const all = [...this.stretches.values()];
    return {
      stretches: all.length,
      cars: new Set(all.map(({ car }) => car)).size,
      bytes: all.reduce((sum, { best, newest }) => sum + BYTES_PER_RECORD + (best.points.length + newest.points.length) * BYTES_PER_POINT, 0),
    };
  }

  clear(): void {
    this.stretches.clear();
    this.starts.clear();
    this.writes.clear();
    if (this.persistent) void settingsStorage.clearRecords(ROAM_RECORD_PREFIX).catch(() => { /* cleared for this session */ });
  }

  backup(): RoamStretch[] {
    return [...this.stretches.values()];
  }

  /** Adds stretches out of a backup; of one that is here too the better best and the later newest stay. */
  restore(list: unknown): number {
    let added = 0;
    for (const candidate of Array.isArray(list) ? list : []) {
      if (!isStretch(candidate) || !this.merge(candidate)) continue;
      const merged = this.find(candidate.car, candidate.from, candidate.to);
      if (merged) this.write(merged);
      added++;
    }
    return added;
  }

  private put(stretch: RoamStretch): void {
    const key = keyOf(stretch);
    const known = this.stretches.get(key);
    this.stretches.set(key, stretch);
    const start = startOf(stretch.car, stretch.from);
    this.starts.set(start, [...(this.starts.get(start) ?? []).filter((other) => other !== known), stretch]);
  }

  private merge(stretch: RoamStretch): boolean {
    const known = this.find(stretch.car, stretch.from, stretch.to);
    if (!known) {
      this.put(stretch);
      return true;
    }
    const best = stretch.best.time < known.best.time ? stretch.best : known.best;
    const newest = stretch.newest.when > known.newest.when ? stretch.newest : known.newest;
    if (best === known.best && newest === known.newest) return false;
    this.put({ ...known, best, newest });
    return true;
  }

  private async load(): Promise<void> {
    if (!this.persistent) return;
    const stored = await settingsStorage.readRecords(ROAM_RECORD_PREFIX);
    const work = new CooperativeWork();
    for (const text of Object.values(stored)) {
      await work.checkpoint();
      try {
        const stretch: unknown = JSON.parse(text);
        if (isStretch(stretch)) this.merge(stretch);
      } catch {
        // a damaged record is left out; the others still count
      }
      await work.checkpoint();
    }
  }

  private write(stretch: RoamStretch): void {
    if (!this.persistent || !this.saving) return;
    const key = keyOf(stretch);
    const snapshot = { ...stretch };
    this.writes.schedule(key, async (cancelled) => {
      if (!this.saving) return;
      // leaving the page: there is no other slice
      if (drivingGate.isLeaving) return settingsStorage.writeRecord(ROAM_RECORD_PREFIX + key, JSON.stringify(snapshot));
      const serialize = (): Promise<string> => jsonInSlices(snapshot, new CooperativeWork());
      const text = await (__PROFILE__ ? profiler.timeAsync('delta.write.serialize.roam', serialize) : serialize());
      if (cancelled()) return;
      if (__PROFILE__) profiler.count('delta.write.bytes.roam', text.length);
      return settingsStorage.writeRecord(ROAM_RECORD_PREFIX + key, text).catch(() => { /* kept for this session */ });
    });
  }
}
