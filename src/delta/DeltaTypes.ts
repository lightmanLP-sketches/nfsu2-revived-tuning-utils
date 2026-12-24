// Shared delta-domain data shapes: storage selection, targets and list rows.
export interface DeltaTarget {
  mode: 'best' | 'newest' | 'pick' | 'ideal';
  pick: string;
}

export interface DeltaListItem {
  id: string;
  name: string;
  route: string;
  race: string | null;
  lap: boolean;
  named: boolean;
  title: string;
  run: string;
  ss: boolean;
  /** not a clean lap, as the game reported it */
  inv: boolean;
  car: string;
  model: string;
  time: number | null;
  when: number | null;
  bytes: number;
}

export interface DeltaRouteQuery {
  car: string;
  model?: string;
  race?: string | null;
  rk?: string;
  rkey?: string;
  routeKey?: string;
  x0: number;
  y0: number;
  dir?: number[] | null;
  len?: number;
}

export interface DeltaLapSource extends DeltaRouteQuery {
  len: number;
  pts: DeltaPoint[];
  uid?: string;
  rolling?: boolean;
  invalid?: boolean;
  time?: number;
  kind?: 'lap';
}

/** Minimal typed shape of chrome.storage.local used by the delta repository. */
export interface DeltaStorageArea {
  get(keys: string | string[] | null, callback: (items: Record<string, unknown>) => void): void;
  set(items: Record<string, unknown>, callback?: () => void): void;
  remove(keys: string | string[]): void;
  getBytesInUse?(keys: string[] | null, callback: (bytes: number) => void): void;
}
