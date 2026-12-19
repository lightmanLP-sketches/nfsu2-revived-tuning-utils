// Replay geometry and drawing. The playback clock itself stays in app.ts (the
// video exporter, the scrubber and the keyboard all read it), so this module
// takes getters and keeps every exported signature identical to the old
// closure-local functions.
import { num } from './format';
import { at } from './routes';

export function createReplayGraphics(deps: {
  getTheme: () => any;
  text: (g: any, t: any, x: any, y: any, size: any, col?: any, weight?: any, align?: any) => void;
  projector: (pts: any, X: number, Y: number, W: number, H: number, pad?: number) => any;
  refPoints: () => any;
  label: (s: any) => string;
  spd: (v: any) => any;
  unit: () => string;
  getClip: () => any;
  getLen: () => number;
  getRef: () => any;
  refState: () => string;
  fastest: (list: any) => any;
  getClock: () => number;
}) {
  const { text, projector, refPoints, label, spd, unit, refState, fastest } = deps;
  const TH = () => deps.getTheme();
  const clip = () => deps.getClip();
  const LEN = () => deps.getLen();

  /* where a car stops in *time*: its last sample. Never the lap time or s.end —
     those are where it crossed the line, which can be earlier than the last
     frame, and a playback that stops before the last frame it must draw is a
     stall, not an end. */
  const dataEnd = (s) => s.t[s.n - 1];
  /* The race always runs to the last recording. Common/Full is a *track range*:
     which stretch of road the screens measure and draw (clamp() in routes.ts),
     never how long the playback lasts. A car whose recording ended sooner holds
     its last sample and says so; the clock does not stop for it. */
  const duration = (list) => Math.max(1, ...list.map(dataEnd));

  const indexAt = (s, t) => {
    let lo = 0,
      hi = s.n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (s.t[m] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };

  /* one frame of the race: used on screen, in the video and in the PDF snapshots */
  function drawRace(g, X, Y, W, H, list, t, o: any = {}) {
    const pts = o.pts || refPoints(),
      at_ = (s) => Math.min(t + (o.off?.[s.key] || 0), dataEnd(s)),
      now = list.map((s) => indexAt(s, at_(s)));
    let P = projector(pts, X, Y, W, H, 24);
    if (o.follow) {
      const s = list.find((q) => q.key === o.leader) || list[0],
        i = indexAt(s, at_(s)),
        k = Math.min(W, H) / 260,
        cx = s.c['pos_x'][i],
        cy = s.c['pos_y'][i];
      P = (x, y) => [X + W / 2 + (x - cx) * k, Y + H / 2 - (y - cy) * k];
    }
    g.save();
    g.beginPath();
    g.rect(X, Y, W, H);
    g.clip();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = TH().track;
    g.lineWidth = o.follow ? 22 : 5;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...P(p[0], p[1])) : g.moveTo(...P(p[0], p[1]))));
    g.stroke();
    const s0 = P(pts[0][0], pts[0][1]);
    g.fillStyle = TH().fg;
    g.fillRect(s0[0] - 3, s0[1] - 3, 6, 6);
    list.forEach((s, n) => {
      const i = now[n],
        px = s.c['pos_x'],
        py = s.c['pos_y'];
      g.strokeStyle = s.color;
      g.lineWidth = 3;
      g.globalAlpha = 0.55;
      g.beginPath();
      const a = Math.max(0, i - 90);
      for (let j = a; j <= i; j += 2) j === a ? g.moveTo(...P(px[j], py[j])) : g.lineTo(...P(px[j], py[j]));
      g.stroke();
      g.globalAlpha = 1;
      if (s.c.nitrous_on?.[i] > 0.5) {
        g.fillStyle = '#ff4fd8';
        g.globalAlpha = 0.6;
        g.beginPath();
        g.arc(...P(px[i], py[i]), o.follow ? 16 : 12, 0, 7);
        g.fill();
        g.globalAlpha = 1;
      }
      g.fillStyle = s.color;
      g.strokeStyle = TH().bg;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(...P(px[i], py[i]), o.follow ? 9 : 7, 0, 7);
      g.fill();
      g.stroke();
    });
    g.restore();
    return now;
  }

  const gearText = (s, i) => (!s.c.gear ? '–' : s.c.gear[i] < 0 ? 'R' : s.c.gear[i]);

  function drawHud(g, X, Y, W, list, now) {
    const rh = 58;
    list.slice(0, 8).forEach((s, n) => {
      const i = now[n],
        y = Y + n * rh,
        c = s.c;
      g.fillStyle = s.color;
      g.beginPath();
      g.arc(X + 6, y + 10, 5, 0, 7);
      g.fill();
      text(g, label(s), X + 18, y + 14, 13, TH().fg, 600);
      text(g, num(spd(s.kmh[i]), 0) + ' ' + unit() + ' · gear ' + gearText(s, i), X + 18, y + 32, 15, TH().fg);
      const bar = (v, col, k) => {
        g.fillStyle = TH().line;
        g.fillRect(X + 18, y + 38 + k * 7, W - 28, 5);
        g.fillStyle = col;
        g.fillRect(X + 18, y + 38 + k * 7, (W - 28) * Math.max(0, Math.min(1, v || 0)), 5);
      };
      bar(c.throttle?.[i], '#2fb574', 0);
      bar(c.brake?.[i], '#e5604d', 1);
    });
  }

  /* when a clip is on, every lap's clock starts where it reaches the clip */
  const clipOff = (list) => (clip() ? Object.fromEntries(list.map((s) => [s.key, at(s, s.t, clip().a) || 0])) : null);

  function span(list) {
    if (!clip()) return duration(list);
    const off = clipOff(list);
    return Math.max(
      1,
      ...list.map((s) => {
        const t = clip().b >= LEN() - 1 && s.complete ? dataEnd(s) : at(s, s.t, clip().b);
        return t == null ? 0 : t - off[s.key] + 1;
      }),
    );
  }

  /* when a recording has no sample at this clock the drawing holds its last one;
     a speed, a gear or a gap read off that frozen sample is not a measurement
     (context/history/analyzer-start-alignment.md, 'the filtering layer'). 'ended' is the
     span Full buys you over Common, and the only place it shows on screen. */
  const spanOf = (s) => ({ a: s.t[0], b: dataEnd(s) });
  const stateAt = (s, t) => (t < spanOf(s).a - 1e-6 ? 'waiting' : t > spanOf(s).b + 1e-6 ? 'ended' : 'live');

  /* seconds each car is behind the car it is measured against, at the same spot */
  function gapText(list, s, i) {
    const R = clip()
      ? list.find((q) => q.key === clip().ref)
      : refState() === 'none'
        ? null
        : refState() === 'lap'
          ? deps.getRef()
          : fastest(list.filter((q) => q.complete)) || list[0];
    if (!R || R === s || deps.getClock() <= 0) return '';
    const off = clipOff(list) || {},
      d = Math.min(s.x[i], LEN()),
      a = at(R, R.t, d),
      a0 = clip() ? at(R, R.t, clip().a) : 0;
    // outside either recording there is no gap to report
    const t = deps.getClock() + (off[s.key] || 0);
    if (stateAt(s, t) !== 'live' || stateAt(R, deps.getClock() + (off[R.key] || 0)) !== 'live') return '';
    if (a == null || a0 == null) return '';
    const gap = s.t[i] - (off[s.key] || 0) - (a - a0);
    // −0.00 is not a gap anyone can read
    const q = Math.abs(gap) < 0.005 ? 0 : gap;
    return ' · ' + (q >= 0 ? '+' : '−') + Math.abs(q).toFixed(2) + ' s';
  }

  return { duration, indexAt, drawRace, drawHud, gearText, clipOff, span, gapText, stateAt };
}
