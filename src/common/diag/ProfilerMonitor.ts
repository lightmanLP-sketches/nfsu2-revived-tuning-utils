// Browser side of profiling: global control API, frame/event-loop/long-task
// observers, a compact downloadable HUD and the profiling build's auto-enable.
import { profiler } from './Profiler';
import hudCss from './ProfilerHud.css';

declare const __PROFILE__: boolean | undefined;

export const PROFILE_BUILD = typeof __PROFILE__ !== 'undefined' && Boolean(__PROFILE__);

const HUD_ID = 'nfsu2-profile-hud';
const FRAME_GAP_LIMIT_MS = 5000;

export interface ProfileApi {
  readonly enabled: boolean;
  enable(): void;
  disable(): void;
  reset(): void;
  report(): string;
  dump(): ReturnType<typeof profiler.snapshot>;
  log(): void;
  download(): void;
}

let installed = false;
let observersRunning = false;
let hud: HTMLDivElement | null = null;
let hudText: HTMLElement | null = null;
let hudTimer = 0;
let rafRunning = false;

function downloadReport(): void {
  if (typeof document === 'undefined') return;
  const data = {
    kind: 'nfsu2-profile',
    saved: new Date().toISOString(),
    build: PROFILE_BUILD ? 'profile' : 'normal',
    report: profiler.report(),
    snapshot: profiler.snapshot(),
  };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `nfsu2-profile-${stamp}.json`;
  link.style.display = 'none';
  (document.body || document.documentElement).appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 2000);
}

function metricLine(name: string): string {
  const metric = profiler.snapshot().metrics[name];
  if (!metric) return `${name}: —`;
  return `${name} n=${metric.count} avg=${metric.avgMs.toFixed(1)} p95=${metric.p95Ms.toFixed(1)} max=${metric.maxMs.toFixed(1)} ms`;
}

function hudSummary(): string {
  const report = profiler.report();
  const lines = report.split('\n').slice(0, 2);
  const picked = [
    'main.frameGap', 'live.frame.gap', 'live.draw', 'live.feed', 'delta.feed',
    'recorder.feed', 'recorder.snapshot', 'recorder.rows', 'recorder.flatten',
    'feed.publish', 'feed.dispatch', 'feed.live.bus', 'save.total', 'save.prepare',
    'prepare.plan', 'prepare.feed', 'prepare.column', 'save.zip', 'save.jsonl',
    'save.csv', 'save.deliver', 'write.parquet', 'parquet.columns', 'parquet.encode',
    'write.meta.columns', 'write.meta.serialize', 'write.meta.encode', 'write.zip',
    'zip.deflate', 'zip.assemble', 'coop.slice', 'coop.yield.wait',
    'main.longtask', 'main.timerLag',
  ].map(metricLine);
  return lines[0] + '\n' + picked.join('\n');
}

function ensureHud(): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (!document.getElementById('nfsu2-profile-style')) {
    const style = document.createElement('style');
    style.id = 'nfsu2-profile-style';
    style.textContent = hudCss;
    (document.head || document.documentElement).appendChild(style);
  }
  if (!hud || !hud.isConnected) {
    hud = document.createElement('div');
    hud.id = HUD_ID;
    hud.className = 'bx-prof-hud';
    hud.setAttribute('tabindex', '-1');
    const title = document.createElement('div');
    title.className = 'bx-prof-title';
    title.textContent = 'PROFILE';
    hudText = document.createElement('pre');
    hudText.className = 'bx-prof-text';
    const row = document.createElement('div');
    row.className = 'bx-prof-row';
    const download = document.createElement('button');
    download.type = 'button';
    download.textContent = 'Download';
    download.tabIndex = -1;
    download.addEventListener('click', () => downloadReport());
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = 'Reset';
    reset.tabIndex = -1;
    reset.addEventListener('click', () => {
      profiler.reset();
      refreshHud();
    });
    row.append(download, reset);
    hud.append(title, hudText, row);
    hud.addEventListener('mousedown', (event) => event.preventDefault());
    (document.body || document.documentElement).appendChild(hud);
  }
  refreshHud();
  if (!hudTimer) {
    hudTimer = window.setInterval(() => {
      if (!profiler.enabled) return;
      refreshHud();
    }, 1000);
  }
}

function refreshHud(): void {
  if (hudText) hudText.textContent = hudSummary();
}

function startObservers(): void {
  if (observersRunning || typeof window === 'undefined' || typeof document === 'undefined') return;
  observersRunning = true;

  let previousFrame = performance.now();
  const frame = (now: number): void => {
    if (!profiler.enabled) {
      rafRunning = false;
      return;
    }
    const gap = now - previousFrame;
    previousFrame = now;
    if (gap > 0 && gap < FRAME_GAP_LIMIT_MS) {
      profiler.record('main.frameGap', gap);
      if (gap > 20) profiler.count('main.frameGap.over20');
      if (gap > 33) profiler.count('main.frameGap.over33');
      if (gap > 50) profiler.count('main.frameGap.over50');
    }
    window.requestAnimationFrame(frame);
  };
  if (!rafRunning) {
    rafRunning = true;
    window.requestAnimationFrame(frame);
  }

  let lastTimerAt = performance.now();
  window.setInterval(() => {
    if (!profiler.enabled) return;
    const now = performance.now();
    const lag = now - lastTimerAt - 50;
    lastTimerAt = now;
    if (lag > 0) profiler.record('main.timerLag', lag);
  }, 50);

  try {
    if (typeof PerformanceObserver === 'function') {
      const observer = new PerformanceObserver((list) => {
        if (!profiler.enabled) return;
        list.getEntries().forEach((entry) => profiler.record('main.longtask', entry.duration));
      });
      observer.observe({ entryTypes: ['longtask'] });
    }
  } catch (_) { /* longtask entries are optional */ }
}

function enableProfiling(): void {
  profiler.enable();
  startObservers();
  ensureHud();
}

function disableProfiling(): void {
  profiler.disable();
  if (hud) hud.remove();
  hud = null;
  hudText = null;
}

export function installProfiler(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;
  const api: ProfileApi = {
    get enabled() { return profiler.enabled; },
    enable: enableProfiling,
    disable: disableProfiling,
    reset: () => {
      profiler.reset();
      refreshHud();
    },
    report: () => profiler.report(),
    dump: () => profiler.snapshot(),
    log: () => console.log(profiler.report()),
    download: downloadReport,
  };
  (window as unknown as { SLPTuningUtils_NFSU2Profile: ProfileApi }).SLPTuningUtils_NFSU2Profile = api;

  if (PROFILE_BUILD) enableProfiling();
}
