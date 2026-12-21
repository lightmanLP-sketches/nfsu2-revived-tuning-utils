// Blackbox recorder hot-path benchmark: rebuild feed messages from a real take,
// replay them through handleCarMessage, then measure stop/buildCsv.
//   npm run perf -- recorder <feed.csv> [samples]
import { readFileSync } from 'node:fs';
import { createRecorder } from '../src/blackbox/recorder/Recorder';

const file = process.argv[2] || 'dataset/junction/blackbox-20261212_104342-278-mikk-corolla-deadfall-junction-uphill.csv';
const limit = Number(process.argv[3] || 0);
const lines = readFileSync(file, 'utf8').split(/\r?\n/);
const head = lines[0].split(',');
const rows = lines.slice(1).filter(Boolean);
const count = limit > 0 ? Math.min(limit, rows.length) : rows.length;
const t = (k: string, fn: () => any) => {
  const a = performance.now();
  const v = fn();
  console.log(k.padEnd(36), (performance.now() - a).toFixed(1).padStart(8), 'ms');
  return v;
};

function messageOf(line: string): any {
  const cells = line.split(',');
  const m: any = { nfsu2: 'car' };
  head.forEach((h, i) => {
    const v = cells[i];
    if (v === undefined || v === '') return;
    const value = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
    const parts = h.split('.');
    let o = m;
    parts.slice(0, -1).forEach((k, j) => { o[k] = o[k] || (/^\d+$/.test(parts[j + 1]) ? [] : {}); o = o[k]; });
    o[parts[parts.length - 1]] = value;
  });
  m.race = { kind: 'sprint', name: 'Bench', reverse: false, lap: 1, laps: 1, lapTime: 1.5, lastLap: 2.5, raceTime: 3.5, progress: 0.5, driftScore: 0 };
  m.state = { driving: true, race: true, finished: false, paused: false };
  return m;
}

console.log(file, 'rows', count);
const messages = t('rebuild feed messages', () => rows.slice(0, count).map(messageOf));
const rec = createRecorder({ mode: 'off' });
rec.start();
const times: number[] = [];
const totalStart = performance.now();
for (const m of messages) {
  const a = performance.now();
  rec.handleCarMessage(m);
  times.push(performance.now() - a);
}
const total = performance.now() - totalStart;
times.sort((a, b) => a - b);
const avg = total / times.length;
const p = (q: number) => times[Math.min(times.length - 1, Math.floor(times.length * q))];
console.log('record total'.padEnd(36), total.toFixed(1).padStart(8), 'ms', 'frames', times.length);
console.log('per frame avg / p50 / p95 / p99 / max',
  avg.toFixed(3), p(0.5).toFixed(3), p(0.95).toFixed(3), p(0.99).toFixed(3), times[times.length - 1].toFixed(3));
const heapBefore = process.memoryUsage().heapUsed;
const csv = t('stop + buildCsv', () => { rec.stop(); return rec.state.csv; });
const heapAfter = process.memoryUsage().heapUsed;
console.log('csv MB', (csv.length / 1e6).toFixed(2), 'heap +MB', ((heapAfter - heapBefore) / 1e6).toFixed(1),
  'total heap MB', (heapAfter / 1e6).toFixed(0));
