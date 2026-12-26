import type { FeedMessage } from '@nfsu2/common/bridge/FeedBridge';
import type { Place } from './PlaceFormatter';
import type { SoaTableBuilder } from '@nfsu2/common/telemetry/soa/TelemetryTable';

export interface RecorderCarMessage {
  car?: unknown;
  carKey?: unknown;
  carModel?: string;
  district?: string;
  units?: string;
  gear?: number;
  rpm?: number;
  time?: unknown;
  speed?: number;
  throttle?: unknown;
  track?: unknown;
  state?: Record<string, unknown>;
  race?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface RecorderInfoMessage {
  carKey?: unknown;
  [key: string]: unknown;
}

export interface RecorderState {
  feedReady: boolean;
  latestMessage: RecorderCarMessage | null;
  columns: string[] | null;
  rows: SoaTableBuilder;
  recording: boolean;
  startedAt: number;
  lastRowCount: number;
  lastDurationMs: number;
  csv: string;
  fileName: string;
  armed: boolean;
  carInfo: Map<unknown, RecorderInfoMessage>;
  lastCarInfo: RecorderInfoMessage | null;
  carKey: unknown;
  /** The newest track outline the game sent. */
  route: FeedMessage | null;
  /** The newest outline of a track this take was on: it stays when the take ends elsewhere. */
  routeDriven: FeedMessage | null;
  /** your name in the game's standings, once they said it */
  driver: string;
  recordedAt: string;
  place: Place;
  infoSnapshots: Array<Record<string, string> | null>;
  idle: number;
  lastTime: number | null;
  usedThrottle: boolean;
}

export interface AutoStart {
  /** 'once': the next drive only, then off; 'always': every time the car moves off. */
  mode?: 'off' | 'once' | 'always';
  /** Older form of 'once'. */
  checked?: boolean;
}

export interface RecorderHooks {
  /** Stop by itself after this long off the throttle (seconds), or 0 for never. */
  idleStopSeconds?: () => number;
  /** True while something else decides when the take ends. */
  holdIdleStop?: () => boolean;
  /** Called after the idle stop ended a take. */
  onIdleStop?: () => void;
  /** Extra one-off facts for the first row, written as info_<name> columns. */
  extraInfo?: () => Record<string, string>;
  /** Auto-start mode changed by itself (for example 'once' fired). */
  onAutoChange?: (mode: 'off' | 'once' | 'always') => void;
}
