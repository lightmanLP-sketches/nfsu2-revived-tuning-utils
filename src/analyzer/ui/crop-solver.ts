// The arithmetic of Start & finish: how long a lap or run takes between two points of the
// road, and where a point has to be for the time to be exactly this.
import type { Run, Segment } from '../model';

/** The shortest stretch that can be timed. */
export const SHORTEST_M = 20;
/** Closer to the end than this counts as the end. */
const END_M = 0.5;
const SEARCH_STEPS = 40;
const REACH_S = 0.02;

export interface CropPoints {
  from: number;
  /** 0: to the end */
  to: number;
}
export type CropEnd = 'from' | 'to';

/** What the game itself says about a recording: its time, and where it called the finish. */
export interface GameTime {
  time: number | null;
  finishAt: number | null;
}

export const lengthOf = (item: Segment): number => item.d[item.n - 1];

/** The two samples around a distance, and how far between them it is. */
function around(item: Segment, metres: number): [low: number, high: number, share: number] {
  let low = 0;
  let high = item.n - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (item.d[middle] < metres) low = middle + 1;
    else high = middle;
  }
  const before = Math.max(0, low - 1);
  return [before, low, Math.max(0, Math.min(1, (metres - item.d[before]) / (item.d[low] - item.d[before] || 1)))];
}

const between = (values: ArrayLike<number>, [before, after, share]: [number, number, number]): number =>
  values[before] + (values[after] - values[before]) * share;

/** Its clock starts at the line and ends with the lap's own time, both between two samples. */
const whenAt = (item: Segment, metres: number): number =>
  metres <= 0 ? 0 : metres >= lengthOf(item) ? item.time : between(item.t, around(item, metres));

export const speedAt = (item: Segment, metres: number): number => between(item.kmh, around(item, metres)) || 0;

/** The points as they fall on this lap: inside it, and at least SHORTEST_M apart. */
export function pointsOn(item: Segment, { from, to }: CropPoints): { from: number; to: number; isToEnd: boolean } {
  const length = lengthOf(item);
  const start = Math.max(0, Math.min(length - SHORTEST_M, from));
  const end = to > 0 ? Math.max(start + SHORTEST_M, Math.min(length, to)) : length;
  return { from: start, to: end, isToEnd: end >= length - END_M };
}

/** Seconds between the points; null when this lap does not get as far as the finish. */
export function timeBetween(item: Segment, points: CropPoints): number | null {
  if (points.to > lengthOf(item) + END_M) return null;
  const { from, to } = pointsOn(item, points);
  return whenAt(item, to) - whenAt(item, from);
}

/** Moves one end, clamped so the stretch stays long enough; a finish at the end reads 0. */
export function moved(item: Segment, points: CropPoints, end: CropEnd, metres: number): CropPoints {
  const now = pointsOn(item, points);
  const length = lengthOf(item);
  const rounded = Math.round(metres * 100) / 100;
  if (end === 'from') return { ...points, from: Math.max(0, Math.min(now.to - SHORTEST_M, rounded)) };
  const finish = Math.max(now.from + SHORTEST_M, Math.min(length, rounded));
  return { ...points, to: finish >= length - END_M ? 0 : finish };
}

/** Where one end has to be for the time to be `seconds`; null when it cannot be reached. */
export function solve(item: Segment, points: CropPoints, end: CropEnd, seconds: number): number | null {
  const now = pointsOn(item, points);
  let [low, high] = end === 'to' ? [now.from + SHORTEST_M, lengthOf(item)] : [0, now.to - SHORTEST_M];
  const time = (metres: number): number =>
    end === 'to' ? whenAt(item, metres) - whenAt(item, now.from) : whenAt(item, now.to) - whenAt(item, metres);
  const reach = [time(low), time(high)];
  if (seconds < Math.min(...reach) - REACH_S || seconds > Math.max(...reach) + REACH_S) return null;
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const middle = (low + high) / 2;
    if (time(middle) < seconds === (end === 'to')) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

const positive = (value: unknown): value is number => typeof value === 'number' && value > 0;

/** The game's own time of a lap, or of a run with where the game called it finished. */
export function gameTimeOf(item: Segment, isCircuit: boolean): GameTime {
  if (isCircuit) return { time: item.official ? item.time : null, finishAt: null };
  const { c, d }: Run = item.run;
  const finished = c.state_finished;
  const at = finished?.findIndex((value, i) => i > item.i0 + 60 && Number(value) === 1 && Number(finished[i - 1]) === 0) ?? -1;
  if (at < 1) return { time: null, finishAt: null };
  const time = [c.race_last_lap?.[at], c.race_time_s?.[at], c.race_lap_time?.[at]].find(positive) ?? null;
  return { time, finishAt: d[at] - d[item.i0] };
}

/** "1:23.456" */
export function preciseTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return '–';
  const rounded = Math.round(seconds * 1000) / 1000;
  const minutes = Math.floor(rounded / 60 + 1e-9);
  return minutes + ':' + (rounded - minutes * 60).toFixed(3).padStart(6, '0');
}

/** Reads "1:23.45" or "83,45". */
export function readTime(text: string): number | null {
  const match = text.trim().replace(',', '.').match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
  return match ? (Number(match[1]) || 0) * 60 + Number(match[2]) : null;
}
