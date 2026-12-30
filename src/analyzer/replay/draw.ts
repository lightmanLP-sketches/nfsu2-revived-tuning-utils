// Replay drawing: the road, each car and its trail, race tower, tags,
// dashboard, nitro/tire effects and key-moment pins.
import { LOST } from '../analysis/lost-ground';
import type { AtQuery, CanvasText, LabelText, SegmentPick, SpeedText } from '../contracts';
import type { ReplayFrameOptions, Segment, Settings, ThemePalette } from '../model';
import type { BandPoint, createRoad } from './road';
import { clusterMarks, drawMarkPin } from '../display/pins';
import type { IdealLine } from './ideal-line';
import { lineScale } from '../display/line-width';
import { StillLayer } from '../display/still-layer';
import { placeLabel } from './label-place';
import { type LabelPlace, besideTheRoad, drawOffRoadLabel, offRoadMoment } from './off-road';

/** from this many cars off the road at once, their labels are one line */
const CROWD = 3;

interface CarXY {
  s: Segment;
  i: number;
  x: number;
  y: number;
  hx: number;
  hy: number;
  t: number;
  d: number;
  n?: number;
  nitrous?: number[];
}
interface Placed {
  c: CarXY;
  u: number;
  v: number;
}

const PEDAL = { brake: '#ff2a2a', full: '#22e06f', part: '#ffd21f', coast: '#d5ddea' };
const NOSCOL = '#ff4fd8';
const TIRE: Record<string, string> = { spin: '#ef4444', lock: '#3b82f6', slide: '#f97316', slip: '#22c55e' };
const TIRE_KEYS = ['slip', 'slide', 'spin', 'lock'];

export interface RaceDrawDeps {
  theme: () => ThemePalette;
  text: CanvasText;
  spd: SpeedText;
  unit: () => string;
  label: LabelText;
  at: AtQuery;
  S: () => Settings;
  road: ReturnType<typeof createRoad>;
  idealLine?: IdealLine;
  /** the game's sector limits when those are the sections in use */
  sectorCuts?: () => number[] | null;
  palette: () => string[];
  len: () => number;
  isCircuit: () => boolean;
  fastest?: SegmentPick;
  refState?: () => string;
  ref?: () => Segment;
  /** every lap of the route: together they tell the track from what lies beside it */
  routeLaps?: () => Segment[];
}

export function createRaceDraw(deps: RaceDrawDeps) {
  const { theme, text, spd, unit, label, at, S, road, len, isCircuit, idealLine } = deps;
  const sectorCuts = () => deps.sectorCuts?.() ?? null;
  const TH = () => theme();
  const pedalOn = () => S().pedalOn / 100,
    fullAt = () => Math.min(0.999, S().fullAt / 100);
  const num = (v, d = 0) => (v == null || !isFinite(v) ? '–' : (+v).toFixed(d));
  const amax = (a) => Math.max(...a);
  const amin = (a) => Math.min(...a);

  const nosAt = (s, i) => s.c.nitrous_on?.[i] > 0.5;
  const slideAt = (s, i) => {
    const c = s.c;
    if (!c.wheel_slip_lat_2) return false;
    return Math.max(Math.abs(c.wheel_slip_lat_2[i] || 0), Math.abs(c.wheel_slip_lat_3?.[i] || 0)) > 12;
  };
  const pedalCol = (s: Segment, i: number): string =>
    s.c.brake?.[i] > pedalOn()
      ? PEDAL.brake
      : s.c.throttle?.[i] >= fullAt()
        ? PEDAL.full
        : s.c.throttle?.[i] > pedalOn()
          ? PEDAL.part
          : PEDAL.coast;
  const tireAt = (s, i, w) => {
    const c = s.c,
      l = c['wheel_slip_long_' + w]?.[i] || 0,
      a = Math.abs(c['wheel_slip_lat_' + w]?.[i] || 0);
    return l > 1.5 ? 'spin' : l < -1.5 ? 'lock' : a > 12 ? 'slide' : a > 6 ? 'slip' : '';
  };
  const tireLegend = () =>
    S().tyres
      ? '<span class="tirekey">Tires: ' +
        TIRE_KEYS.map((k) => '<span><i style="background:' + TIRE[k] + '"></i>' + (k === 'slip' ? 'slip (working)' : k) + '</span>').join('') +
        '<span><i style="background:#2a2d31;outline:1px solid #888"></i>grip</span></span>'
      : '';

  /** Where lap s is at its own time tt, smoothly between samples. */
  function carAt(s, tt) {
    const c = s.c,
      P = c.pos_x,
      Q = c.pos_y;
    let lo = 0,
      hi = s.n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (s.t[m] < tt) lo = m + 1;
      else hi = m;
    }
    const i = lo,
      p = Math.max(0, i - 1),
      f = Math.max(0, Math.min(1, (tt - s.t[p]) / (s.t[i] - s.t[p] || 1))),
      a = Math.max(0, i - 8),
      b = Math.min(s.n - 1, i + 8);
    return {
      i,
      x: P[p] + (P[i] - P[p]) * f,
      y: Q[p] + (Q[i] - Q[p]) * f,
      hx: P[b] - P[a],
      hy: Q[b] - Q[a],
      d: s.x[p] + (s.x[i] - s.x[p]) * f,
      t: tt,
    };
  }

  const nosIndex = (s, t) => {
    let lo = 0,
      hi = s.n - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (s.t[m] < t) lo = m + 1;
      else hi = m;
    }
    return lo;
  };

  function drawEffects(g, cars, P, k, back) {
    for (const c of cars) {
      const s = c.s,
        px = s.c.pos_x,
        py = s.c.pos_y,
        from = nosIndex(s, c.t - back);
      for (let j = Math.max(from, c.i - 90); j < c.i; j += 6)
        if (slideAt(s, j)) {
          const age = (c.i - j) / 90,
            [u, v] = P(px[j], py[j]);
          g.globalAlpha = 0.3 * (1 - age);
          g.fillStyle = '#cfd8dc';
          g.beginPath();
          g.arc(u, v, Math.max(3, 1.6 * k) * (1 + age * 1.6), 0, 7);
          g.fill();
        }
      g.strokeStyle = NOSCOL;
      g.globalAlpha = 0.6;
      g.lineWidth = 9;
      g.beginPath();
      let pen = false;
      for (let j = from; j <= c.i; j += 2) {
        if (!nosAt(s, j)) {
          pen = false;
          continue;
        }
        const q = P(px[j], py[j]);
        pen ? g.lineTo(...q) : g.moveTo(...q);
        pen = true;
      }
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  function drawNos(g, u, v, ang, size, t) {
    const r = Math.max(15, size * 0.95),
      f = 1 + 0.22 * Math.sin(t * 47);
    g.fillStyle = NOSCOL;
    g.globalAlpha = 0.22;
    g.beginPath();
    g.arc(u, v, r * 1.25 * f, 0, 7);
    g.fill();
    g.globalAlpha = 0.34;
    g.beginPath();
    g.arc(u, v, r * 0.8, 0, 7);
    g.fill();
    g.globalAlpha = 1;
    const bx = -Math.cos(ang),
      by = -Math.sin(ang),
      tail = size * 0.5,
      l = r * 1.5 * f,
      w = size * 0.22;
    for (const [col, len_, ww] of [
      [NOSCOL, l, w],
      ['#ffffff', l * 0.5, w * 0.5],
    ] as [string, number, number][]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(u + bx * tail - by * ww, v + by * tail + bx * ww);
      g.lineTo(u + bx * (tail + len_), v + by * (tail + len_));
      g.lineTo(u + bx * tail + by * ww, v + by * tail - bx * ww);
      g.closePath();
      g.fill();
    }
  }

  function drawCar(g, x, y, ang, len_, s, i) {
    const L = Math.min(34, len_),
      Wd = L * 0.52;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    if (nosAt(s, i)) {
      g.fillStyle = NOSCOL;
      g.beginPath();
      g.moveTo(-L / 2, -Wd / 3);
      g.lineTo(-L / 2 - L * 0.7, 0);
      g.lineTo(-L / 2, Wd / 3);
      g.fill();
    }
    const body = () => {
      g.beginPath();
      if (g.roundRect) g.roundRect(-L / 2, -Wd / 2, L, Wd, Wd * 0.35);
      else g.rect(-L / 2, -Wd / 2, L, Wd);
    };
    g.shadowColor = 'rgba(0,0,0,.75)';
    g.shadowBlur = 7;
    g.fillStyle = s.color;
    body();
    g.fill();
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(0,0,0,.85)';
    g.lineWidth = 3.5;
    body();
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 1.4;
    body();
    g.stroke();
    g.fillStyle = '#0008';
    g.fillRect(L * 0.04, -Wd * 0.34, L * 0.2, Wd * 0.68);
    if (s.c.brake?.[i] > pedalOn()) {
      g.fillStyle = '#ff2b2b';
      g.fillRect(-L / 2 - 1, -Wd / 2, 3, Wd * 0.3);
      g.fillRect(-L / 2 - 1, Wd * 0.2, 3, Wd * 0.3);
    }
    if (S().tyres && s.c.wheel_slip_long_0) {
      const tl = Math.max(5, L * 0.26),
        tw = Math.max(3, Wd * 0.3);
      [
        [0.3, -1],
        [0.3, 1],
        [-0.3, -1],
        [-0.3, 1],
      ].forEach(([fx, side], w) => {
        const k = tireAt(s, i, w),
          cx = L * fx,
          cy = side * (Wd / 2);
        g.fillStyle = k ? TIRE[k] : '#2a2d31';
        g.strokeStyle = k ? 'rgba(0,0,0,.85)' : 'rgba(255,255,255,.7)';
        g.lineWidth = 1;
        g.beginPath();
        if (g.roundRect) g.roundRect(cx - tl / 2, cy - tw / 2, tl, tw, 1.5);
        else g.rect(cx - tl / 2, cy - tw / 2, tl, tw);
        g.fill();
        g.stroke();
      });
    }
    g.restore();
  }

  function pedalBars(g, x, y, h, s, i, w = 6) {
    for (const [n, v, col] of [
      [0, s.c.throttle?.[i], PEDAL.full],
      [1, s.c.brake?.[i], PEDAL.brake],
    ] as [number, number | undefined, string][]) {
      const bx = x + n * (w + 2),
        q = Math.max(0, Math.min(1, v || 0));
      g.fillStyle = '#0009';
      g.fillRect(bx, y, w, h);
      g.fillStyle = col;
      g.fillRect(bx, y + h * (1 - q), w, h * q);
    }
  }
  const panelBox = (g, x, y, w, h, a = 0.86) => {
    g.globalAlpha = a;
    g.fillStyle = TH().card;
    g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
  };
  const fitText = (g, t, w, font) => {
    g.font = font;
    if (g.measureText(t).width <= w) return t;
    while (t.length > 2 && g.measureText(t + '…').width > w) t = t.slice(0, -1);
    return t + '…';
  };

  function carTags(g, X, Y, W, H, cars, lead, o, taken) {
    const h = 34;
    for (const { c, u, v } of [...cars].sort((a, b) => (b.c.s === lead ? 1 : 0) - (a.c.s === lead ? 1 : 0))) {
      const s = c.s,
        nos = nosAt(s, c.i),
        brk = s.c.brake?.[c.i] > pedalOn(),
        w = o.names ? 126 : 80;
      const spots = [
        [18, -h - 6],
        [18, 6],
        [-w - 18, -h - 6],
        [-w - 18, 6],
        [18, -2 * h - 10],
        [-w - 18, -2 * h - 10],
        [18, h + 10],
        [-w - 18, h + 10],
        [-w / 2, -3 * h],
        [-w / 2, 2 * h],
        [w * 0.7, -h / 2],
        [-w * 1.7, -h / 2],
      ];
      const free = ([dx, dy]) => {
        const x = u + dx,
          y = v + dy;
        return (
          x > X + 2 &&
          y > Y + 2 &&
          x + w < X + W - 2 &&
          y + h < Y + H - 2 &&
          !taken.some((q) => x < q[0] + q[2] + 3 && x + w + 3 > q[0] && y < q[1] + q[3] + 2 && y + h + 2 > q[1])
        );
      };
      const furtherOut = () => {
        const [left, top] = placeLabel({ u, v }, [[w, h]], [X, Y, W, H], taken).box;
        return [left - u, top - v];
      };
      const [dx, dy] = spots.find(free) || furtherOut(),
        x = u + dx,
        y = v + dy;
      taken.push([x, y, w, h]);
      g.strokeStyle = s.color;
      g.lineWidth = 1;
      g.globalAlpha = 0.7;
      g.beginPath();
      g.moveTo(u, v);
      g.lineTo(dx < 0 ? x + w : x, y + h / 2);
      g.stroke();
      g.globalAlpha = 1;
      panelBox(g, x, y, w, h, 0.9);
      g.fillStyle = s.color;
      g.fillRect(x, y, 3, h);
      pedalBars(g, x + 7, y + 3, h - 6, s, c.i, 7);
      if (brk) {
        g.strokeStyle = PEDAL.brake;
        g.lineWidth = 2;
        g.strokeRect(x, y, w, h);
      }
      if (o.names) text(g, fitText(g, label(s), w - 32, '600 11px BBX,system-ui,sans-serif'), x + 27, y + 13, 12, TH().fg, 600);
      const sp = num(spd(s.kmh[c.i]), 0),
        ty = o.names ? y + 29 : y + 23;
      text(g, sp, x + 27, ty, 15, TH().fg, 800);
      g.font = '800 15px BBX,system-ui,sans-serif';
      const sw = g.measureText(sp).width;
      if (brk) {
        g.fillStyle = PEDAL.brake;
        g.fillRect(x + w - 32, ty - 11, 29, 14);
        text(g, 'BRK', x + w - 17.5, ty, 10, '#fff', 800, 'center');
      } else if (nos) {
        g.fillStyle = NOSCOL;
        g.fillRect(x + w - 32, ty - 11, 29, 14);
        text(g, 'NOS', x + w - 17.5, ty, 10, '#111', 800, 'center');
      } else if (o.names) text(g, 'G' + gearText(s, c.i), x + 33 + sw, ty, 11, TH().dim, 600);
      o.hit?.push({ key: s.key, x, y, w, h });
    }
  }

  /** the last answer, as working it out reads every lap and this is asked every frame */
  let beside: { laps: Segment[]; count: number; surfaces: Set<string> } | null = null;
  function surfacesBeside(shown: Segment[]): Set<string> {
    const route = deps.routeLaps?.() ?? [];
    const laps = route.length ? route : shown;
    if (beside?.laps !== laps || beside.count !== laps.length) beside = { laps, count: laps.length, surfaces: besideTheRoad(laps) };
    return beside.surfaces;
  }

  /** where each label was on the last frame */
  let labelPlaces: { isShort: boolean; byCar: Map<string, LabelPlace> } = { isShort: false, byCar: new Map() };

  /** A label by each car that has wheels off the road. */
  function offRoadLabels(g: CanvasRenderingContext2D, area: [number, number, number, number], cars: { c: { s: Segment; i: number }; u: number; v: number }[], taken: number[][]): void {
    const surfaces = surfacesBeside(cars.map(({ c }) => c.s));
    const labels = cars
      .flatMap(({ c, u, v }) => {
        const moment = offRoadMoment(c.s, c.i, surfaces);
        return moment ? [{ key: c.s.key, moment, car: { u, v, colour: c.s.color } }] : [];
      })
      // the cars with the most wheels off get the places nearest to them
      .sort((a, b) => b.moment.wheels - a.moment.wheels);
    const isShort = labels.length >= CROWD;
    const places = new Map<string, LabelPlace>();
    for (const { key, moment, car } of labels)
      places.set(key, drawOffRoadLabel(g, text, moment, car, area, taken, isShort, labelPlaces.isShort === isShort ? labelPlaces.byCar.get(key) : undefined));
    labelPlaces = { isShort, byCar: places };
  }

  function tower(g, X, Y, W, H, cars, lead, me, o, taken) {
    const order = [...cars].sort((a, b) => b.d - a.d || a.s.time - b.s.time),
      first = order[0],
      off: Record<string, number> = o.off && typeof o.off === 'object' ? o.off : {},
      small = W < 600,
      w = small ? 168 : 238,
      rh = small || order.length > 4 || order.length * 38 > H - 24 ? 22 : 38,
      gapFmt = (v) => (Math.abs(v) < 0.005 ? '0.00' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2)),
      x = X + 8,
      y0 = Y + 8;
    panelBox(g, x, y0, w, 8 + order.length * rh);
    taken.push([x, y0, w, 8 + order.length * rh]);
    order.forEach((c, i) => {
      const s = c.s,
        y = y0 + 4 + i * rh;
      if (s === lead) {
        g.globalAlpha = 0.14;
        g.fillStyle = TH().fg;
        g.fillRect(x, y, w, rh);
        g.globalAlpha = 1;
      }
      let gp = '';
      if (o.sync === 'spot') {
        if (s !== lead) {
          const v = c.t - (off[s.key] || 0) - (me.t - (off[lead.key] || 0));
          gp = gapFmt(v);
        }
      } else if (i && first.d > 10) {
        const lt = at(first.s, first.s.t, c.d);
        if (lt != null) {
          const v = c.t - (off[s.key] || 0) - (lt - (off[first.s.key] || 0));
          gp = gapFmt(v);
        }
      }
      text(g, String(i + 1), x + 7, y + 15, 13, TH().dim, 800);
      g.fillStyle = s.color;
      g.fillRect(x + 19, y + 4, 4, rh - 8);
      text(g, fitText(g, label(s), w - (small ? 100 : 96), '600 12px BBX,system-ui,sans-serif'), x + 29, y + 15, 12, TH().fg, 600);
      if (rh === 22) {
        pedalBars(g, x + w - 13, y + 3, 16, s, c.i, 4);
        if (nosAt(s, c.i)) {
          g.fillStyle = NOSCOL;
          g.beginPath();
          g.arc(x + w - 20, y + 11, 4, 0, 7);
          g.fill();
        }
        text(g, gp, x + w - 28, y + 15, 11, TH().fg, 400, 'right');
      } else {
        text(g, gp, x + w - 8, y + 15, 12, TH().fg, 600, 'right');
        text(g, num(spd(s.kmh[c.i]), 0), x + 29, y + 32, 14, TH().fg, 800);
        text(g, unit() + ' · G' + gearText(s, c.i), x + 58, y + 32, 10, TH().dim);
        const bar = (v, col, bx) => {
          const q = Math.max(0, Math.min(1, v || 0));
          g.fillStyle = '#0009';
          g.fillRect(bx, y + 24, 42, 8);
          g.fillStyle = col;
          g.fillRect(bx, y + 24, 42 * q, 8);
        };
        bar(s.c.throttle?.[c.i], PEDAL.full, x + 112);
        bar(s.c.brake?.[c.i], PEDAL.brake, x + 158);
        if (nosAt(s, c.i)) {
          g.fillStyle = NOSCOL;
          g.fillRect(x + 204, y + 22, 28, 12);
          text(g, 'NOS', x + 218, y + 31, 9, '#111', 800, 'center');
        }
      }
      o.hit?.push({ key: s.key, x, y, w, h: rh });
    });
  }

  function dashboard(g, X, Y, W, H, s, i, taken) {
    const k = W < 600 ? 0.72 : 1,
      w = 250,
      h = 118,
      x = X + W - w * k - 8,
      y = Y + H - h * k - 8,
      c = s.c;
    taken.push([x, y, w * k, h * k]);
    g.save();
    g.translate(x, y);
    if (k !== 1) g.scale?.(k, k);
    panelBox(g, 0, 0, w, h, 0.88);
    g.fillStyle = s.color;
    g.fillRect(0, 0, w, 3);
    const red = c.rpm_max?.[i] || c.rpm_redline?.[i] || 8000,
      rp = c.rpm ? Math.min(1, c.rpm[i] / (c.rpm_max?.[i] || red)) : 0,
      a0 = Math.PI * 0.75,
      sw = Math.PI * 1.5;
    g.lineCap = 'butt';
    g.lineWidth = 8;
    g.strokeStyle = TH().line;
    g.beginPath();
    g.arc(62, 62, 46, a0, a0 + sw);
    g.stroke();
    g.strokeStyle = c.rpm && c.rpm[i] > red * 0.95 ? '#ff4438' : TH().accent;
    g.beginPath();
    g.arc(62, 62, 46, a0, a0 + sw * rp);
    g.stroke();
    text(g, String(gearText(s, i)), 62, 58, 30, TH().fg, 800, 'center');
    text(g, num(spd(s.kmh[i]), 0), 62, 84, 22, TH().fg, 800, 'center');
    text(g, unit(), 62, 97, 9, TH().dim, 400, 'center');
    const vbar = (v, col, bx, n) => {
      const q = Math.max(0, Math.min(1, v || 0));
      g.fillStyle = '#0009';
      g.fillRect(bx, 14, 16, 68);
      g.fillStyle = col;
      g.fillRect(bx, 14 + 68 * (1 - q), 16, 68 * q);
      text(g, n, bx + 8, 94, 9, TH().dim, 800, 'center');
      text(g, String(Math.round(q * 100)), bx + 8, 107, 10, TH().fg, 600, 'center');
    };
    vbar(c.throttle?.[i], '#39e58c', 124, 'GAS');
    vbar(c.brake?.[i], '#ff4438', 146, 'BRK');
    const st = Math.max(-1, Math.min(1, c.steer?.[i] || 0));
    g.fillStyle = TH().line;
    g.fillRect(172, 30, 70, 9);
    g.fillStyle = TH().accent;
    g.fillRect(207 + Math.min(0, st * 35), 30, Math.abs(st * 35), 9);
    g.fillStyle = TH().fg;
    g.fillRect(206, 28, 2, 13);
    text(g, 'STEER', 207, 22, 9, TH().dim, 800, 'center');
    const on = nosAt(s, i);
    g.fillStyle = on ? NOSCOL : TH().line;
    g.fillRect(172, 50, 70, 20);
    text(g, 'NOS', 207, 64, 12, on ? '#111' : TH().dim, 800, 'center');
    if (c.nitrous) {
      const max = s.nosMax || (s.nosMax = amax(c.nitrous.filter((v) => v != null)) || 0.001);
      g.fillStyle = TH().line;
      g.fillRect(172, 73, 70, 4);
      g.fillStyle = NOSCOL;
      g.fillRect(172, 73, 70 * Math.max(0, Math.min(1, c.nitrous[i] / max)), 4);
    }
    if (c.handbrake?.[i] > pedalOn()) {
      g.fillStyle = '#ffb020';
      g.fillRect(172, 84, 70, 18);
      text(g, 'HANDBRAKE', 207, 96, 9, '#111', 800, 'center');
    } else if (slideAt(s, i)) text(g, 'SLIDING', 207, 96, 10, '#ffb020', 800, 'center');
    g.restore();
  }

  function glide(o, cam) {
    const m = o.ease;
    if (!m) return cam;
    const now = m.clock ?? performance.now(),
      a = m.live && m.mode === o.cam ? 1 - Math.exp(-Math.min(0.1, (now - m.at) / 1000) * 5) : 1;
    m.at = now;
    m.mode = o.cam;
    const mix = (p, q) => (p == null ? q : p + (q - p) * a);
    m.k = mix(m.k, cam.k);
    m.cx = cam.follow ? cam.cx : mix(m.cx, cam.cx);
    m.cy = cam.follow ? cam.cy : mix(m.cy, cam.cy);
    m.rot = m.rot == null ? cam.rot : m.rot + Math.atan2(Math.sin(cam.rot - m.rot), Math.cos(cam.rot - m.rot)) * a;
    return { k: m.k, cx: m.cx, cy: m.cy, rot: m.rot };
  }

  function drawTrail(g, c, P, style, far) {
    const s = c.s,
      px = s.c.pos_x,
      py = s.c.pos_y,
      from = nosIndex(s, c.t - (far ? 4 : 3)),
      pts: number[][] = [];
    // a fall and the jump back to the road are no line that was driven
    for (let j = from; j < c.i; j += 2) if (s.offTrack?.[j] !== LOST) pts.push([...P(px[j], py[j]), j]);
    pts.push([...P(c.x, c.y), c.i]);
    if (pts.length < 2) return;
    const line = (col, w, a = 1) => {
      g.globalAlpha = a;
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.stroke();
      g.globalAlpha = 1;
    };
    const runs = (colOf, w, only = null) => {
      let col = null;
      g.lineWidth = w;
      for (let i = 1; i < pts.length; i++) {
        const q = colOf(pts[i][2]),
          keep = !only || only === q;
        if (q !== col || !keep) {
          if (col != null) g.stroke();
          col = null;
        }
        if (keep) {
          if (col == null) {
            col = q;
            g.strokeStyle = q;
            g.beginPath();
            g.moveTo(pts[i - 1][0], pts[i - 1][1]);
          }
          g.lineTo(pts[i][0], pts[i][1]);
        }
      }
      if (col != null) g.stroke();
    };
    const col = (i) => pedalCol(s, i);
    const scale = lineScale(S());
    if (style === 'pedal') {
      line(s.color, (far ? 10 : 13) * scale);
      line('#0b0f14', (far ? 7.5 : 10) * scale);
      runs(col, (far ? 5.5 : 7.5) * scale);
      runs(col, (far ? 7 : 10) * scale, PEDAL.brake);
    } else if (style === 'lap') line(s.color, (far ? 3.5 : 5) * scale);
    else {
      runs(col, (far ? 11 : 15) * scale, PEDAL.brake);
      line(s.color, (far ? 3.5 : 5) * scale);
    }
    if (style !== 'lap')
      for (let i = 2; i < pts.length; i++)
        if (col(pts[i][2]) === PEDAL.brake && col(pts[i - 1][2]) !== PEDAL.brake && col(pts[i - 2][2]) !== PEDAL.brake) {
          const a = pts[i - 1],
            b = pts[i],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            nx = (-(b[1] - a[1]) / l) * 10,
            ny = ((b[0] - a[0]) / l) * 10;
          g.strokeStyle = '#fff';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(a[0] - nx, a[1] - ny);
          g.lineTo(a[0] + nx, a[1] + ny);
          g.stroke();
        }
  }

  function brakeGlow(g, u, v, ang, size) {
    const L = Math.min(34, size),
      x = u - Math.cos(ang) * L * 0.55,
      y = v - Math.sin(ang) * L * 0.55,
      r = Math.max(10, L * 0.55);
    g.fillStyle = PEDAL.brake;
    g.globalAlpha = 0.3;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.globalAlpha = 0.55;
    g.beginPath();
    g.arc(x, y, r * 0.55, 0, 7);
    g.fill();
    g.globalAlpha = 1;
  }

  const trailLegend = (style) =>
    '<div class="legend">' +
    (style === 'pedal'
      ? [
          [PEDAL.full, 'Full throttle'],
          [PEDAL.part, 'Part throttle'],
          [PEDAL.coast, 'Coasting'],
          [PEDAL.brake, 'Braking'],
        ]
      : style === 'brake'
        ? [[PEDAL.brake, 'Braking (red band)']]
        : []
    )
      .concat([
        [NOSCOL, 'Nitrous'],
        ['#cfd8dc', 'Tire smoke'],
        ['#ffb020', 'Numbered key moment'],
      ])
      .map(([c, n]) => '<span><i style="background:' + c + '"></i>' + n + '</span>')
      .join('') +
    '</div>';

  function gearText(s, i) {
    return !s.c.gear ? '–' : s.c.gear[i] < 0 ? 'R' : s.c.gear[i] === 0 ? 'N' : s.c.gear[i];
  }

  /** The ground of the whole-track camera, and the little map of the others. */
  const ground = new StillLayer();
  const smallMap = new StillLayer();

  /** The lines a lap starts and a run ends at. */
  function startAndFinish(g: CanvasRenderingContext2D, R: Segment, P: (x: number, y: number) => [number, number]): void {
    for (const [d, txt] of [
      [0, 'START'],
      [len(), isCircuit() ? '' : 'FINISH'],
    ] as [number, string][]) {
      if (!txt) continue;
      const { left, right } = road.edgesAt(Math.min(d, R.d[R.n - 1])),
        a = P(...left),
        b = P(...right);
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.setLineDash([5, 5]);
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
      g.setLineDash([]);
      // on opposite sides, as a run can end where it began
      const [u, v] = d ? a : b;
      text(g, txt, u + 5, v - 5, 11, TH().fg, 700);
    }
  }

  function drawRace(
    g: CanvasRenderingContext2D,
    X: number,
    Y: number,
    W: number,
    H: number,
    list: Segment[],
    t: number,
    o: ReplayFrameOptions = {},
  ): number[] {
    const R = deps.ref ? deps.ref() : null;
    const lead = list.find((q) => q.key === o.leader) || list[0];
    const offs: Record<string, number> = o.off && typeof o.off === 'object' ? o.off : {};
    const timeOf = (s) => Math.max(0, Math.min(t + (offs[s.key] || 0), s.t[s.n - 1]));
    const me = carAt(lead, timeOf(lead));
    const cars = list.map((s) => {
      if (o.sync !== 'spot' || s === lead) return { s, ...carAt(s, timeOf(s)) };
      const tt = at(s, s.t, me.d);
      return { s, ...carAt(s, tt == null ? s.t[s.n - 1] : tt) };
    });
    const roadLaps = [...new Set<Segment>([...list, ...(o.valid || []).slice(0, 6)])],
      pts = (o.pts || road.linePoints(lead, 0, len(), 3)) as BandPoint[];
    const mode = o.cam || 'track',
      zm = o.zoomMul || 1;
    let k,
      cx,
      cy,
      rot = 0,
      ox = X + W / 2,
      oy = Y + H / 2;
    const fitK = (a, b) => {
      const xs = a.map((p) => p[0]),
        ys = a.map((p) => p[1]),
        X1 = amax(xs),
        X0 = amin(xs),
        Y1 = amax(ys),
        Y0 = amin(ys),
        w = X1 - X0,
        h = Y1 - Y0;
      cx = (X1 + X0) / 2;
      cy = (Y1 + Y0) / 2;
      return Math.min((W - b) / (w || 1), (H - b) / (h || 1));
    };
    if (mode === 'follow' || mode === 'chase') {
      k = (Math.min(W, H) / 150) * zm;
      cx = me.x;
      cy = me.y;
      if (mode === 'chase') {
        const px = lead.c.pos_x,
          py = lead.c.pos_y,
          a = Math.max(0, me.i - 30),
          b = Math.min(lead.n - 1, me.i + 40);
        rot = -Math.PI / 2 - Math.atan2(-(py[b] - py[a]), px[b] - px[a]);
        oy = Y + H * 0.66;
      }
    } else if (mode === 'battle') {
      k = Math.min(Math.min(W, H) / 90, fitK(cars.map((c) => [c.x, c.y]), 170)) * zm;
    } else {
      k = fitK(pts, 56) * zm;
      ox += o.px || 0;
      oy += o.py || 0;
    }
    if (mode !== 'track') ({ k, cx, cy, rot } = glide(o, { k, cx, cy, rot, follow: mode !== 'battle' }));
    const cr = Math.cos(rot),
      sr = Math.sin(rot),
      fc = o.focus && cars.find((c) => c.s.key === o.focus.key);
    if (fc) {
      const w = o.focus.w,
        u = (fc.x - cx) * k,
        v = -(fc.y - cy) * k,
        px = ox + u * cr - v * sr,
        py = oy + u * sr + v * cr;
      const kt = Math.max(k * 1.35, Math.min(W, H) / 130),
        k1 = k * Math.pow(kt / k, w),
        du = px + (X + W / 2 - px) * w - ox,
        dv = py + (Y + H / 2 - py) * w - oy;
      k = k1;
      cx = fc.x - (du * cr + dv * sr) / k;
      cy = fc.y + (-du * sr + dv * cr) / k;
    }
    const P = (x: number, y: number): [number, number] => {
      const u = (x - cx) * k,
        v = -(y - cy) * k;
      return [ox + u * cr - v * sr, oy + u * sr + v * cr];
    };
    g.save();
    g.beginPath();
    g.rect(X, Y, W, H);
    g.clip();
    // the road holds the trail's own line; the braking glow around it may spill over the edge
    const band = road.roadBand(idealLine?.among(roadLaps) ?? roadLaps, 0, len(), 5),
      lineWidth = 2.5 * lineScale(S());
    const streets = road.streets();
    const paintGround = (g: CanvasRenderingContext2D): void => {
      road.roadDraw(g, band, P, k, lineWidth, undefined, [X, Y, W, H], { bands: streets, paper: o.paper ?? TH().card });
      if (R) {
        road.barriersDraw(g, P, 0, len());
        if (isCircuit()) road.sectorLines(g, P, text, sectorCuts(), 0, len());
        road.directionArrow(g, P, Math.min(len() * 0.03, 60) + 12, Math.max(7, Math.min(12, road.ROAD_M * k * 0.6)));
        if (idealLine?.isShown()) idealLine.draw(g, P, 0, len());
        startAndFinish(g, R, P);
      }
    };
    // the camera on the whole track stands still, so the ground does too
    if (mode === 'track' && !fc)
      ground.draw(g, [X, Y, W, H], [k, cx, cy, ox, oy, band, streets, lineWidth, o.paper ?? TH().card, R, len(), isCircuit(), sectorCuts()?.join() ?? '', road.barriersShown(), idealLine?.isShown() ? idealLine.line() : null, ...road.looks()], paintGround);
    else paintGround(g);
    if (o.focus && o.focus.m) {
      const m = o.focus.m;
      g.globalAlpha = 0.34 * o.focus.w;
      g.strokeStyle = '#ffb020';
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.lineWidth = Math.max(14, road.ROAD_M * k);
      const a = m.a ?? m.sa ?? 0,
        b = m.b ?? m.sb ?? len();
      road.strokePath(
        g,
        road.linePoints(R, a, b, 4).map((p) => P(p[0], p[1])),
      );
      g.stroke();
      g.globalAlpha = 1;
    }
    g.lineCap = g.lineJoin = 'round';
    for (const c of cars) drawTrail(g, c, P, o.trail || 'brake', mode === 'track' && !o.focus);
    drawEffects(g, cars, P, k, mode === 'track' ? 4 : 2.5);
    const size = Math.max(mode === 'track' ? 21 : 24, 4.5 * k),
      placed: Placed[] = [];
    for (const c of [...cars].sort((a, b) => (a.s === lead ? 1 : 0) - (b.s === lead ? 1 : 0))) {
      const [u, v] = P(c.x, c.y),
        [u2, v2] = P(c.x + c.hx, c.y + c.hy),
        ang = Math.atan2(v2 - v, u2 - u);
      if (nosAt(c.s, c.i)) drawNos(g, u, v, ang, Math.min(34, size), t);
      if (c.s.c.brake?.[c.i] > pedalOn()) brakeGlow(g, u, v, ang, size);
      if (o.focus && c.s.key === o.focus.key) {
        g.strokeStyle = '#ffb020';
        g.lineWidth = 2.5;
        g.globalAlpha = o.focus.w;
        g.beginPath();
        g.arc(u, v, Math.min(34, size) * 0.95 + 3 * Math.sin(t * 9), 0, 7);
        g.stroke();
        g.globalAlpha = 1;
      }
      drawCar(g, u, v, ang, size, c.s, c.i);
      placed.push({ c, u, v });
      o.hit?.push({ key: c.s.key, x: u - 14, y: v - 14, w: 28, h: 28 });
    }
    const pins = o.marks
      ? clusterMarks(
          o.marks.map((m) => {
            const d = m.f ?? (m.a != null && m.b != null ? (m.a + m.b) / 2 : 0),
              r = road.refFrame(d),
              [u, v] = P(r.x, r.y);
            return { x: u, y: v, m };
          }),
          20,
        )
      : [];
    for (const c of pins) {
      g.strokeStyle = '#ffb020';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(c.x, c.y);
      g.lineTo(c.x, c.y - 14);
      g.stroke();
      drawMarkPin(g, text, TH().bg, c.x, c.y - 23, c.list.map((q) => q.m));
    }
    const taken = placed.map((q) => [q.u - 10, q.v - 10, 20, 20]);
    for (const c of pins) taken.push([c.x - 12, c.y - 36, 24, 24]);
    if (o.minimap && mode !== 'track' && W > 420) taken.push([X + W - 158, Y + 8, 150, 130]);
    if (o.board && list.length > 1) tower(g, X, Y, W, H, cars, lead, me, o, taken);
    if (o.dash) dashboard(g, X, Y, W, H, lead, me.i, taken);
    if (o.tags || o.names) carTags(g, X, Y, W, H, placed, lead, o, taken);
    if (o.offRoad) offRoadLabels(g, [X, Y, W, H], placed, taken);
    if (o.minimap && mode !== 'track' && W > 420 && R) {
      const mw = 150,
        mh = 130,
        mx = X + W - mw - 8,
        my = Y + 8;
      const xs = pts.map((p) => p[0]),
        ys = pts.map((p) => p[1]);
      const a = amin(xs),
        b = amax(xs),
        c = amin(ys),
        d = amax(ys),
        M = (x: number, y: number): [number, number] => [mx + mw / 2 + (x - (a + b) / 2) * Math.min((mw - 20) / (b - a || 1), (mh - 20) / (d - c || 1)), my + mh / 2 - (y - (c + d) / 2) * Math.min((mw - 20) / (b - a || 1), (mh - 20) / (d - c || 1))];
      smallMap.draw(g, [mx, my, mw, mh], [pts, TH().card, TH().dim], (g) => {
        g.lineCap = g.lineJoin = 'round';
        g.globalAlpha = 0.88;
        g.fillStyle = TH().card;
        g.fillRect(mx, my, mw, mh);
        g.globalAlpha = 1;
        g.strokeStyle = TH().dim;
        g.lineWidth = 2;
        road.strokePath(g, pts.map((p) => M(p[0], p[1])));
        g.stroke();
      });
      for (const c of cars) {
        g.fillStyle = c.s.color;
        g.beginPath();
        g.arc(...M(c.x, c.y), 4, 0, 7);
        g.fill();
      }
    }
    let banner = o.caption;
    if (!banner && o.splits && list.length > 1 && o.sync !== 'spot') {
      const limits = sectorCuts(),
        // the section the car is in, counted from 1 at its start
        n = limits ? limits.filter((cut) => cut > 0 && cut <= me.d).length : Math.floor(me.d / S().section),
        b = limits ? (limits[n] ?? 0) : n * S().section,
        when = at(lead, lead.t, b);
      if (n > 0 && when != null && me.t - when < 2 && me.t >= when) {
        const other = list
          .filter((s) => s !== lead)
          .map((s) => ({ s, t: at(s, s.t, b) }))
          .filter((q) => q.t != null)
          .sort((a, b) => a.t - b.t)[0];
        if (other) {
          const off: Record<string, number> = o.off && typeof o.off === 'object' ? o.off : {},
            v = when - (off[lead.key] || 0) - (other.t - (off[other.s.key] || 0));
          banner = 'Split ' + n + ': ' + label(lead).slice(0, 18) + ' ' + (v <= 0 ? 'ahead by ' : 'behind by ') + Math.abs(v).toFixed(2) + ' s';
        }
      }
    }
    if (banner) {
      g.font = '700 15px BBX,system-ui,sans-serif';
      const w = g.measureText(banner).width + 28,
        by = o.dash ? Y + 10 : Y + H - 44;
      g.fillStyle = '#ffb020';
      g.fillRect(X + W / 2 - w / 2, by, w, 28);
      text(g, banner, X + W / 2, by + 19, 15, '#111', 700, 'center');
    }
    g.restore();
    return cars.map((c) => c.i);
  }

  return {
    drawRace,
    drawCar,
    drawNos,
    brakeGlow,
    pedalBars,
    carTags,
    offRoadLabels,
    dashboard,
    trailLegend,
    tireLegend,
    pedalCol,
    PEDAL,
  };
}
