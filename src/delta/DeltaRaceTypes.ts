import type { CarMessage } from './DeltaMessage';

export interface PedalTotals {
  throttle: number;
  brake: number;
  handbrake: number;
  nitrous: number;
}

export interface DeltaRun {
  car: string;
  model: string;
  race: string | null;
  raceKind: string;
  routeKey: string;
  /** the game called this lap not clean */
  invalid?: boolean;
  raceLap?: number;
  t0: number;
  x0: number;
  y0: number;
  dir: number[] | null;
  uid: string;
  len: number;
  pts: DeltaPoint[];
  ref: LapRecord | null;
  index: number;
  index0: number;
  rolling: boolean;
  time?: number;
  tag?: string;
  looked?: number;
  lookedAt?: number;
}

export interface PreviousSample {
  x: number;
  y: number;
  t: number;
  speed: number;
  lap?: number;
  laps: number | null;
  finished: boolean;
  message: CarMessage;
}

export interface FinishDetail {
  phase: 'start' | 'end' | 'abandon';
  race?: string | null;
  routeKey?: string;
  time?: number;
  best?: boolean;
  model?: string;
  short?: boolean;
  invalid?: boolean;
  gain?: number | null;
  run?: string;
  bestTime?: number | null;
  standing?: boolean;
}
