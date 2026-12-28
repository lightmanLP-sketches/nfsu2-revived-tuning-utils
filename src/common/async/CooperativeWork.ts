// Cooperative scheduling for heavy telemetry export work. The browser shares
// one main thread with the game, so long serializers yield to the event loop
// periodically to keep rendering, input and the game's own loop alive.
import { profiler } from '../diag/Profiler';

export interface CooperativeWorkOptions {
  /** Spend at most this many milliseconds before yielding (default 8). */
  budgetMs?: number;
  /** Stop the work early, rejecting with an AbortError-like error. */
  signal?: AbortSignal;
}

const DEFAULT_BUDGET_MS = 8;

function createYield(): () => Promise<void> {
  // In a visible browser, hand the next turn to requestAnimationFrame so the
  // page and the recorder/live overlays still draw smoothly during a big save.
  // Hidden tabs and non-browser hosts fall back to a timer task; scheduler.yield
  // and MessageChannel continuations can starve pending timers.
  return () => new Promise<void>((resolve) => {
    const raf = globalThis.requestAnimationFrame;
    const hidden = typeof document !== 'undefined' && document.hidden;
    if (typeof raf === 'function' && !hidden) raf(() => resolve());
    else setTimeout(resolve, 0);
  });
}

const yieldToEventLoop = createYield();

export class CooperativeAbortError extends Error {
  constructor() {
    super('telemetry export was cancelled');
    this.name = 'AbortError';
  }
}

export class CooperativeWork {
  private readonly budgetMs: number;
  private readonly signal?: AbortSignal;
  private lastYieldAt = performance.now();

  constructor(options: CooperativeWorkOptions = {}) {
    this.budgetMs = options.budgetMs !== undefined ? Math.max(0, options.budgetMs) : DEFAULT_BUDGET_MS;
    this.signal = options.signal;
  }

  get cancelled(): boolean {
    return Boolean(this.signal?.aborted);
  }

  throwIfCancelled(): void {
    if (this.cancelled) throw new CooperativeAbortError();
  }

  shouldYield(): boolean {
    return performance.now() - this.lastYieldAt >= this.budgetMs;
  }

  /** Yield when the current time slice is spent; cheap no-op otherwise. */
  async checkpoint(force = false): Promise<void> {
    this.throwIfCancelled();
    if (!force && !this.shouldYield()) return;
    const yieldStartedAt = performance.now();
    const sliceMs = yieldStartedAt - this.lastYieldAt;
    await yieldToEventLoop();
    const resumedAt = performance.now();
    this.lastYieldAt = resumedAt;
    if (__PROFILE__) {
      profiler.record('coop.slice', sliceMs);
      profiler.record('coop.yield.wait', resumedAt - yieldStartedAt);
      profiler.count('coop.yields');
    }
    this.throwIfCancelled();
  }

  /** Sync API used by libraries that call writer.flush() between work steps. */
  flush(): void | Promise<void> {
    if (!this.shouldYield()) return undefined;
    return this.checkpoint();
  }
}

/** Encode a large string to UTF-8 in slices so it cannot freeze the page. */
export async function encodeUtf8Async(text: string, work: CooperativeWork = new CooperativeWork()): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  if (text.length <= 65536) {
    work.throwIfCancelled();
    return encoder.encode(text);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let offset = 0; offset < text.length; offset += 65536) {
    work.throwIfCancelled();
    const chunk = encoder.encode(text.slice(offset, offset + 65536));
    chunks.push(chunk);
    total += chunk.length;
    await work.checkpoint();
  }
  const bytes = new Uint8Array(total);
  let writeAt = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, writeAt);
    writeAt += chunk.length;
    await work.checkpoint();
  }
  return bytes;
}
