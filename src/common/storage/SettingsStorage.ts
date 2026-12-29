// One storage for the settings and records of every tool. The host decides where
// the values physically live (extension storage, userscript manager storage, or
// the recorder's store behind the page bridge), but the names, values and rules
// are the same everywhere.
//
// The game page allows nothing in its localStorage (nfsu2.xyz/feeds.html, "zero-mark
// extension contract"). The host's storage answers later, but the modules read their
// settings while they start: so settings are loaded once before the start, read from
// memory after that, and written through. The interface for settings stays that of
// localStorage; records are read and written by name without preloading the library.
// What the tools store by themselves (records, stamps) waits until the car stands, see
// DrivingGate; until then it is read back from here.
import { type DrivingGate, drivingGate } from '../async/DrivingGate';
import type { Changes, SettingsBackend, Values } from './backends';
import { profiler } from '../diag/Profiler';

export type SettingsListener = (key: string, value: string | null) => void;
export type PageStorage = Pick<Storage, 'getItem' | 'removeItem'>;

interface ParkedWrite {
  value: string | null;
  /** told once the host has it */
  done: Array<() => void>;
}

export class SettingsStorage {
  private readonly values = new Map<string, string>();
  private readonly listeners: SettingsListener[] = [];
  private readonly pendingWrites = new Map<string, number>();
  private backend: SettingsBackend | null = null;
  private written: Promise<unknown> = Promise.resolve();
  /** what waits for the car to stand; the last value of a name counts */
  private readonly parked = new Map<string, ParkedWrite>();

  constructor(private readonly gate: DrivingGate = drivingGate) {
    gate.onLeave(() => this.writeParkedAtOnce());
  }

  /** Loads the settings under these names; the tool starts when this resolves. */
  async open(
    keys: readonly string[],
    backend: SettingsBackend | null = null,
    page: PageStorage | null = pageStorage(),
  ): Promise<void> {
    this.backend = backend;
    this.values.clear();
    try {
      for (const [key, value] of Object.entries((await backend?.load(keys)) ?? {})) this.values.set(key, value);
    } catch {
      // the host's storage does not answer: this session starts with the defaults
    }
    // Without a storage to move them to, settings on the page stay where they are.
    if (backend && page) this.takeFromPage(keys, page);
    backend?.watch(keys, (changes) => this.takeChanges(changes));
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.values.get(key) === value) return;
    this.values.set(key, value);
    this.unpark(key);
    void this.enqueueWrite(key, value);
  }

  /** For a setting the tools change by themselves, not the driver: stored once the car stands. */
  setItemAtRest(key: string, value: string): void {
    if (this.values.get(key) === value) return;
    this.values.set(key, value);
    void this.writeAtRest(key, value);
  }

  removeItem(key: string): void {
    this.unpark(key);
    if (this.values.delete(key)) void this.enqueueWrite(key, null);
  }

  keys(): string[] {
    return [...this.values.keys()];
  }

  /** Tells of settings another tab or window of the game changed. */
  onChange(listener: SettingsListener): void {
    this.listeners.push(listener);
  }

  /** Whether this host gave the shared store a persistent backend. */
  hasBackend(): boolean {
    return this.backend !== null;
  }

  /** Resolves when everything set so far is stored: wait for it before a reload. */
  async settled(): Promise<void> {
    this.releaseParked();
    await this.written;
  }

  /** Every record under a prefix, still as the text stored by its owner. */
  async readRecords(prefix: string): Promise<Values> {
    if (!this.backend) return {};
    await this.written;
    let records: Values = {};
    try {
      records = await this.backend.loadAll(prefix);
    } catch {
      // what waits here can still be read
    }
    for (const [key, { value }] of this.parked) {
      if (!key.startsWith(prefix)) continue;
      if (value === null) delete records[key];
      else records[key] = value;
    }
    return records;
  }

  async readRecord(key: string): Promise<string | null> {
    if (!this.backend) return null;
    const waiting = this.parked.get(key);
    if (waiting) return waiting.value;
    await this.written;
    try {
      return (await this.backend.load([key]))[key] ?? null;
    } catch {
      return null;
    }
  }

  /** Stored once the car stands; resolves when the host has it. */
  writeRecord(key: string, value: string): Promise<void> {
    return this.writeAtRest(key, value);
  }

  removeRecord(key: string): Promise<void> {
    return this.writeAtRest(key, null);
  }

  clearRecords(prefix: string): Promise<void> {
    const { backend } = this;
    if (!backend) return Promise.resolve();
    for (const key of [...this.parked.keys()]) if (key.startsWith(prefix)) this.unpark(key);
    return this.enqueueTask(async () => {
      const stored = await backend.loadAll(prefix);
      for (const key of Object.keys(stored)) {
        this.markPending(key, 1);
        try {
          await backend.write(key, null);
        } finally {
          this.markPending(key, -1);
        }
      }
    });
  }

  private writeAtRest(key: string, value: string | null): Promise<void> {
    if (!this.backend) return Promise.resolve();
    if (!this.gate.isDriving) {
      this.unpark(key);
      return this.gate.isLeaving ? this.writeAtOnce(key, value) : this.enqueueWrite(key, value);
    }
    return new Promise((resolve) => {
      const earlier = this.parked.get(key);
      this.parked.set(key, { value, done: [...(earlier?.done ?? []), resolve] });
      if (earlier) return;
      this.markPending(key, 1);
      if (this.parked.size === 1) this.gate.whenAtRest(() => this.releaseParked());
    });
  }

  /** Forgets a waiting write: a newer value of the name goes another way. */
  private unpark(key: string): ParkedWrite | null {
    const parked = this.parked.get(key);
    if (!parked) return null;
    this.parked.delete(key);
    this.markPending(key, -1);
    parked.done.forEach((done) => done());
    return parked;
  }

  private releaseParked(): void {
    for (const [key, { value, done }] of [...this.parked]) {
      this.parked.delete(key);
      void this.enqueueWrite(key, value).then(() => done.forEach((tell) => tell()));
      this.markPending(key, -1);
    }
  }

  private writeParkedAtOnce(): void {
    for (const key of [...this.parked.keys()]) {
      const parked = this.unpark(key);
      if (parked) void this.writeAtOnce(key, parked.value);
    }
  }

  /** The page goes away: no write can wait for the one before it. */
  private async writeAtOnce(key: string, value: string | null): Promise<void> {
    try {
      await this.backend?.write(key, value);
    } catch {
      // nobody is left to tell
    }
  }

  private markPending(key: string, delta: 1 | -1): void {
    const left = (this.pendingWrites.get(key) ?? 0) + delta;
    if (left <= 0) this.pendingWrites.delete(key);
    else this.pendingWrites.set(key, left);
  }

  private enqueueTask(task: () => Promise<void>): Promise<void> {
    let finish!: () => void;
    const done = new Promise<void>((resolve) => { finish = resolve; });
    this.written = this.written.then(async () => {
      try {
        await task();
      } catch {
        // A failed write stays a session-only value, like the failed load before it.
      } finally {
        finish();
      }
    });
    return done;
  }

  private enqueueWrite(key: string, value: string | null): Promise<void> {
    const { backend } = this;
    if (!backend) return Promise.resolve();
    this.markPending(key, 1);
    const queuedAt = __PROFILE__ ? performance.now() : 0;
    let finish!: () => void;
    const done = new Promise<void>((resolve) => { finish = resolve; });
    this.written = this.written.then(async () => {
      if (__PROFILE__) {
        profiler.record('storage.write.queueWait', performance.now() - queuedAt);
        profiler.count('storage.write.queued');
      }
      try {
        if (__PROFILE__) {
          const name = key.startsWith('record:delta:') ? 'storage.write.delta' : 'storage.write.setting';
          const bytes = value === null ? 0 : value.length;
          await profiler.timeAsync(name, () => backend.write(key, value));
          if (bytes) profiler.count('storage.write.bytes', bytes);
          if (bytes >= 100000) profiler.event('storage.write.big', { key: key.slice(0, 80), bytes });
        } else {
          await backend.write(key, value);
        }
      } catch {
        // A failed write stays a session-only value, like the failed load before it.
      } finally {
        this.markPending(key, -1);
        finish();
      }
    });
    return done;
  }

  /** Settings an older release kept in the page's localStorage: moved over, once. */
  private takeFromPage(keys: readonly string[], page: PageStorage): void {
    for (const key of keys) {
      try {
        const value = page.getItem(key);
        if (value === null) continue;
        // Host storage is written by the current release, the page by 4.3–5.1:
        // when both exist the host value is newer, so the stale page copy only goes.
        if (!this.values.has(key)) this.setItem(key, value);
        page.removeItem(key);
      } catch {
        return; // the page's storage is blocked: nothing is in it either
      }
    }
  }

  private takeChanges(changes: Changes): void {
    for (const [key, value] of Object.entries(changes)) {
      if (this.pendingWrites.has(key)) continue; // our own queued write coming back
      if (this.getItem(key) === value) continue; // our own completed write coming back
      if (value === null) this.values.delete(key);
      else this.values.set(key, value);
      for (const listener of this.listeners) listener(key, value);
    }
  }
}

function pageStorage(): PageStorage | null {
  if (__TARGET__ === 'widget') return null;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The shared storage of the host this bundle runs in. */
export const settingsStorage = new SettingsStorage();
