// @ts-nocheck
// The drawing kit every part draws with (live/parts/*.ts): text with a readable edge,
// bars, the minimap ring, the units of speed, what each tire is doing, and the overlay's
// current canvas (g), colours (C) and settings. One object for the whole overlay; the
// values that change (g, C, the history...) are read through it at draw time.

import { revsOf } from './engine';
import { deltaApi } from '../common/page-api';

export const HISTORY_MS = 8000;
/** what a tire is doing, by colour (slip is good: a tire working at its best) */
export const TIRE = { spin: '#ef4444', lock: '#3b82f6', slide: '#f97316', slip: '#22c55e' };

export function createKit(ctx) {
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const at = (path, index) => num(path && path[index]);

  // A part's own heading or legend (DELTA, TIRES, THR...): left out when 'Values only' is ticked.
  function label(...args) { if (!ctx.state.bare) text(...args); }
  function text(t, x, y, size, color, align, weight) {
    const g = ctx.g;
    const state = ctx.state;
    // Small labels get a floor, and every label a dark edge: it has to read
    // over a bright road with the background turned see-through.
    const th = ctx.theme();
    const thin = th === 'min' || th === 'digi';
    const claude = th === 'claude';
    g.font = claude
      // CLAUDE: upright, numbers in a book serif, labels in the plain face.
      ? `${(weight || 600) >= 700 ? 700 : 500} ${size <= 10 ? Math.max(11, size + 2) : size + 1}px ${size >= 13 ? 'Georgia, "Iowan Old Style", serif' : "BBXG, 'Arial Narrow', sans-serif"}`
      : `${thin ? '' : 'italic '}${(weight || 600) >= 700 ? (thin ? 600 : 800) : 500} ${size <= 10 ? Math.max(11, size + 2) : size + 1}px BBXG, 'Arial Narrow', sans-serif`;
    g.fillStyle = color || ctx.C.fg;
    g.textAlign = align || 'left';
    g.lineJoin = 'round';
    g.lineWidth = 2.5;
    const edge = state.outline === 'strong' ? 4.5 : state.outline === 'off' ? 0 : thin ? 2 : 2.5;
    if (edge) {
      g.strokeStyle = state.outline === 'strong' ? '#000' : thin ? 'rgba(0,0,0,.45)' : 'rgba(0,0,0,.8)';
      g.lineWidth = edge;
      g.strokeText(t, x, y);
    }
    g.fillText(t, x, y);
  }
  function bar(x, y, w, h, value, color) {
    const g = ctx.g;
    g.fillStyle = ctx.C.track;
    g.fillRect(x, y, w, h);
    g.fillStyle = color;
    g.fillRect(x, y, w * clamp(value), h);
  }
  // The rev bands from the car's own torque curve and gearing (engine.ts): the power band
  // from peak torque, "shift now" from just before the best upshift for this gear, and
  // the real limit (the limiter, not the game's red line, which it revs past).
  const revs = (m) => revsOf(m, ctx.carInfo);
  const redline = (m) => revs(m).limit;
  /** 0 below the power band, 1 in it, 2 at "shift now" */
  const revZone = (m) => { const r = num(m.rpm), b = revs(m); return r >= b.shift - b.limit * 0.03 ? 2 : r >= b.peak ? 1 : 0; };
  const AMBER = '#f59e0b';
  const lapClock = (s) => { if (!(s > 0)) return '–'; const c = Math.round(s * 100); return `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, '0')}`; };

  // Double silver ring with four notches, like the in-game map's frame.
  function mapRing(cx, cy, r) {
    const g = ctx.g;
    g.strokeStyle = ctx.C.ring;
    g.lineWidth = 3;
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
    g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, r - 4, 0, 7); g.stroke();
    g.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7)); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke();
    }
  }

  // The delta times (delta/DeltaRuntime.ts): the lap raced against and how far ahead or behind.
  // Read at most once per car message / settings change, not once per drawn part per frame.
  let bestMessage: unknown = null;
  let bestVersion = -1;
  let bestValue: any = null;
  const best = () => {
    const version = ctx.deltaVersion || 0;
    if (bestValue && bestMessage === ctx.message && bestVersion === version) return bestValue;
    bestMessage = ctx.message;
    bestVersion = version;
    bestValue = deltaApi().read();
    return bestValue;
  };

  // What one tire is doing: spinning (more wheel speed than road), locking (less),
  // sliding sideways, slipping a little (a tire working hard: good, so green), or gripping
  // (no colour); with a colour and how much (0..1). The same colours as the analyzer's
  // "Tires on the cars", whatever the theme.
  function tireState(m, wheel) {
    const l = at(m.wheels && m.wheels.slipLong, wheel);
    const s = Math.abs(at(m.wheels && m.wheels.slipLat, wheel));
    const amount = clamp(Math.max(s / 15, Math.abs(l) / 6));
    if (l > 1.5) return { word: 'SPIN', color: TIRE.spin, amount };
    if (l < -1.5) return { word: 'LOCK', color: TIRE.lock, amount };
    if (s > 12) return { word: 'SLIDE', color: TIRE.slide, amount };
    if (s > 6) return { word: 'slip', color: TIRE.slip, amount };
    return { word: '', color: '', amount };
  }

  // Speeds follow the game's Speedometer Units option (the car message's units).
  const mph = () => ctx.message && ctx.message.units === 'mph';
  const speedOf = (ms) => Math.round(num(ms) * (mph() ? 2.236936 : 3.6));
  const kmhShown = (kmh) => Math.round(mph() ? kmh / 1.609344 : kmh);
  const unitText = () => (mph() ? 'mph' : 'km/h');

  return {
    num, clamp, at, label, text, bar, redline, revs, revZone, AMBER, lapClock, mapRing, best, tireState, speedOf, kmhShown, unitText, HISTORY_MS,
    /** the built-in look the overlay wears ('ug', 'map', 'min', 'retro', 'digi', 'claude') */
    theme: () => ctx.theme(),
    /** the look picked for a part */
    styleOf: (id) => ctx.styleOf(id),
    get g() { return ctx.g; },
    get C() { return ctx.C; },
    get state() { return ctx.state; },
    get history() { return ctx.history; },
    get carInfo() { return ctx.carInfo; },
    get nosSeen() { return ctx.nosSeen; },
    /** the game's sector times (live/sector-splits.ts) */
    get sectors() { return ctx.sectors; },
    get arrangeUntil() { return ctx.arrangeUntil; },
  };
}
