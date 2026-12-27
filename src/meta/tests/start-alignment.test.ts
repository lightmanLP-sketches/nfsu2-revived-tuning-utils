// Start alignment: the same play recorded by two loggers whose windows open at
// different moments must not play back as a fast car chasing a slow one.
// context/history/0003-0003-analyzer-start-alignment.md describes the defect and the measurement;
// these tests are the guard that keeps it from coming back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { makeRun } from '@nfsu2/analyzer/parse';
import { createReplayGraphics } from '@nfsu2/analyzer/replay';
import { align, at, chooseRef, clamp, groupRoutes, routeSegs, shared, syncStarts } from '@nfsu2/analyzer/routes';

/* dataset/tests: the same run, recorded by the game page (telemetry.csv) and by
   the Blackbox recorder (blackbox.csv). They share the game clock, but the page
   file opens 0.385 s before the recorder file and so holds that much more of the
   run — the case that used to show up as a growing gap between the two ghosts. */
const load = (name: string, id: string) =>
  makeRun({ id, name, text: readFileSync('dataset/tests/' + name, 'utf8') });

/** The pair as the app builds it; `refName` picks the reference lap like the picker does. */
function pair(refName?: string) {
  const runs = [load('telemetry.csv', 'site'), load('blackbox.csv', 'rec')];
  const g = groupRoutes(runs, 'auto')[0];
  const segs = routeSegs(g, true);
  const refKey = refName ? segs.find((s) => s.run.name === refName).key : null;
  // sets every segment's x: the route distance scale the comparisons use
  chooseRef(g, segs, refKey, true);
  return segs;
}

const segmentOf = (segs: any[], name: string) => segs.find((s) => s.run.name === name);

const indexAt = (s: any, t: number) => {
  let lo = 0,
    hi = s.n - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (s.t[m] < t) lo = m + 1;
    else hi = m;
  }
  return lo;
};

/** Where each car is drawn at the same replay clock, as route distance. */
function gapAt(segs: any[], clocks: number[]) {
  return clocks.map((t) => {
    const [a, b] = segs.map((s) => s.x[indexAt(s, Math.min(t, s.end ?? s.time))]);
    return Math.abs(b - a);
  });
}

/** Clock difference between the pair at the same point of the track. */
function clockSkew(segs: any[], xs: number[]) {
  const [A, B] = segs;
  let worst = 0;
  for (const x of xs) {
    const a = at(A, A.t, x),
      b = at(B, B.t, x);
    if (a == null || b == null) continue;
    worst = Math.max(worst, Math.abs(a - b));
  }
  return worst;
}

const distances = (n: number) => Array.from({ length: n }, (_, i) => 5 + i * 25);
const clockPts = [0, 0.2, 1, 5, 10, 20, 30];

/* duration() is what the scrubber, the video and the PDF snapshots read, so it is
   the one place that decides how long the race is. */
function clock() {
  return createReplayGraphics({
    getTheme: () => ({}),
    text: () => {},
    projector: () => () => [0, 0],
    refPoints: () => [],
    label: (s: any) => s.name,
    spd: (v: any) => v,
    unit: () => 'km/h',
    getClip: () => null,
    getLen: () => 1000,
    getRef: () => null,
    refState: () => 'auto',
    fastest: (l: any[]) => l[0],
    getClock: () => 1,
  });
}

/* no syncStarts() at all: the clocks as the recordings carry them, which is what
   the analyzer used to draw. This is the defect. */
test('with no alignment, one file is a constant 0.385 s ahead of the other', () => {
  const segs = pair();
  assert.ok(
    clockSkew(segs, distances(45)) > 0.3,
    'the recorded clocks are not offset — the fixture no longer reproduces the defect',
  );
  // and that shows up as the two ghosts drifting apart as they accelerate
  const gap = gapAt(segs, [0, 5, 10, 20]);
  assert.ok(gap[3] > 15, 'the unaligned pair should be far apart, got ' + gap[3].toFixed(1) + ' m');
});

test('common start: both cars reach the same point of the track at the same clock', () => {
  const segs = pair();
  syncStarts(segs, 'inner');
  const skew = clockSkew(segs, distances(45));
  assert.ok(skew < 0.02, 'aligned clocks still differ by ' + skew.toFixed(3) + ' s');
  const gap = gapAt(segs, clockPts);
  assert.ok(
    Math.max(...gap) < 1.5,
    'aligned ghosts drift apart: ' + gap.map((v) => v.toFixed(1)).join(' / ') + ' m',
  );
});

test('common start cuts the head start off the earlier window', () => {
  const segs = pair();
  syncStarts(segs, 'inner');
  const site = segmentOf(segs, 'telemetry.csv'),
    rec = segmentOf(segs, 'blackbox.csv');
  assert.ok(site && rec, 'both windows are in the fixture');
  assert.ok(Math.abs(site.trim - 0.385) < 0.05, 'trim of the earlier window is ' + site.trim.toFixed(3) + ' s');
  assert.equal(rec.trim, 0, 'the window that opens later needs no cut');
  // the lap time itself is not touched: only the clock origin moves
  assert.equal(site.end, site.time - site.trim);
  assert.equal(site.t[0], -site.trim);
  assert.ok(site.x.every((v: number, i: number) => i === 0 || v >= site.x[i - 1]), 'route distance stays monotonic');
});

/* full, aligned: nothing is cut. The window that opens later waits for its own
   data and then runs in step, and both keep every recorded moment. */
test('full and aligned: nothing is cut, the later window waits', () => {
  const segs = pair();
  syncStarts(segs, 'outer');
  const site = segmentOf(segs, 'telemetry.csv'),
    rec = segmentOf(segs, 'blackbox.csv');
  assert.equal(site.trim, 0, 'the earlier window has nothing to cut');
  assert.equal(rec.trim, 0, 'the later window has nothing to cut');
  assert.ok(Math.abs(rec.shift - 0.385) < 0.05, 'the later window waits ' + rec.shift.toFixed(3) + ' s');
  assert.equal(site.shift, 0);
  // every recorded moment is still there, just on the shared clock
  assert.equal(site.end, site.time);
  assert.equal(rec.end, rec.time + rec.shift);
  assert.ok(clockSkew(segs, distances(45)) < 0.02, 'full and aligned still leaves a clock skew');
  const gap = gapAt(segs, clockPts);
  assert.ok(Math.max(...gap) < 2, 'the ghosts drift apart in full mode: ' + gap.map((v) => v.toFixed(1)).join(' / '));
});

/* The Reference picker decides which lap the distance scale is built from. The
   earlier window then has samples the reference does not cover, and they used to
   be clamped onto the reference's first sample — the head became invisible, the
   sync found nothing to align, and the drift came back. */
test('which lap is the reference does not change the alignment', () => {
  const trims: Record<string, number[]> = {};
  for (const ref of ['telemetry.csv', 'blackbox.csv', undefined]) {
    for (const mode of ['inner', 'outer']) {
      const segs = pair(ref);
      syncStarts(segs, mode);
      assert.ok(
        Math.max(...gapAt(segs, clockPts)) < 2,
        'reference ' + (ref || 'auto') + ' / ' + mode + ' still draws the ghosts apart',
      );
      assert.ok(clockSkew(segs, distances(45)) < 0.02, 'reference ' + (ref || 'auto') + ' / ' + mode + ' leaves a skew');
      if (mode === 'inner') trims[ref || 'auto'] = segs.map((s) => +s.trim.toFixed(3)).sort();
    }
  }
  // the same cuts, whichever window was picked as the reference
  assert.deepEqual(trims['telemetry.csv'], trims['blackbox.csv']);
  assert.deepEqual(trims.auto, trims['blackbox.csv']);
});

/* the mechanism the tests above depend on: the head sits at a negative route
   distance, not on top of the anchor's first sample. The scale is the group's
   longest recording (align picks it), so this only triggers when an explicit
   anchor leaves samples in front of it — a window that opened before the
   anchor's did. */
test('a head before the anchor start gets a negative route distance', () => {
  const segs = pair('blackbox.csv');
  // the recorder file is the shorter one: make it the anchor on purpose
  const rec = segmentOf(segs, 'blackbox.csv');
  align(segs, rec);
  const site = segmentOf(segs, 'telemetry.csv');
  assert.ok(site.x[0] < -0.5, 'head is clamped to the anchor start: x[0] = ' + site.x[0].toFixed(2));
  assert.equal(site.x.find((v: number) => v >= 0), 0);
});

/* ...and the app never takes the reference's scale any more, so picking a lap in
   the Reference box cannot move the axis the charts and the comparisons use */
test('the distance scale belongs to the group, not to the reference lap', () => {
  const l = (ref?: string) => {
    const segs = pair(ref);
    return { len: Math.max(...segs.map((s: any) => s.x[s.n - 1])), x: segs.map((s: any) => +s.x[s.n - 1].toFixed(3)) };
  };
  const auto = l(), site = l('telemetry.csv'), rec = l('blackbox.csv');
  assert.equal(site.len, auto.len);
  assert.equal(rec.len, auto.len);
  assert.deepEqual(site.x, auto.x);
  assert.deepEqual(rec.x, auto.x);
});

/* switching modes or re-running the alignment must never cut or shift twice */
test('flipping the mode is lossless', () => {
  const segs = pair();
  syncStarts(segs, 'inner');
  const inner = segs.map((s) => s.t.slice());
  syncStarts(segs, 'outer');
  assert.ok(segs.every((s) => s.trim === 0), 'full mode cuts nothing');
  syncStarts(segs, 'inner');
  segs.forEach((s, i) => assert.deepEqual(s.t, inner[i]));
  syncStarts(segs, 'inner');
  segs.forEach((s, i) => assert.deepEqual(s.t, inner[i]));
  // the recorded clock is kept, so the display clock is always reproducible
  segs.forEach((s) => assert.deepEqual(s.tRaw.map((v: number) => v + s.shift), s.t));
});

test('a single segment, or one that opens mid-route, is left alone', () => {
  const one: any = { n: 3, x: [0, 10, 20], t: [0, 1, 2], time: 2, end: 2, complete: true };
  syncStarts([one], 'inner');
  assert.equal(one.t[0], 0);
  const late: any = { n: 3, x: [300, 310, 320], t: [0, 1, 2], time: 2, end: 2, complete: true };
  const start: any = { n: 3, x: [0, 10, 20], t: [0, 1, 2], time: 2, end: 2, complete: true };
  syncStarts([start, late], 'inner');
  assert.equal(start.trim, 0, 'a window that opens mid-route must not drag the others');
  assert.equal(late.trim, 0);
});

test('hand-computed shift: 5 m and 0.5 s of extra head', () => {
  const A: any = { n: 3, x: [0, 10, 20], t: [0, 1, 2], time: 2, end: 2, complete: true };
  const B: any = { n: 3, x: [5, 10, 20], t: [0, 0.5, 1.5], time: 2, end: 2, complete: true };
  syncStarts([A, B], 'inner');
  assert.equal(A.trim, 0.5);
  assert.equal(B.trim, 0);
  assert.deepEqual(A.t, [-0.5, 0.5, 1.5]);
  assert.equal(at(A, A.t, 10), at(B, B.t, 10));
});

/* The race is over when everyone is over. This used to be the End setting, and
   'Common' was wired into the playback clock: it stopped the whole race at the
   first recording's end. */
test('the race runs to the last recording end, never to the first', () => {
  const segs = pair();
  syncStarts(segs, 'inner');
  const site = segmentOf(segs, 'telemetry.csv'),
    rec = segmentOf(segs, 'blackbox.csv');
  const dataEnd = (s: any) => s.t[s.n - 1];
  const last = Math.max(dataEnd(site), dataEnd(rec)),
    first = Math.min(dataEnd(site), dataEnd(rec));
  assert.ok(last - first > 0.3, 'the fixture no longer holds windows of different length');
  assert.equal(clock().duration(segs), last, 'the span stopped before the last recorded moment');
  // and it is not the declared lap time either: a car can cross the line before
  // its last frame, and stopping there froze the drawing one frame early
  for (const s of [site, rec]) assert.ok(dataEnd(s) + 1e-9 >= 0 && dataEnd(s) <= last + 1e-9);
  assert.ok(site.end < dataEnd(site) + 1e-9, 'fixture: telemetry crosses the line before its data ends');
  assert.notEqual(clock().duration(segs), Math.min(site.end, rec.end), 'the span still stops at the first finish');
});

test('the track window, not the span, is what Start and End choose', () => {
  const inner = pair();
  syncStarts(inner, 'inner');
  const outer = pair();
  syncStarts(outer, 'outer');
  // the span is the last recorded moment on whichever clock is in force, in both
  const dataEnd = (list: any[]) => Math.max(...list.map((s) => s.t[s.n - 1]));
  assert.equal(clock().duration(inner), dataEnd(inner));
  assert.equal(clock().duration(outer), dataEnd(outer));
  // ...so it covers the same moments, only moved by the 0.385 s the Full start keeps
  assert.ok(Math.abs(clock().duration(outer) - clock().duration(inner) - 0.385) < 0.05);
  // while the window the screens draw is not: Full keeps the head that only the
  // earlier window holds
  const wi = clamp(inner, 'inner', 'inner', 1291.94),
    wf = clamp(outer, 'outer', 'outer', 1291.94);
  assert.ok(wf.a < wi.a + 1e-9, 'Full start must reach further back than Common start');
  assert.ok(inner.every((s: any) => s.x[0] >= wf.a - 1e-9));
});

/* Full keeps every recorded moment, so for part of the span a recording has no
   sample at all. The drawing holds its last one from there, and the card used to
   show that frozen sample as a live speed and a live gap — 14 vs 17 km/h and a
   '+0.03 s' with both dots on the same pixel. The span is only honest if the
   screen says why a car stopped. *//* Full keeps every recorded moment, so for part of the span a recording has no
   sample at all. The drawing holds its last one from there, and the card used to
   show that frozen sample as a live speed and a live gap — 14 vs 17 km/h and a
   '+0.03 s' with both dots on the same pixel. The span is only honest if the
   screen says why a car stopped. */
test('a car outside its own recording is reported, not measured', () => {
  const segs = pair();
  syncStarts(segs, 'outer');
  const site = segmentOf(segs, 'telemetry.csv'),
    rec = segmentOf(segs, 'blackbox.csv');
  let clock = 0;
  const g = createReplayGraphics({
    getTheme: () => ({}),
    text: () => {},
    projector: () => () => [0, 0],
    refPoints: () => [],
    label: (s: any) => s.name,
    spd: (v: any) => v * 3.6,
    unit: () => 'km/h',
    getClip: () => null,
    getLen: () => 1291,
    getRef: () => rec,
    refState: () => 'auto',
    fastest: (l: any[]) => l[0],
    getClock: () => clock,
  });
  const span = Math.max(site.t[site.n - 1], rec.t[rec.n - 1]);
  // before the later window's own data starts, it is waiting, not standing still
  clock = 0;
  assert.equal(g.stateAt(rec, clock), 'waiting', 'the later window waits in Full');
  assert.equal(g.stateAt(site, clock), 'live');
  // and after the earlier window ends it has ended
  clock = span - 0.01;
  assert.equal(g.stateAt(site, clock), 'ended', 'the earlier window ends before the span does');
  assert.equal(g.stateAt(rec, clock), 'live');
  // the gap text must not be built out of the frozen sample
  const i = site.n - 1;
  assert.equal(g.gapText(segs, site, i), '', 'a gap was read off a frozen sample');
  clock = 10;
  assert.match(g.gapText(segs, site, 512) || '', /^ · [−+]0\.0\d s$/, 'a live gap must still be shown');
});
