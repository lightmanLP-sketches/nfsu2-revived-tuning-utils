// Analyzer pipeline profiling harness: parses real takes, then times each
// stage of the analysis pipeline in Node (the same V8 the analyzer runs on).
//
// Run from the repo root:
//   npm run perf -- pipeline dataset/tests/blackbox.csv
import { readFileSync } from 'node:fs';
import { compatText, makeRun, readColumns } from '@nfsu2/analyzer/parse';
import { at, chooseRef, clamp, groupRoutes, routeSegs, shared, syncStarts } from '@nfsu2/analyzer/routes';
import { corners, detail, events, sections, segment, stats } from '@nfsu2/analyzer/stats';
import { createBestPossible } from '@nfsu2/analyzer/analysis/best-possible';

const S = { hard: 5, full: 95, units: 'kmh', section: 500 };
const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: npm run perf -- pipeline <file.csv> [file.csv ...]');
  process.exit(1);
}
const say = (k: string, ms: number, note = '') => console.log(k.padEnd(28), ms.toFixed(1).padStart(8), 'ms', note);

const t = (k: string, fn: () => any, note = '') => {
  const a = performance.now();
  const v = fn();
  say(k, performance.now() - a, note);
  return v;
};

console.log('files:', files.length);
const texts = files.map((f) => readFileSync(f, 'utf8'));
console.log('total MB:', (texts.reduce((s, x) => s + x.length, 0) / 1e6).toFixed(1));

// 1. text -> columns, and the whole makeRun
const native = texts.map((x, i) => {
  try {
    return t('readColumns ' + i, () => readColumns(x, 'f' + i), texts[i].length / 1e6 + ' MB');
  } catch (e) {
    console.log('file', i, 'does not match the shared columns:', (e as Error).message.slice(0, 60));
    const conv = t('compatText ' + i, () => compatText(x), 'built-in site Telemetry recorder export -> shared columns');
    return t('readColumns (converted) ' + i, () => readColumns(conv, 'f' + i), conv.length / 1e6 + ' MB');
  }
});
console.log('rows per file:', native.map((c) => c.time_s.length).join(', '));
console.log('columns per file:', native.map((c) => Object.keys(c).length).join(', '));

const runs = t('makeRun x' + texts.length, () =>
  texts.map((x, i) => makeRun({ id: 'r' + i, name: 'f' + i, text: x })),
);

// 2. grouping (sameRoute is O(40 * n/4) per pair)
const routes = t('groupRoutes', () => groupRoutes(runs, 'auto'));
console.log('routes:', routes.map((g: any) => g.runs.length + (g.circuit ? ' circuit' : ' sprint')).join(' '));

// 3. segments + reference + alignment
const segsByRoute = routes.map((g: any, i: number) =>
  t('routeSegs route ' + i, () => routeSegs(g, true), g.runs.length + ' runs'),
);
const segs = segsByRoute[0] || [];
console.log('segments on route 0:', segs.length);
const g0 = routes[0];
const r = t('chooseRef (align)', () => chooseRef(g0, segs, null, true));
t('syncStarts', () => syncStarts(segs, 'inner'));
const win = t('clamp', () => clamp(segs, 'inner', r.len));
console.log('len:', r.len.toFixed(0), 'm   win:', win.a.toFixed(0), win.b.toFixed(0));

// 4. per-lap stats and events (the overview/board tables ask for every lap)
const st = t('stats x' + segs.length, () => segs.map((s: any) => stats(s, S)), 'cold, then memoised');
t('events x' + segs.length, () => segs.forEach((s: any) => events(s)));
t('stats again (cached)', () => segs.map((s: any) => stats(s, S)));

// 5. corner detection + the corner tables
const cs = t('corners(REF)', () => corners(r.A, r.len));
console.log('corners:', cs.length);
const secs = t('sections', () => sections(shared(segs), S.section));
t('segment grid', () => segs.forEach((s: any) => secs.forEach(([a, b]: any) => segment(s, a, b))), secs.length + ' sections');
t('detail x corners x laps', () =>
  cs.forEach((c: any) => segs.forEach((s: any) => detail(s, Math.max(c.a, win.a), Math.min(c.b, win.b), S.hard))),
);
const best = createBestPossible({
  ref: () => r.A,
  len: () => r.len,
  at,
  segment,
  corners: () => cs,
  section: () => S.section,
});
t('theoretical', () => best.theoretical(segs, 'sections', true));

// 6. what one chart costs: N samples per series, all through at()'s binary search
const A = r.A;
const N = 1000;
const chans = [A.kmh, A.d, A.t, A.c.throttle, A.c.brake].filter(Boolean);
t('chart sampling 1x' + N, () => {
  for (const v of chans) for (let i = 0; i < N; i++) at(A, v, win.a + ((win.b - win.a) * i) / (N - 1));
}, chans.length + ' series');

// 7. the map: refPoints + one at() per drawn vertex for every lap
const pts: any[] = [];
for (let i = 0; i < A.n && A.d[i] <= r.len; i += 3) pts.push(i);
t('map colouring ' + pts.length + ' pts', () =>
  segs.forEach((s: any) => pts.forEach((i: number) => at(s, s.kmh, A.d[i]))),
);

// Keep the unused diagnostic binding referenced so future edits do not drop it
// accidentally when comparing with the old harness output.
void st;
