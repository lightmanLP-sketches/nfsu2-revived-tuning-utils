// Shared deferred write queue for delta persistence. Finishing a lap or a free
// roam stretch only schedules work; serialization and storage happen later in
// idle time, one record per idle slice, coalescing repeated writes of one key.
const FLUSH_BUDGET_MS = 8;

export class DeferredRecordWriter {
  private readonly pending = new Map<string, () => Promise<void> | void>();
  private scheduled = false;

  constructor(private readonly timeoutMs = 2000) {}

  schedule(key: string, run: () => Promise<void> | void): void {
    this.pending.set(key, run);
    this.scheduleFlush();
  }

  /** Drops writes that have not started yet (saving off, clear, reset). */
  clear(): void {
    this.pending.clear();
  }

  private scheduleFlush(): void {
    if (this.scheduled || !this.pending.size) return;
    this.scheduled = true;
    const flush = (): void => { void this.drain(); };
    try {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(flush, { timeout: this.timeoutMs });
        return;
      }
    } catch (_) { /* Fall through to timeout. */ }
    setTimeout(flush, 0);
  }

  private async drain(): Promise<void> {
    const startedAt = performance.now();
    while (this.pending.size) {
      const next = this.pending.entries().next();
      if (next.done) break;
      const [key, run] = next.value;
      this.pending.delete(key);
      try {
        await run();
      } catch (_) { /* Callers keep their session copy; the next change retries. */ }
      if (performance.now() - startedAt >= FLUSH_BUDGET_MS) break;
    }
    this.scheduled = false;
    if (this.pending.size) this.scheduleFlush();
  }
}
