// The filtering layer: recordings are mapped onto one distance scale, grouped,
// clamped to the stretch of road they all cover, and only then measured.
// context/history/0003-0003-analyzer-start-alignment.md ('the filtering layer') describes the defect:
// a value read outside that stretch is not a measurement, it is whatever sample
// the search happened to clamp to — and the difference in recording length came
// out as a difference in driving time, up to 0.55 s on the test files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { makeRun } from '@nfsu2/analyzer/parse';
import { at, chooseRef, clamp, groupRoutes, routeSegs, shared, syncStarts } from '@nfsu2/analyzer/routes';
import { corners, detail, segment, sections } from '@nfsu2/analyzer/stats';

const load = (name: string, id: string) =>
  makeRun({ id, name, text: readFileSync('dataset/tests/' + name, 'utf8') });

/* the two recordings as the app builds them: one distance scale, aligned clocks,
   then the clamp window every calculation reads through */
function group(refName?, startMode = 'inner') {
  const runs = [load('telemetry.csv', 'site'), load('blackbox.csv', 'rec')];
  const g = groupRoutes(runs, 'auto')[0];
  const segs = routeSegs(g, true);
  const refKey = refName ? segs.find((s) => s.run.name === refName).key : null;
  const { A, len } = chooseRef(g, segs, refKey, true);
  syncStarts(segs, startMode);
  // the range every measurement reads (always the road both recordings drove) and
  // the range the screens draw (the Start/End choice)
  const win = shared(segs),
    draw = clamp(segs, startMode);
  const site = segs.find((s) => s.run.name === 'telemetry.csv');
  const rec = segs.find((s) => s.run.name === 'blackbox.csv');
  return { A, len, win, draw, segs, site, rec, startMode };
}

/* what the Head to head card adds up: the whole window, then the corners in it */
function versus({ A, len, win, site, rec }) {
  const total = (g) => {
    const r = segment(g, win.a, win.b);
    return r ? r.time : 0;
  };
  const rows = corners(A, len)
    .map((c) => {
      const a0 = Math.max(c.a, win.a),
        b0 = Math.min(c.b, win.b);
      if (!(b0 > a0)) return null;
      const a = detail(site, a0, b0, 5),
        b = detail(rec, a0, b0, 5);
      return a && b ? b.time - a.time : null;
    })
    .filter((v) => v != null);
  const gap = total(rec) - total(site),
    inC = rows.reduce((s, v) => s + v, 0);
  return { gap, inC, stretch: gap - inC, rows };
}

test('the shared window is the stretch of road every recording of the group covers', () => {
  const { win, segs } = group();
  const a = Math.max(...segs.map((s) => s.x[0]));
  const b = Math.min(...segs.map((s) => s.x[s.n - 1]));
  assert.ok(Math.abs(shared(segs).a - a) < 1e-6 && Math.abs(shared(segs).b - b) < 1e-6, 'shared() is the intersection');
  assert.ok(Math.abs(win.a - a) < 1e-6, 'window start ' + win.a + ' is not the furthest first sample ' + a);
  assert.ok(Math.abs(win.b - b) < 1e-6, 'window end ' + win.b + ' is not the nearest last sample ' + b);
  assert.ok(win.b > win.a, 'the fixture recordings must overlap');
  // the absolute bound every read is limited to: any road anyone recorded
  for (const s of segs) {
    assert.ok(s.win, 'every segment carries the absolute bound');
    assert.ok(s.win.a <= s.x[0] + 1e-6 && s.win.b >= s.x[s.n - 1] - 1e-6);
  }
  // and the drawing window: Common draws the shared stretch, Full everything
  assert.ok(win.a >= a - 1e-6 && win.b <= b + 1e-6);
});

/* the defect itself: past the window there is no sample, and the old clamp at the
   end of the search answered with the last one the file happened to hold */
test('nothing can be read outside the window', () => {
  const { win, site, rec } = group();
  for (const s of [site, rec]) {
    assert.equal(at(s, s.t, win.b + 5), null, 'a read past the window returned a value');
    assert.equal(at(s, s.t, win.a - 5), null, 'a read before the window returned a value');
    assert.ok(at(s, s.t, win.b) != null, 'the window edge itself must be readable');
    assert.ok(at(s, s.t, win.a) != null);
  }
  // and a range that leaves the window is not measured at all
  assert.equal(segment(rec, win.a, win.b + 50), null, 'a range leaving the window was measured anyway');
});

/* the head this pair differs by: the page file opens 0.385 s (0.95 m) earlier */
test('the head of the earlier window is outside the measured range', () => {
  const { win, draw, site } = group();
  assert.ok(site.x[0] < 0.5, 'the fixture no longer holds a head');
  // measured: starts where both recordings are present, so the head is not in it
  assert.ok(win.a > 0.5, 'the measured range does not drop the head: a = ' + win.a.toFixed(2));
  // drawn: Common also starts at the shared point; Full only if it is asked for
  assert.ok(Math.abs(draw.a - win.a) < 1e-6, 'Common start draws from the shared start');
  const full = group(undefined, 'outer');
  assert.ok(full.draw.a - site.x[0] < 1e-6, 'Full start draws the head');
  // nothing may be read before the recorded road starts, whichever window is drawn
  assert.equal(at(site, site.t, site.x[0] - 30), null, 'a read before the head returned a value');
});

/* Same play, two windows of different length: over the road both covered the two
   recordings must agree, whichever lap is the reference and whichever start the
   setting asks for. */
test('the head to head is zero for the same play, in every mode and reference', () => {
  for (const ref of [undefined, 'telemetry.csv', 'blackbox.csv'])
    for (const startMode of ['inner', 'outer']) {
        const g = group(ref, startMode);
        const v = versus(g);
        const tag = (ref || 'auto') + ' / ' + startMode;
        assert.ok(Math.abs(v.gap) < 0.02, tag + ': total ' + v.gap.toFixed(3) + ' s');
        assert.ok(Math.abs(v.inC) < 0.02, tag + ': corners ' + v.inC.toFixed(3) + ' s');
        // the sentence the card prints must add up, or one half is inventing time
        assert.ok(Math.abs(v.gap - (v.inC + v.stretch)) < 1e-9, tag + ': the card does not add up');
      }
});

/* the regression: the reference's last corner ran past the window, its read was
   clamped to the end of the window, and the two sides were then compared at
   different road positions — 0.55 s of 'corner' that is only recording length */
test('a corner running past the window is clipped, not clamped', () => {
  const g = group('blackbox.csv');
  const last = corners(g.A, g.len).slice(-1)[0];
  assert.ok(last, 'the fixture has no corner to test');
  assert.ok(last.b > g.win.b - 5, 'the last corner does not reach the window end');
  const v = versus(g);
  assert.ok(v.rows.length > 0);
  for (const d of v.rows) assert.ok(Math.abs(d) < 0.02, 'a corner reports ' + d.toFixed(3) + ' s');
});

/* Start and End choose how much of each recording the replay plays; they must not
   change what is measured, and the window must not grow with them */
test('the start setting moves the drawn track, never the measurements', () => {
  const common = group(undefined, 'inner'),
    full = group(undefined, 'outer');
  // measurements: identical, whatever the setting is
  assert.ok(Math.abs(full.win.a - common.win.a) < 1e-6 && Math.abs(full.win.b - common.win.b) < 1e-6, 'the measured range moved');
  // drawing: Full start reaches back to the earliest first sample
  assert.ok(full.draw.a < common.draw.a - 1e-6, 'Full start must start before Common');
  // and the far end is the finish line in both, since End is gone
  assert.ok(Math.abs(full.draw.b - common.draw.b) < 1e-6, 'the drawn end must not move with the start setting');
  assert.ok(full.draw.a < common.draw.a - 0.5, 'full start does not include the head');
  assert.equal(full.site.trim, 0, 'full still cut a head');
  assert.equal(common.site.trim > 0.3, true, 'common should have cut the head');
});

/* a shorter recording has no samples for the tail of a longer one. Reading the
   tail anyway used to return its last sample, i.e. 'it was there 4 s earlier' */
test('a recording that stops earlier cannot report a shorter time', () => {
  const mk = (xs: number[], ts: number[]) => ({
    n: xs.length,
    x: xs,
    t: ts,
    tRaw: ts,
    kmh: xs.map(() => 100),
    time: ts[ts.length - 1],
    end: ts[ts.length - 1],
    complete: true,
  });
  const long = mk([0, 25, 50, 75, 100], [0, 2.5, 5, 7.5, 10]);
  const short = mk([0, 25, 50, 60], [0, 2.5, 5, 6]);
  const win = shared([long, short]);
  assert.equal(win.b, 60, 'the shared window must stop where the shorter recording stops');
  assert.equal(segment(short, 0, 100), null, 'the missing tail was measured anyway');
  const a = segment(long, 0, win.b),
    b = segment(short, 0, win.b);
  assert.ok(a && b);
  assert.ok(Math.abs(a.time - b.time) < 1e-9, 'over the same road the two must agree: ' + a.time + ' vs ' + b.time);
});

test('sections are cut to the window, not to the route', () => {
  const { win } = group();
  const secs = sections(win, 500);
  assert.equal(secs[0][0], win.a, 'the first section starts before the window');
  assert.equal(secs[secs.length - 1][1], win.b, 'the last section ends after the window');
  for (const [a, b] of secs) assert.ok(a >= win.a - 1e-9 && b <= win.b + 1e-9);
});
