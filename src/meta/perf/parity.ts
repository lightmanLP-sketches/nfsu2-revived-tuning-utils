// Derived-analytics fingerprint for the four test takes: columns, distance,
// laps, stats, corners, section grid and details, in one JSON.
//
// Run from the repo root:
//   npm run perf -- parity .tmp/perf/current.json
// Then compare with a saved baseline:
//   npm run perf -- diff-parity src/meta/perf/baseline/parity-2026-12-14-v2.json .tmp/perf/current.json
import { readFileSync, writeFileSync } from 'node:fs';
import { makeRun } from '@nfsu2/analyzer/parse';
import { at, chooseRef, clamp, groupRoutes, routeSegs, shared, syncStarts } from '@nfsu2/analyzer/routes';
import { corners, detail, events, sections, segment, stats } from '@nfsu2/analyzer/stats';
import { createBestPossible } from '@nfsu2/analyzer/analysis/best-possible';

const S = { hard: 5, full: 95, units: 'kmh', section: 500 };
const names = ['telemetry.csv', 'blackbox.csv', 'clutch-and-brake.csv', 'fullclutch.csv'];
const outFile = process.argv[2] || '.tmp/perf/current-parity.json';
const runs = names.map((n, i) =>
  makeRun({ id: 'r' + i, name: n, text: readFileSync('dataset/tests/' + n, 'utf8') }),
);
const out: any[] = [];
for (const r of runs) {
  out.push({
    file: r.name,
    car: r.car,
    n: r.n,
    i0: r.i0,
    standing: r.standing,
    partialStart: r.partialStart,
    columns: Object.keys(r.c).sort(),
    dEnd: r.d[r.n - 1],
  });
}
const g = groupRoutes(runs, 'auto')[0];
const segs = routeSegs(g, true);
const { A, len } = chooseRef(g, segs, null, true);
syncStarts(segs, 'inner');
const win = clamp(segs, 'inner', len);
const secs = sections(shared(segs), S.section);
const cs = corners(A, len);
const best = createBestPossible({
  ref: () => A,
  len: () => len,
  at,
  segment,
  corners: () => cs,
  section: () => S.section,
});
out.push({
  route: { len, finish: g.finish, circuit: g.circuit, runs: g.runs.length, win },
  ref: A.key,
  segs: segs.map((s: any) => ({
    key: s.key,
    n: s.n,
    time: s.time,
    complete: s.complete,
    standing: s.standing,
    excluded: s.excluded,
    x0: s.x[0],
    xEnd: s.x[s.n - 1],
    stats: stats(s, S),
    events: events(s).length,
    sections: secs.map(([a, b]: any) => segment(s, a, b)),
    details: cs.map((c: any) => detail(s, Math.max(c.a, win.a), Math.min(c.b, win.b), S.hard)),
  })),
  corners: cs,
  theoretical: best.theoretical(segs, 'sections', true),
  atCheck: [at(A, A.kmh, win.a), at(A, A.kmh, (win.a + win.b) / 2), at(A, A.kmh, win.b)],
});
writeFileSync(outFile, JSON.stringify(out));
console.log('wrote', outFile);
