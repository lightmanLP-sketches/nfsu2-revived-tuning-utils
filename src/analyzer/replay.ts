// Replay geometry, timing and drawing. The playback clock itself stays in
// app/index.ts (the video exporter, the scrubber and the keyboard all read it),
// so this module takes getters and returns pure helpers plus a lazy race drawer.
import { num } from './format';
import type { AtQuery, CanvasText, EscapeHtml, LabelText, NumberText, SegmentPick, SpeedText, StateFlag, UnitText, View } from './contracts';
import type { ReplayFrameOptions, Run, Segment, Settings, ThemePalette } from './model';
import { createRoad } from './replay/road';
import type { IdealLine } from './replay/ideal-line';
import { createRaceDraw } from './replay/draw';

export function createReplayGraphics(deps: {
  getTheme: () => ThemePalette;
  text: CanvasText;
  label: LabelText;
  spd: SpeedText;
  unit: () => string;
  getClip: () => View['clip'];
  getLen: () => number;
  getRef: () => Segment;
  refState: () => string;
  fastest: SegmentPick;
  getClock: () => number;
  S?: () => Settings;
  palette?: () => string[];
  isCircuit?: () => boolean;
  at?: AtQuery;
  /** the shared road; made here when the caller has none */
  road?: ReturnType<typeof createRoad>;
  idealLine?: IdealLine;
  sectorCuts?: () => number[] | null;
}) {
  const { text, label, spd, unit, ref, refState, fastest } = {
    ...deps,
    ref: deps.getRef,
  };
  const TH = () => deps.getTheme();
  const clip = () => deps.getClip();
  const LEN = () => deps.getLen();
  const S = (): Settings => deps.S?.() || ({ startMode: 'inner', pedalOn: 5, fullAt: 95 } as Settings);
  const at: AtQuery = deps.at || ((s, v, x) => {
    const d = s.x,
      n = s.n;
    if (x < d[0] || x > d[n - 1]) return null;
    let lo = 0,
      hi = n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (d[m] < x) lo = m + 1;
      else hi = m;
    }
    const values = (v || []) as number[];
    if (lo === 0) return values[0];
    const a = lo - 1,
      t = (x - d[a]) / (d[lo] - d[a] || 1);
    return values[a] + (values[lo] - values[a]) * t;
  });

  /* where a car stops in *time*: its last sample. Never the lap time or s.end —
     those are where it crossed the line, which can be earlier than the last
     frame, and a playback that stops before the last frame it must draw is a
     stall, not an end. */
  const dataEnd = (s: Segment): number => s.t[s.n - 1];
  const duration = (list: Segment[]): number => Math.max(1, ...list.map(dataEnd));

  const indexAt = (s: Segment, t: number): number => {
    let lo = 0,
      hi = s.n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (s.t[m] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };

  /* Start: Full plays from the first recorded moment; Common starts a sprint
     where every recording is present. Circuit laps all start at the line. */
  function startOff(list) {
    if (S().startMode !== 'common' || deps.isCircuit?.() || list.length < 2) return null;
    const T0 = Math.max(0, ...list.map((s) => s.t[0]));
    return T0 > 0.01 ? Object.fromEntries(list.map((s) => [s.key, T0])) : null;
  }

  /* when a clip is on, every lap's clock starts where it reaches the clip */
  const clipOff = (list) => (clip() ? Object.fromEntries(list.map((s) => [s.key, at(s, s.t, clip().a) || 0])) : startOff(list));

  function span(list) {
    if (!clip()) {
      const o = startOff(list);
      return Math.max(1, duration(list) - (o ? o[list[0].key] || 0 : 0));
    }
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
     a speed, a gear or a gap read off that frozen sample is not a measurement.
     'ended' is the span Full buys you over Common, and the only place it shows. */
  const spanOf = (s) => ({ a: s.t[0], b: dataEnd(s) });
  const stateAt = (s, t) => (t < spanOf(s).a - 1e-6 ? 'waiting' : t > spanOf(s).b + 1e-6 ? 'ended' : 'live');
  const carState = (s, tt) => {
    if (tt < s.t[0] - 0.02) return { k: 'wait', at: s.t[0] };
    if (s.complete && tt >= s.time) return { k: 'done', at: s.time };
    if (tt > s.t[s.n - 1] + 0.02) return { k: 'end', at: s.t[s.n - 1] };
    return { k: 'run' };
  };

  /* seconds each car is behind the car it is measured against, at the same spot */
  function gapText(list, s, i) {
    const R = clip()
      ? list.find((q) => q.key === clip().ref)
      : refState() === 'none'
        ? null
        : refState() === 'lap'
          ? ref()
          : fastest(list.filter((q) => q.complete)) || list[0];
    if (!R || R === s || deps.getClock() <= 0) return '';
    const off = clipOff(list) || {},
      d = Math.min(s.x[i], LEN());
    const a = at(R, R.t, d),
      a0 = clip() ? at(R, R.t, clip().a) : off[R.key] || 0;
    const t = deps.getClock() + (off[s.key] || 0);
    if (stateAt(s, t) !== 'live' || stateAt(R, deps.getClock() + (off[R.key] || 0)) !== 'live') return '';
    if (a == null || a0 == null) return '';
    const gap = s.t[i] - (off[s.key] || 0) - (a - a0);
    const q = Math.abs(gap) < 0.005 ? 0 : gap;
    return ' · ' + (q >= 0 ? '+' : '−') + Math.abs(q).toFixed(2) + ' s';
  }

  /* ------------------------- key moments timeline ------------------------- */
  const LEAD_IN = 1.4,
    LEAD_OUT = 1;
  const smooth = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));

  function momentTimes(list, m, o) {
    const lead = list.find((q) => q.key === o.leader) || list[0];
    const s = o.sync === 'spot' ? lead : list.find((q) => q.key === m.key) || lead;
    const off = o.off?.[s.key] || 0;
    const A = at(s, s.t, Math.min(m.sa ?? m.a ?? 0, s.x[s.n - 1]));
    const B = at(s, s.t, Math.min(m.sb ?? m.b ?? 0, s.x[s.n - 1]));
    return A == null || B == null ? null : { s, A: A - off, B: B - off };
  }

  function momentNow(list, t, o) {
    if (!(o.slowmo ?? S().slowmo)) return null;
    let best = null;
    for (const m of o.moments || []) {
      const q = momentTimes(list, m, o);
      if (!q) continue;
      const w = smooth(t < q.A ? 1 - (q.A - t) / LEAD_IN : t > q.B ? 1 - (t - q.B) / LEAD_OUT : 1);
      if (w > 0 && (!best || w > best.w)) best = { m, w, key: q.s.key };
    }
    return best;
  }

  const momentOpts = (list, o) => {
    const q = momentNow(list, o.t, o);
    return q ? { ...o, focus: q, caption: q.w > 0.5 ? q.m.n + '. ' + q.m.title + ' · ' + q.m.text : null } : o;
  };

  /* ------------------------------ race drawing ------------------------------ */
  const road = deps.road ?? createRoad({ ref, len: LEN, at, S, theme: TH });
  const drawer = createRaceDraw({
    theme: TH,
    text,
    spd,
    unit,
    label,
    at,
    S,
    road,
    idealLine: deps.idealLine,
    sectorCuts: deps.sectorCuts,
    palette: deps.palette || (() => []),
    len: LEN,
    isCircuit: deps.isCircuit || (() => false),
    fastest,
    refState,
    ref,
  });

  function drawRace(
    g: CanvasRenderingContext2D,
    X: number,
    Y: number,
    W: number,
    H: number,
    list: Segment[],
    t: number,
    o: ReplayFrameOptions = {},
  ) {
    const opt = {
      ...o,
      cam: o.cam || (o.follow ? 'follow' : 'track'),
      trail: String(o.trail || S().trail || 'brake'),
      sync: String(o.sync || 'race'),
      zoomMul: Number(o.zoomMul || o.zoom || 1),
      px: Number(o.px || 0),
      py: Number(o.py || 0),
      board: o.board ?? true,
      tags: o.tags ?? o.names ?? true,
      names: o.names ?? true,
      dash: o.dash ?? true,
      minimap: o.minimap ?? true,
      splits: o.splits ?? true,
      valid: o.valid,
      marks: o.marks ?? null,
      ease: o.ease,
      leader: o.leader,
      off: Number(o.off || 0),
    };
    return drawer.drawRace(g, X, Y, W, H, list, t, opt);
  }

  const gearText = (s: Segment, i: number): string =>
    !s.c.gear ? '–' : s.c.gear[i] < 0 ? 'R' : s.c.gear[i] === 0 ? 'N' : String(s.c.gear[i]);

  /* canvas HUD kept for the video export, beside the on-screen HTML cards */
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

  return {
    duration,
    indexAt,
    drawRace,
    drawHud,
    gearText,
    clipOff,
    span,
    gapText,
    stateAt,
    carState,
    momentTimes,
    momentNow,
    momentOpts,
    road,
    trailLegend: drawer.trailLegend,
    tireLegend: drawer.tireLegend,
    pedalCol: drawer.pedalCol,
    drawCar: drawer.drawCar,
    drawNos: drawer.drawNos,
    brakeGlow: drawer.brakeGlow,
    pedalBars: drawer.pedalBars,
    carTags: drawer.carTags,
    dashboard: drawer.dashboard,
    PEDAL: drawer.PEDAL,
  };
}
