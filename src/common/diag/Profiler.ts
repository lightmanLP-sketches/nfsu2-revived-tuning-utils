// Lightweight in-page profiling core: named timing metrics, counters and recent
// events. Disabled it is a couple of boolean checks; the profiling userscript
// build and the browser monitor turn it on, and the report is a plain table.

export interface MetricSnapshot {
  count: number;
  totalMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  minMs: number;
  maxMs: number;
}

export interface ProfileEvent {
  at: number;
  name: string;
  detail: Record<string, unknown>;
}

export interface ProfileSnapshot {
  enabled: boolean;
  elapsedMs: number;
  metrics: Record<string, MetricSnapshot>;
  counters: Record<string, number>;
  events: ProfileEvent[];
}

const MAX_SAMPLES = 1024;
const MAX_EVENTS = 80;

class Metric {
  count = 0;
  totalMs = 0;
  minMs = Infinity;
  maxMs = 0;
  private samples: number[] = [];
  private cursor = 0;

  record(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    this.count++;
    this.totalMs += ms;
    if (ms < this.minMs) this.minMs = ms;
    if (ms > this.maxMs) this.maxMs = ms;
    if (this.samples.length < MAX_SAMPLES) this.samples.push(ms);
    else {
      this.samples[this.cursor] = ms;
      this.cursor = (this.cursor + 1) % MAX_SAMPLES;
    }
  }

  snapshot(): MetricSnapshot {
    const sorted = this.samples.slice().sort((a, b) => a - b);
    const percentile = (fraction: number): number => {
      if (!sorted.length) return 0;
      return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
    };
    return {
      count: this.count,
      totalMs: this.totalMs,
      avgMs: this.count ? this.totalMs / this.count : 0,
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      minMs: this.count ? this.minMs : 0,
      maxMs: this.maxMs,
    };
  }
}

export class Profiler {
  private active = false;
  private startedAt = 0;
  private readonly metrics = new Map<string, Metric>();
  private readonly counters = new Map<string, number>();
  private readonly events: ProfileEvent[] = [];

  get enabled(): boolean {
    return this.active;
  }

  enable(): void {
    if (this.active) return;
    this.active = true;
    this.startedAt = performance.now();
  }

  disable(): void {
    this.active = false;
  }

  reset(): void {
    this.metrics.clear();
    this.counters.clear();
    this.events.length = 0;
    this.startedAt = performance.now();
  }

  record(name: string, ms: number): void {
    if (!this.active || !Number.isFinite(ms) || ms < 0) return;
    let metric = this.metrics.get(name);
    if (!metric) {
      metric = new Metric();
      this.metrics.set(name, metric);
    }
    metric.record(ms);
  }

  count(name: string, by = 1): void {
    if (!this.active) return;
    this.counters.set(name, (this.counters.get(name) ?? 0) + by);
  }

  event(name: string, detail: Record<string, unknown>): void {
    if (!this.active) return;
    this.events.push({ at: Date.now(), name, detail });
    if (this.events.length > MAX_EVENTS) this.events.shift();
  }

  time<T>(name: string, work: () => T): T {
    if (!this.active) return work();
    const startedAt = performance.now();
    try {
      return work();
    } finally {
      this.record(name, performance.now() - startedAt);
    }
  }

  async timeAsync<T>(name: string, work: () => Promise<T> | T): Promise<T> {
    if (!this.active) return await work();
    const startedAt = performance.now();
    try {
      return await work();
    } finally {
      this.record(name, performance.now() - startedAt);
    }
  }

  elapsedMs(): number {
    return this.active && this.startedAt ? performance.now() - this.startedAt : 0;
  }

  /** One metric snapshot, for the HUD that should not sort every metric each second. */
  metric(name: string): MetricSnapshot | undefined {
    return this.metrics.get(name)?.snapshot();
  }

  snapshot(): ProfileSnapshot {
    const metrics: Record<string, MetricSnapshot> = {};
    this.metrics.forEach((metric, name) => { metrics[name] = metric.snapshot(); });
    const counters: Record<string, number> = {};
    this.counters.forEach((value, name) => { counters[name] = value; });
    return {
      enabled: this.active,
      elapsedMs: this.elapsedMs(),
      metrics,
      counters,
      events: this.events.slice(),
    };
  }

  /** Plain-text table of every metric, counter and the newest recorded events. */
  report(): string {
    const snapshot = this.snapshot();
    const pad = (value: string | number, width: number, right = false): string => {
      const text = String(value);
      return right ? text.padStart(width) : text.padEnd(width);
    };
    const lines: string[] = [];
    lines.push(`PROFILE ${snapshot.enabled ? 'ON' : 'OFF'} · ${(snapshot.elapsedMs / 1000).toFixed(1)} s`);
    lines.push(`${pad('metric', 28)}${pad('count', 8, true)}${pad('total', 10, true)}${pad('avg', 9, true)}${pad('p95', 9, true)}${pad('max', 9, true)}`);
    Object.keys(snapshot.metrics).sort().forEach((name) => {
      const metric = snapshot.metrics[name];
      lines.push(
        pad(name, 28)
        + pad(metric.count, 8, true)
        + pad(metric.totalMs.toFixed(1), 10, true)
        + pad(metric.avgMs.toFixed(2), 9, true)
        + pad(metric.p95Ms.toFixed(2), 9, true)
        + pad(metric.maxMs.toFixed(2), 9, true),
      );
    });
    const counterNames = Object.keys(snapshot.counters).sort();
    if (counterNames.length) {
      lines.push('');
      lines.push('counters: ' + counterNames.map((name) => `${name}=${snapshot.counters[name]}`).join(' · '));
    }
    if (snapshot.events.length) {
      lines.push('');
      lines.push('recent events:');
      snapshot.events.slice(-12).forEach((event) => {
        lines.push(`  ${new Date(event.at).toLocaleTimeString()} ${event.name} ${JSON.stringify(event.detail)}`);
      });
    }
    return lines.join('\n');
  }
}

export const profiler = /* @__PURE__ */ new Profiler();
