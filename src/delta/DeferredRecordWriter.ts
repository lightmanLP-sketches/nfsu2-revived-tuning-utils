// Shared low-priority write queue for delta persistence. Finishing a lap or a free
// roam stretch only schedules work; serialization and storage happen later in a
// background task, one record at a time, coalescing repeated writes of one key.
// There is deliberately no forced idle timeout: the game and its input always go
// first, and record serialization yields cooperatively between small slices.
// When the host gets a record is up to the storage: it keeps it until the car stands.
import { drivingGate } from '@nfsu2/common/async/DrivingGate';
import { profiler } from '@nfsu2/common/diag/Profiler';

const FLUSH_BUDGET_MS = 8;

type RecordWrite = (cancelled: () => boolean) => Promise<void> | void;

interface BackgroundScheduler {
  postTask?: (callback: () => void, options?: { priority?: string }) => unknown;
}

export class DeferredRecordWriter {
  private readonly pending = new Map<string, RecordWrite>();
  private scheduled = false;
  private running: Promise<void> | null = null;
  private generation = 0;
  private readonly waiters: Array<() => void> = [];
  /** performance.now() of the first still-pending schedule, for wait profiling */
  private waitingSince = 0;
  /** the write under way: its record may be half serialized when the page is left */
  private current: RecordWrite | null = null;

  constructor() {
    drivingGate.onLeave(() => this.runAllAtOnce());
  }

  schedule(key: string, run: RecordWrite): void {
    if (__PROFILE__ && !this.pending.size) this.waitingSince = performance.now();
    const generation = this.generation;
    const cancelled = (): boolean => generation !== this.generation;
    this.pending.set(key, () => {
      if (cancelled()) return;
      return run(cancelled);
    });
    if (__PROFILE__) profiler.count('delta.write.scheduled');
    this.scheduleFlush();
  }

  /** Drops writes that have not started yet and invalidates the ones already running. */
  clear(): void {
    this.generation++;
    this.pending.clear();
  }

  /** Waits until every queued write has run or has been cancelled. */
  async settled(): Promise<void> {
    if (!this.pending.size && !this.scheduled && !this.running) return;
    if (this.pending.size && !this.scheduled && !this.running) {
      this.scheduled = true;
      await this.drain();
      return;
    }
    await new Promise<void>((resolve) => this.waiters.push(resolve));
    if (this.pending.size || this.scheduled || this.running) await this.settled();
  }

  private scheduleFlush(): void {
    if (this.scheduled || !this.pending.size) return;
    this.scheduled = true;
    const flush = (): void => {
      this.scheduled = false;
      if (this.running) return;
      this.running = this.drain().finally(() => {
        this.running = null;
        if (this.pending.size) this.scheduleFlush();
        this.waiters.splice(0).forEach((resolve) => resolve());
      });
    };
    const scheduler = (globalThis as { scheduler?: BackgroundScheduler }).scheduler;
    if (scheduler && typeof scheduler.postTask === 'function') {
      try {
        scheduler.postTask(flush, { priority: 'background' });
        return;
      } catch (_) { /* Fall through to a timer task. */ }
    }
    setTimeout(flush, 0);
  }

  private async drain(): Promise<void> {
    const startedAt = performance.now();
    if (__PROFILE__) {
      if (this.waitingSince) profiler.record('delta.write.idleWait', startedAt - this.waitingSince);
      profiler.count('delta.write.batchItems', this.pending.size);
    }
    while (this.pending.size) {
      const next = this.pending.entries().next();
      if (next.done) break;
      const [key, run] = next.value;
      this.pending.delete(key);
      const taskAt = performance.now();
      this.current = run;
      try {
        await run(() => false);
      } catch (_) { /* Callers keep their session copy; the next change retries. */ }
      this.current = null;
      if (__PROFILE__) {
        const taskMs = performance.now() - taskAt;
        profiler.record('delta.write.task', taskMs);
        if (taskMs >= FLUSH_BUDGET_MS) {
          profiler.count('delta.write.task.overBudget');
          profiler.event('delta.write.overBudget', { key, ms: Math.round(taskMs) });
        }
      }
      if (performance.now() - startedAt >= FLUSH_BUDGET_MS) break;
    }
    if (__PROFILE__) {
      const flushMs = performance.now() - startedAt;
      profiler.record('delta.write.flush', flushMs);
      if (flushMs >= FLUSH_BUDGET_MS) profiler.count('delta.write.flush.overBudget');
      if (!this.pending.size) this.waitingSince = 0;
    }
  }

  /** The page goes away: the writes serialize in one go then, as nothing after this runs any more. */
  private runAllAtOnce(): void {
    const writes = [...(this.current ? [this.current] : []), ...this.pending.values()];
    this.pending.clear();
    for (const write of writes) {
      try {
        void Promise.resolve(write(() => false)).catch(() => { /* nobody is left to tell */ });
      } catch (_) { /* as above */ }
    }
  }
}
