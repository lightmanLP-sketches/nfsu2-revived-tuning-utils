// The corner guide (braking point add-on): which cues a lap gives, and that a lift or a
// dab of the brake on a straight is no cue.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cuesOf } from '../src/live/addons/braking-point';

// A stadium: two 300 m straights and two half circles of 60 m radius, driven at 40 m/s.
// `pedal(s)` gives the pedals at s metres from the line: { thr, brk, hb } in %.
function lap(pedal: (s: number) => { thr?: number; brk?: number; hb?: number; nos?: number }) {
  const L = 300, R = 60, P = 2 * L + 2 * Math.PI * R;
  const pts: number[][] = [];
  let t = 0;
  for (let s = 0; s < P; s += 3) {
    let x: number, y: number;
    if (s < L) { x = s; y = 0; }
    else if (s < L + Math.PI * R) { const a = (s - L) / R; x = L + R * Math.sin(a); y = R - R * Math.cos(a); }
    else if (s < 2 * L + Math.PI * R) { x = L - (s - L - Math.PI * R); y = 2 * R; }
    else { const a = (s - 2 * L - Math.PI * R) / R; x = -R * Math.sin(a); y = R + R * Math.cos(a); }
    const p = { thr: 100, brk: 0, hb: 0, nos: 0, ...pedal(s) };
    pts.push([x, y, Math.round(t * 100) / 100, p.brk > 20 || p.hb > 20 ? 1 : 0, 144, p.thr, p.brk, p.hb, p.nos]);
    t += 3 / 40;
  }
  return pts;
}
const kinds = (pts) => cuesOf(pts).map((c) => c.kind + '@' + Math.round(pts[c.i][0] === undefined ? 0 : c.i * 3));

test('on a straight: a throttle blip and a dab of the brake are no cues', () => {
  const pts = lap((s) => (s > 80 && s < 110 ? { thr: 10 } : s > 150 && s < 160 ? { thr: 0, brk: 100 } : {}));
  assert.deepEqual(cuesOf(pts), [], kinds(pts).join(' '));
});

test('a brake before the bend, then back on the gas', () => {
  const pts = lap((s) => (s > 250 && s < 295 ? { thr: 0, brk: 100 } : s >= 295 && s < 340 ? { thr: 0 } : {}));
  const c = cuesOf(pts);
  assert.deepEqual(c.map((q) => q.kind), ['brake', 'throttle'], kinds(pts).join(' '));
  assert.ok(c[0].hold > 1 && c[0].hold < 1.3, `held about 1.1 s (${c[0].hold})`);
});

test('a quick tap, a lift and the handbrake in the bends', () => {
  const pts = lap((s) =>
    s > 330 && s < 336 ? { brk: 100, thr: 0 }        // a tap, in the first bend
      : s > 400 && s < 430 ? { thr: 10 }             // a lift, still in the first bend
        : s > 800 && s < 830 ? { hb: 100, thr: 0 }   // the handbrake alone, in the second bend
          : {});
  const c = cuesOf(pts).map((q) => q.kind).filter((k) => k !== 'throttle');
  assert.deepEqual(c, ['tap', 'lift', 'hand'], kinds(pts).join(' '));
});

test('the brake and the handbrake together: BRAKE that says + handbrake', () => {
  const pts = lap((s) => (s > 270 && s < 320 ? { brk: 100, thr: 0, hb: s > 300 ? 100 : 0 } : {}));
  const b = cuesOf(pts).find((q) => q.kind === 'brake');
  assert.ok(b && b.hand, 'a brake with the handbrake too');
});

test('older laps (without pedal amounts) still give BRAKE', () => {
  const pts = lap((s) => (s > 250 && s < 295 ? { thr: 0, brk: 100 } : {})).map((p) => p.slice(0, 5));
  assert.deepEqual(cuesOf(pts).map((q) => q.kind), ['brake']);
});

test('back on the gas with the nitrous: NOS instead of THROTTLE', () => {
  const pts = lap((s) => (s > 250 && s < 295 ? { thr: 0, brk: 100 } : s >= 295 && s < 340 ? { thr: 0 } : s >= 345 && s < 420 ? { nos: 1 } : {}));
  assert.deepEqual(cuesOf(pts).map((q) => q.kind), ['brake', 'nos'], kinds(pts).join(' '));
  // without the nitrous it stays THROTTLE
  const plain = lap((s) => (s > 250 && s < 295 ? { thr: 0, brk: 100 } : s >= 295 && s < 340 ? { thr: 0 } : {}));
  assert.deepEqual(cuesOf(plain).map((q) => q.kind), ['brake', 'throttle']);
});
