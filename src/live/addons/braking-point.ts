// BRAKING POINT: the live overlay's corner guide. It follows the lap you
// race against and tells you what that lap did next at each corner, counted down as you
// get there (on straights it stays quiet):
//   BRAKE     the brake held (lit for as long as that lap held it), with the speed it slowed to
//   TAP       a quick touch of the brake
//   HANDBRAKE the handbrake alone (with the foot brake too, BRAKE or TAP says "+ handbrake")
//   LIFT      off the gas without braking
//   THROTTLE  back on the gas after one of those
//   NOS       instead of THROTTLE, where that lap also hit the nitrous on the way out
//
// It only uses the game's own feed. It lives in the separate live telemetry module and
// plugs in through the same add-on API any add-on would use.
// It draws through window.SLPTuningUtils_NFSU2Live.addPart (live/addons.ts) and reads the
// lap raced against from the delta times API (read().on). A stored point there is
// [x, y, time, brake on, km/h, least throttle %, most brake %, most handbrake %, nitrous on]; laps saved
// before 3.0.6 have only the first five, and give BRAKE and TAP but no LIFT or THROTTLE
// (their handbrake counts as a brake).
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import type { LiveAddonApi } from '../addons';
import type { BrakingOptions } from '../types';
type DeltaPoint = number[];

/** One cue along the lap raced against: what it did (kind), from point i to point end,
 * the lowest speed in and just after it (to), and for how long (hold, seconds). */
export interface Cue { kind: 'brake' | 'tap' | 'hand' | 'lift' | 'throttle' | 'nos'; i: number; end: number; hold: number; to: number; hand?: boolean }

// --- what the lap raced against did ------------------------------------------
const TAP = 0.4;        // seconds: a brake shorter than this is a tap
const GAP = 0.2;        // seconds: a brake let go for less than this is still one brake
const LIFT = 0.25;      // seconds off the gas, without braking, to count as a lift
const LAUNCH = 40;      // km/h: a lap from the grid counts from this speed (the launch is no corner)
const CORNER = 25;      // degrees the lap turns around a cue for it to be a corner
// the foot brake or the handbrake (laps from before the handbrake was kept have only the brake)
const footOn = (p) => (p.length > 6 ? p[6] > 20 : Boolean(p[3]));
const handOn = (p) => p.length > 7 && p[7] > 20;
const brakeOn = (p) => footOn(p) || handOn(p);
const offGas = (p) => p.length > 5 && p[5] < 50;
const onGas = (p) => p.length > 5 && p[5] >= 80;

// The lap as a list of cues, in order along it: { kind, i (first point), end (last
// point), to (lowest km/h in it and just after), hold (seconds) }.
const cache: WeakMap<DeltaPoint[], Cue[]> = new WeakMap();
export function cuesOf(pts: DeltaPoint[]): Cue[] {
  if (cache.has(pts)) return cache.get(pts);
  const out = [];
  const n = pts.length;
  const lowAfter = (i, secs) => { let low = pts[i][4]; for (let k = i; k < n && pts[k][2] - pts[i][2] < secs; k++) low = Math.min(low, pts[k][4]); return low; };
  let i = 0;
  while (i < n && pts[i][4] < LAUNCH) i++;
  while (i < n) {
    if (brakeOn(pts[i])) {
      // one brake: on until it is let go for longer than GAP
      let end = i;
      for (let k = i + 1; k < n; k++) {
        if (brakeOn(pts[k])) { end = k; continue; }
        if (pts[k][2] - pts[end][2] > GAP) break;
      }
      // held until the next point (where it was found let go)
      const hold = pts[Math.min(n - 1, end + 1)][2] - pts[i][2];
      // which brake: the handbrake alone is its own cue (HANDBRAKE); with the foot brake
      // too it is a BRAKE (or TAP) that also says "+ handbrake"
      let foot = false, hand = false;
      for (let k = i; k <= end; k++) { if (footOn(pts[k])) foot = true; if (handOn(pts[k])) hand = true; }
      const kind = foot ? (hold < TAP ? 'tap' : 'brake') : 'hand';
      out.push({ kind, hand: foot && hand, i, end, hold, to: lowAfter(i, hold + 1.5) });
      i = end + 1;
      continue;
    }
    if (offGas(pts[i]) && i > 0 && onGas(pts[i - 1])) {
      // off the gas without a brake: a lift (unless a brake follows at once: then that brake is the cue)
      let end = i;
      while (end + 1 < n && offGas(pts[end + 1]) && !brakeOn(pts[end + 1])) end++;
      const hold = pts[Math.min(n - 1, end + 1)][2] - pts[i][2];
      const braking = end + 1 < n && brakeOn(pts[end + 1]);
      if (hold >= LIFT && !braking) out.push({ kind: 'lift', i, end, hold, to: lowAfter(i, hold + 1) });
      i = end + 1;
      continue;
    }
    i++;
  }
  // Corners only: a cue counts where that lap turned (from a second before it to three
  // seconds after it ended), so a lift, a dab of the brake or a throttle blip on a
  // straight (traffic, a missed shift) is no cue.
  const heading = (k) => { const a = pts[Math.max(0, k - 2)], b = pts[Math.min(n - 1, k + 2)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  function turned(i0, ta, tb) {
    let a = i0, b = i0;
    while (a > 0 && pts[a - 1][2] >= ta) a--;
    while (b < n - 1 && pts[b + 1][2] <= tb) b++;
    let sum = 0, h = heading(a);
    for (let k = a + 4; k <= b; k += 4) {
      const h2 = heading(k);
      let d = h2 - h;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      sum += Math.abs(d);
      h = h2;
    }
    return (sum * 180) / Math.PI;
  }
  const corner = (c) => turned(c.i, pts[c.i][2] - 1, pts[c.end][2] + 3) >= CORNER;
  const kept = out.filter(corner);
  // back on the gas after each brake, tap or lift (the first point with the gas down again)
  const all = [];
  kept.forEach((c, k) => {
    all.push(c);
    const until = k + 1 < kept.length ? kept[k + 1].i : n;
    for (let j = c.end + 1; j < until && pts[j][2] - pts[c.end][2] < 4; j++) {
      if (onGas(pts[j])) {
        // NOS instead of THROTTLE when that lap hit the nitrous on the way out (within 1.5 s)
        let nos = false;
        for (let q = j; q < n && pts[q][2] - pts[j][2] <= 1.5; q++) if (pts[q].length > 8 && pts[q][8] > 0) { nos = true; break; }
        all.push({ kind: nos ? 'nos' : 'throttle', i: j, end: j, hold: 0.6, to: pts[j][4] });
        break;
      }
    }
  });
  cache.set(pts, all);
  return all;
}


export function installBrakingPoint(api?: LiveAddonApi, hostOpts?: BrakingOptions): void {

  const live = api ?? window.SLPTuningUtils_NFSU2Live;
  if (!live || !live.addPart) return;

  const KEY = 'nfsu2-blackbox-braking';
  const opts = { lead: 3, lift: true, throttle: true };
  try {
    // (the site's page storage: each value checked)
    const kept = JSON.parse(settingsStorage.getItem(KEY)) || {};
    if (typeof kept.lead === 'number' && kept.lead >= 1 && kept.lead <= 6) opts.lead = kept.lead;
    if (typeof kept.lift === 'boolean') opts.lift = kept.lift;
    if (typeof kept.throttle === 'boolean') opts.throttle = kept.throttle;
  } catch (_) { /* defaults */ }
  // The overlay used to keep this setting itself.
  try { const old = JSON.parse(settingsStorage.getItem('nfsu2-blackbox-live')) || {}; if (typeof old.lead === 'number' && old.lead >= 1 && old.lead <= 6 && !settingsStorage.getItem(KEY)) opts.lead = old.lead; } catch (_) { /* none */ }
  if (hostOpts) {
    if (typeof hostOpts.lead === 'number' && hostOpts.lead >= 1 && hostOpts.lead <= 6) opts.lead = hostOpts.lead;
    if (typeof hostOpts.lift === 'boolean') opts.lift = hostOpts.lift;
    if (typeof hostOpts.throttle === 'boolean') opts.throttle = hostOpts.throttle;
  }
  const save = () => { try { settingsStorage.setItem(KEY, JSON.stringify(opts)); } catch (_) { /* session only */ } };

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const wanted = (c) => (c.kind === 'lift' ? opts.lift !== false : c.kind === 'throttle' || c.kind === 'nos' ? opts.throttle !== false : true);
  // Now: the cue the car is in (that lap was braking here…), or the next one ahead:
  // how far, and how long at this speed.
  const shown = { all: null, want: '', list: [] };
  function cueOf(d) {
    if (!d || d.status !== 'ok' || !d.on) return null;
    const { pts, i, f, step, speed } = d.on;
    // (the cues kept for this lap and these settings: made once, not every frame)
    const all = cuesOf(pts);
    const want = `${opts.lift !== false}|${opts.throttle !== false}`;
    if (shown.all !== all || shown.want !== want) { shown.all = all; shown.want = want; shown.list = all.filter(wanted); }
    const list = shown.list;
    const at = pts[Math.min(pts.length - 1, i + 1)];
    const t = pts[i][2] + f * ((at[2] - pts[i][2]) || 0);
    // in it: a brake or a lift for as long as that lap held it, a throttle cue for a moment
    const inside = list.find((c) => i >= c.i && (c.kind === 'throttle' || c.kind === 'nos' ? t - pts[c.i][2] < c.hold : i <= c.end));
    if (inside) return { now: true, kind: inside.kind, hand: inside.hand, to: inside.to, hold: inside.hold };
    const next = list.find((c) => c.i > i);
    if (!next) return null;
    let metres = 0;
    for (let k = i; k < next.i; k++) metres += dist(pts[k], pts[k + 1]);
    metres = Math.max(0, metres - f * step);
    return { now: false, kind: next.kind, hand: next.hand, metres, seconds: metres / Math.max(5, speed), to: next.to, hold: next.hold };
  }

  const WORD = { brake: 'BRAKE', tap: 'TAP', hand: 'HANDBRAKE', lift: 'LIFT', throttle: 'THROTTLE', nos: 'NOS' };
  // The same colours in every theme (a theme's own "go" can be cyan, orange or white, which
  // would read as another cue), deep enough for white words; LIFT's yellow takes dark words.
  const CUE = { brake: '#dc2626', tap: '#ea580c', hand: '#c026d3', lift: '#facc15', throttle: '#16a34a', nos: '#2563eb' };
  const colourOf = (kind) => CUE[kind] || CUE.brake;
  const inkOn = (kind) => (kind === 'lift' ? '#141414' : '#fff');
  // under the word: "→ 85 km/h · 1.2 s" (THROTTLE: back on the gas)
  const detail = (u, c) => (c.kind === 'throttle' ? 'back on the gas' : c.kind === 'nos' ? 'gas and nitrous' : `${c.hand ? '+ handbrake · ' : ''}→ ${u.kmhShown(c.to)} ${u.unitText()}${c.kind === 'brake' || c.kind === 'hand' ? ` · ${c.hold.toFixed(1)} s` : ''}`);
  const soon = (c) => !c.now && c.seconds <= opts.lead;
  // just before the point the cue lights, as if it were there
  const lit = (c) => c.now || c.seconds < 0.3;

  // Words on a lit cue: plain, without the dark edge other text has (it would smear on a bright box).
  function plain(u, t, x, y, size, color, align = 'left') {
    const g = u.g;
    // (the kit gives the theme as a function)
    const th = u.theme;
    g.font = th === 'claude' ? `700 ${size + 1}px Georgia, "Iowan Old Style", serif` : `${th === 'min' || th === 'digi' ? '' : 'italic '}800 ${size + 1}px BBXG, 'Arial Narrow', sans-serif`;
    g.fillStyle = color;
    g.textAlign = align || 'left';
    g.fillText(t, x, y);
  }

  const LABEL = 'CORNER GUIDE';
  const idle = (d) => (d.status === 'roam' || d.stretch ? 'laps only' : d.status === 'ok' ? 'nothing ahead' : 'needs a lap to race');
  live.addPart({
    id: 'cue',
    name: 'Braking point (corner guide)',
    after: 'delta',
    racesOnly: true,
    height: 38,
    // a lit cue fills the whole part: the free layout keeps its whole box (no trimming)
    fullBox: true,
    // shown once there is a lap to race against (left out before that, instead of a "–")
    ready: (d) => !d.stretch && (d.status === 'ok' || d.status === 'off'),
    styles: [
      { id: 'lamps', label: 'Text and lamps', height: 38 },
      { id: 'big', label: 'Big countdown', height: 50 },
      { id: 'bar', label: 'Slim bar', height: 24 },
    ],
    draw(u, m, W) {
      const d = u.best();
      const c = cueOf(d);
      const { g, C, text } = u;
      const label = u.label || text;
      // nothing ahead: blank (a hint only while the overlay is being arranged)
      if (!c && !(u.arranging && u.arranging())) return;
      if (!c || (!c.now && !soon(c))) {
        label(LABEL, 8, 14, 9, C.soft);
        text(c ? `${WORD[c.kind]} in ${Math.round(c.metres)} m` : idle(d), W - 8, 14, 8, C.soft, 'right');
        g.fillStyle = C.track;
        g.fillRect(8, 24, W - 16, 9);
        return;
      }
      if (lit(c)) {
        g.fillStyle = colourOf(c.kind);
        g.fillRect(4, 3, W - 8, 32);
        plain(u, WORD[c.kind], 12, 26, 17, inkOn(c.kind));
        plain(u, detail(u, c), W - 12, 25, 10, inkOn(c.kind), 'right');
        return;
      }
      const close = c.seconds < 1.2;
      const col = colourOf(c.kind);
      text(`${WORD[c.kind]}${u.bare && u.bare() ? ' ' : ' in '}${Math.round(c.metres)} m`, 8, 16, 11, close ? col : C.fg, 'left', 800);
      text(detail(u, c), W - 8, 16, 9, C.soft, 'right');
      // The bar empties as the point arrives, in three lamps.
      for (let k = 0; k < 3; k++) {
        const on = c.seconds > (opts.lead * k) / 3;
        g.fillStyle = on ? (close ? col : C.cool) : C.track;
        g.fillRect(8 + k * ((W - 16) / 3), 24, (W - 16) / 3 - 4, 9);
      }
    },
    alt: {
      big(u, m, W) {
        const d = u.best();
        const c = cueOf(d);
        const { g, C, text } = u;
        const label = u.label || text;
        if (!c && !(u.arranging && u.arranging())) return;
        if (!c || (!c.now && !soon(c))) {
          label(LABEL, 10, 16, 9, C.soft);
          if (!c) text(idle(d), 10, 40, 11, C.soft);
          else text(`${WORD[c.kind]} ${Math.round(c.metres)} m`, W - 10, 40, 20, C.soft, 'right', 800);
          return;
        }
        if (lit(c)) {
          g.fillStyle = colourOf(c.kind);
          g.fillRect(4, 3, W - 8, 44);
          plain(u, WORD[c.kind], 12, 35, 23, inkOn(c.kind));
          plain(u, detail(u, c), W - 12, 34, 11, inkOn(c.kind), 'right');
          return;
        }
        if (!(u.bare && u.bare())) text(`${WORD[c.kind]} IN`, 10, 16, 9, C.soft, 'left', 800);
        text(`${Math.round(c.metres)} m`, 10, 43, 24, c.seconds < 1.2 ? colourOf(c.kind) : C.fg, 'left', 800);
        text(detail(u, c), W - 10, 43, 11, C.soft, 'right', 800);
      },
      bar(u, m, W) {
        const d = u.best();
        const c = cueOf(d);
        const { g, C, text } = u;
        const label = u.label || text;
        if (!c && !(u.arranging && u.arranging())) return;
        if (!c) { label('GUIDE', 8, 15, 7, C.soft); text(idle(d), W - 8, 15, 7, C.soft, 'right'); return; }
        const active = c.now || soon(c);
        text(active ? WORD[c.kind] : 'GUIDE', 8, 15, 7, active ? colourOf(c.kind) : C.soft, 'left', 800);
        g.fillStyle = C.track;
        g.fillRect(74, 8, W - 82, 8);
        if (!active) return;
        g.fillStyle = colourOf(c.kind);
        g.fillRect(74, 8, lit(c) ? W - 82 : (W - 82) * (1 - u.clamp(c.seconds / opts.lead)), 8);
      },
    },
    section: `<details class="bxl-sec" data-sec="braking"><summary>Braking point</summary>
      <label>Show it <input type="number" class="bxm-spin" data-bplead min="1" max="6" step="1" value="3"> s ahead</label>
      <label><input type="checkbox" data-bplift> LIFT: off the gas without braking</label>
      <label><input type="checkbox" data-bpthr> THROTTLE / NOS: back on the gas (NOS where that lap hit the nitrous)</label>
      <div class="bxm-note">A corner guide from the lap you race against (see Delta times), for corners only (a lift or a dab of the brake on a straight is left out): <b>BRAKE</b> where that lap braked, lit for as long as it held the brake, with the speed it slowed to; <b>TAP</b> for a quick touch of the brake; <b>HANDBRAKE</b> where it pulled the handbrake alone (with the brake too, BRAKE says + handbrake); <b>LIFT</b> where it came off the gas without braking; <b>THROTTLE</b> where it got back on the gas (<b>NOS</b> where that lap also hit the nitrous). Each is counted down as you get there. On a lap or a canyon run, not on single streets. Laps saved before 3.0.6 give BRAKE and TAP only.</div></details>`,
    input(el) {
      if ('bplead' in el.dataset) {
        const lead = Math.round(Number(el.value));
        if (!Number.isFinite(lead) || lead < 1) return true;
        opts.lead = Math.min(6, Math.max(1, lead));
      }
      else if ('bplift' in el.dataset) opts.lift = el.checked;
      else if ('bpthr' in el.dataset) opts.throttle = el.checked;
      else return false;
      save();
      return true;
    },
    refresh(menu) {
      const el = menu.querySelector('[data-bplead]'); if (el) el.value = String(opts.lead);
      const a = menu.querySelector('[data-bplift]'); if (a) a.checked = opts.lift !== false;
      const b = menu.querySelector('[data-bpthr]'); if (b) b.checked = opts.throttle !== false;
    },
  });
}
