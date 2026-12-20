// The corner close-up's interactive canvas: road band, widened lines, markers,
// cars playing through the corner, zoom/pan and the controls under it.
// All drawing primitives come from replay.ts / road.ts; this module owns only
// the stage's view state and DOM interaction.
import type { Action, AtQuery, CanvasFit, CanvasText, DetailQuery, LabelText, NumberText, Projector, Sel, SpeedText, StateFlag, UnitText, View, WorldPoint } from '../contracts';
import type { Corner, Segment, ThemePalette } from '../model';
import type { createReplayGraphics } from '../replay';
import type { createRoad } from '../replay/road';

type ReplayGfx = ReturnType<typeof createReplayGraphics>;
type Road = ReturnType<typeof createRoad>;
interface CornerViewState {
  c: number;
  zoom: number;
  px: number;
  py: number;
  mult: number;
  solo: string | null;
  t: number;
  playing: boolean;
  last: number;
  autoplay: boolean;
}

type StageDeps = {
  sel: Sel;
  viewState: View;
  road: () => Road;
  PEDAL: () => ReplayGfx['PEDAL'];
  drawCar: () => ReplayGfx['drawCar'];
  drawNos: () => ReplayGfx['drawNos'];
  brakeGlow: () => ReplayGfx['brakeGlow'];
  pedalBars: () => ReplayGfx['pedalBars'];
  pedalCol: () => ReplayGfx['pedalCol'];
  tireLegend: () => string;
  fit: CanvasFit;
  text: CanvasText;
  projector: Projector;
  refPoints: () => WorldPoint[];
  label: LabelText;
  spd: SpeedText;
  unit: UnitText;
  num: NumberText;
  detail: DetailQuery;
  at: AtQuery;
  keep: Action;
  render: Action;
  getTorn: () => boolean;
  getTheme?: () => ThemePalette;
};

export function createCornerStage(deps: StageDeps) {
  const { sel, viewState } = deps;
  const getRoad = () => deps.road();
  const PEDAL = () => deps.PEDAL();
  const drawCar: ReplayGfx['drawCar'] = (...args) => deps.drawCar()(...args);
  const drawNos: ReplayGfx['drawNos'] = (...args) => deps.drawNos()(...args);
  const brakeGlow: ReplayGfx['brakeGlow'] = (...args) => deps.brakeGlow()(...args);
  const pedalBars: ReplayGfx['pedalBars'] = (...args) => deps.pedalBars()(...args);
  const pedalCol: ReplayGfx['pedalCol'] = (...args) => deps.pedalCol()(...args);
  const tireLegend = () => deps.tireLegend?.() || '';
  const { fit, text, projector, refPoints, label, spd, unit, num, detail, at, keep, render, getTorn } = deps;
  const indexAt = (s: Segment, t: number): number => {
    let lo = 0, hi = s.n - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s.t[m] < t) lo = m + 1; else hi = m; }
    return lo;
  };
  const CSPEEDS = [0.1, 0.25, 0.5, 0.75, 1, 2];
  const cview: CornerViewState = { c: -1, zoom: 1, px: 0, py: 0, mult: 2, solo: null, t: 0, playing: false, last: 0, autoplay: false };

  const TH = (): ThemePalette => deps.getTheme?.() || ({ fg: '#fff', dim: '#bbb' } as ThemePalette);
  const pedalOn = () => Math.max(0.015, sel.S.pedalOn / 100);
  const fullAt = () => Math.min(0.999, sel.S.fullAt / 100);
  const hasTires = (list: Segment[]): boolean => list.some((s) => s.c.wheel_slip_long_0);

  const haloText = (g, t, x, y, size, col, weight) => {
    g.strokeStyle = 'rgba(0,0,0,.72)';
    g.lineWidth = 4;
    g.strokeText(t, x, y);
    text(g, t, x, y, size, col, weight);
  };
  const fitText = (g, t, maxW, font) => {
    g.font = font;
    if (g.measureText(t).width <= maxW) return t;
    let out = t;
    while (out.length > 4 && g.measureText(out + '…').width > maxW) out = out.slice(0, -1);
    return out + '…';
  };
  const panelBox = (g, x, y, w, h, alpha) => {
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(7,10,14,.82)';
    if (g.roundRect) {
      g.beginPath();
      g.roundRect(x, y, w, h, 6);
      g.fill();
    } else g.fillRect(x, y, w, h);
    g.globalAlpha = 1;
  };

  function markup(list: Segment[]): string {
    const S = sel.S;
    const tires = hasTires(list);
    return (
      '<div class="card stage"><div class="row" style="margin-top:0">' +
      '<div class="seg" data-mult><span class="dim">Line difference</span>' +
      [[1, 'True size'], [2, '×2'], [4, '×4']]
        .map(([v, t]) => '<button data-v="' + v + '"' + (cview.mult === v ? ' class="on"' : '') + '>' + t + '</button>')
        .join('') +
      '</div>' +
      '<div class="seg" data-solo><span class="dim">Highlight</span><button data-key=""' + (!cview.solo ? ' class="on"' : '') + '>All</button>' +
      list
        .map(
          (s) =>
            '<button data-key="' + String(s.key).replace(/"/g, '&quot;') + '"' +
            (cview.solo === s.key ? ' class="on"' : '') +
            '><span class="sw" style="background:' + s.color + '"></span>' + deps.label(s).replace(/[<>&]/g, (x) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[x]) + '</button>',
        )
        .join('') +
      '</div>' +
      '<label>Lines show <select data-lines><option value="car"' + (S.clines === 'car' ? ' selected' : '') + '>Car colour, braking marked</option><option value="pedal"' + (S.clines === 'pedal' ? ' selected' : '') + '>Throttle and brake</option></select></label>' +
      '</div>' +
      '<div class="stagewrap"><canvas style="cursor:grab;touch-action:none"></canvas><div class="zoomfloat"><button data-z="1.4" title="Zoom in">+</button><button data-z="0.714" title="Zoom out">−</button><button data-z="0" title="Fit the corner">Fit</button></div></div>' +
      '<div class="row"><button class="primary" data-go style="min-width:74px">Play</button><button data-st="-1" title="Back a step">◀</button><button data-st="1" title="On a step">▶</button><input type="range" data-t min="0" step="0.02" style="flex:1;min-width:120px" aria-label="Position through the corner"><b data-clock></b>' +
      '<label>Speed <select data-speed>' + CSPEEDS.map((v) => '<option value="' + v + '"' + (v === S.cspeed ? ' selected' : '') + '>' + v + '×</option>').join('') + '</select></label>' +
      '<label><input type="checkbox" data-loop' + (S.cloop ? ' checked' : '') + '> Loop</label>' +
      '<label title="' + (tires ? 'Each wheel in the colour of what its tire is doing' : 'These laps were recorded without tire data') + '"><input type="checkbox" data-tires' + (S.tyres ? ' checked' : '') + (tires ? '' : ' disabled') + '> Tires on the cars' + (tires ? '' : ' (no tire data)') + '</label></div>' +
      '<div class="legend"><span><i style="background:' + PEDAL().brake + '"></i>Braking</span><span data-pk><i style="background:' + PEDAL().full + '"></i>Full throttle</span><span data-pk><i style="background:' + PEDAL().part + '"></i>Part throttle</span><span data-pk><i style="background:' + PEDAL().coast + '"></i>Coasting</span>' +
      (tireLegend ? tireLegend() : '') +
      '</div>' +
      '<div class="row dim">■ brake pressed &nbsp; ● slowest point &nbsp; ▲ back to full throttle &nbsp;·&nbsp; scroll to zoom, drag to move</div>' +
      getRoad().roadNote(cview.mult) +
      '</div>'
    );
  }

  function attach(box: HTMLElement, c: Corner, list: Segment[]): void {
    if (viewState.cornerAuto) {
      viewState.cornerAuto = false;
      cview.solo = null;
      cview.autoplay = true;
    }
    if (cview.c !== c.n) Object.assign(cview, { c: c.n, zoom: 1, px: 0, py: 0, t: 0, playing: false });
    if (cview.solo && !list.some((s) => s.key === cview.solo)) cview.solo = null;
    const S = sel.S;
    const cv = box.querySelector<HTMLCanvasElement>('canvas') as HTMLCanvasElement;
    const scrub = box.querySelector<HTMLInputElement>('[data-t]') as HTMLInputElement;
    const clockEl = box.querySelector<HTMLElement>('[data-clock]') as HTMLElement;
    const go = box.querySelector<HTMLButtonElement>('[data-go]') as HTMLButtonElement;
    const a = Math.max(0, c.a - 20), b = Math.min(sel.LEN, c.b + 20);
    const t0 = list.map((s) => at(s, s.t, a));
    const dur = Math.max(0.1, ...list.map((s, i) => {
      const tt = at(s, s.t, Math.min(b, s.x[s.n - 1]));
      return tt == null || t0[i] == null ? 0 : tt - t0[i];
    }));
    scrub.max = String(dur);

    const draw = () => {
      const H = Math.max(300, Math.min(640, Math.round((globalThis.innerHeight || 900) * 0.66)));
      const [g, W] = fit(cv, H);
      const lines = list.map((s) => getRoad().linePoints(s, a, b, 2, cview.mult));
      const flat = lines.flat();
      const fitP = projector(flat.length ? flat : refPoints(), 0, 0, W, H, 46);
      const o = fitP(0, 0), k = (fitP(1, 0)[0] - o[0]) * cview.zoom;
      const P = (x: number, y: number): [number, number] => {
        const [u, v] = fitP(x, y);
        return [(u - W / 2) * cview.zoom + W / 2 + cview.px, (v - H / 2) * cview.zoom + H / 2 + cview.py];
      };
      const roadLaps = [...new Set([...sel.VALID.slice(0, 10), ...list])];
      getRoad().roadDraw(g, getRoad().roadBand(roadLaps, Math.max(0, a - 40), Math.min(sel.LEN, b + 40), 3, cview.mult), P, k);
      const order = [...list.keys()].sort(
        (i: number, j: number) => Number(list[i].key === cview.solo) - Number(list[j].key === cview.solo),
      );
      const nudge = (i, x) => {
        const r = getRoad().refFrame(x), d = (i - (list.length - 1) / 2) * (S.clines === 'pedal' ? 12 : 5);
        return [r.nx * d, -r.ny * d];
      };
      const S_ = (i, p) => {
        const [u, v] = P(p[0], p[1]), [du, dv] = nudge(i, p[2]);
        return [u + du, v + dv];
      };
      for (const i of order) {
        const s = list[i], l = lines[i];
        if (l.length < 2) continue;
        const dim = cview.solo && s.key !== cview.solo;
        const path = l.map((p) => S_(i, p));
        g.globalAlpha = dim ? 0.22 : 1;
        g.lineJoin = g.lineCap = 'round';
        const idxOf = (x) => {
          let lo = 0, hi = s.n - 1;
          while (lo < hi) { const m = (lo + hi) >> 1; if (s.x[m] < x) lo = m + 1; else hi = m; }
          return lo;
        };
        const inputs = l.map((p) => pedalCol(s, idxOf(p[2])));
        const bands = (only, col, w) => {
          g.strokeStyle = col; g.lineWidth = w; g.beginPath();
          for (let j = 1; j < path.length; j++) if (inputs[j] === only) { g.moveTo(path[j - 1][0], path[j - 1][1]); g.lineTo(path[j][0], path[j][1]); }
          g.stroke();
        };
        if (S.clines === 'pedal' && !dim) {
          getRoad().strokePath(g, path); g.strokeStyle = s.color; g.lineWidth = 11; g.stroke();
          g.beginPath(); path.forEach((p, j) => j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = '#0b0f14'; g.lineWidth = 8; g.stroke();
          for (const c_ of [PEDAL().coast, PEDAL().part, PEDAL().full, PEDAL().brake]) bands(c_, c_, c_ === PEDAL().brake ? 8 : 6);
        } else {
          if (!dim) bands(PEDAL().brake, PEDAL().brake, 14);
          g.beginPath(); path.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = dim ? 3 : 7.5; g.stroke();
          g.strokeStyle = s.color; g.lineWidth = dim ? 2 : 4.5; g.stroke();
        }
        if (!dim) {
          const d = detail(s, c.a, c.b);
          if (d) {
            const mark = (x, shape, txt) => {
              if (x == null) return;
              const p = l.find((q) => q[2] >= x);
              if (!p) return;
              const [u, v] = S_(i, p);
              g.fillStyle = s.color; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath();
              if (shape === 'sq') g.rect(u - 5, v - 5, 10, 10);
              else if (shape === 'tri') { g.moveTo(u, v - 7); g.lineTo(u + 7, v + 5); g.lineTo(u - 7, v + 5); g.closePath(); }
              else g.arc(u, v, 6, 0, 7);
              g.fill(); g.stroke();
              if (txt && (cview.solo === s.key || list.length <= 2)) haloText(g, txt, u + 12, v + 4 + i * 15, 13, TH().fg, 800);
            };
            mark(d.brake, 'sq', 'brake');
            mark(d.apex, 'o', num(spd(d.min), 0) + ' ' + unit());
            mark(d.full, 'tri', 'throttle');
          }
        }
        g.globalAlpha = 1;
      }
      /* the cars, all entering the corner at the same moment */
      const now: { s: Segment; n: number }[] = [];
      list.forEach((s, i) => {
        if (t0[i] == null) return;
        const q = Math.min(s.t[s.n - 1], t0[i] + cview.t);
        const n = indexAt(s, q);
        const x = Math.min(b, s.x[n]);
        const p = getRoad().linePoints(s, x, x, 1, cview.mult)[0];
        if (!p) return;
        const [u, v] = S_(i, p);
        const ahead = getRoad().linePoints(s, x + 3, x + 3, 1, cview.mult)[0];
        const ang = ahead ? Math.atan2(P(ahead[0], ahead[1])[1] - P(p[0], p[1])[1], P(ahead[0], ahead[1])[0] - P(p[0], p[1])[0]) : 0;
        const size = Math.max(24, 4.4 * k);
        g.globalAlpha = cview.solo && s.key !== cview.solo ? 0.35 : 1;
        if (s.c.nitrous_on?.[n] > 0.5) drawNos(g, u, v, ang, Math.min(34, size), cview.t);
        if (s.c.brake?.[n] > pedalOn()) brakeGlow(g, u, v, ang, size);
        drawCar(g, u, v, ang, size, s, n);
        g.globalAlpha = 1;
        now.push({ s, n });
      });
      /* what each car is doing right now, top left */
      now.forEach(({ s, n }, r) => {
        const y = 8 + r * 34, w = 208;
        panelBox(g, 8, y, w, 31, 0.9);
        g.fillStyle = s.color; g.fillRect(8, y, 4, 31);
        const fg = TH().fg;
        text(g, fitText(g, label(s), 82, '600 12px BBX,system-ui,sans-serif'), 18, y + 13, 12, fg, 600);
        text(g, num(spd(s.kmh[n]), 0) + ' ' + unit(), 18, y + 27, 13, fg, 800);
        pedalBars(g, 106, y + 3, 25, s, n, 9);
        const brk = s.c.brake?.[n] > pedalOn(), th = s.c.throttle?.[n];
        g.fillStyle = pedalCol(s, n); g.fillRect(134, y + 7, 74, 17);
        text(g, brk ? 'BRAKE' : th >= fullAt() ? 'FULL GAS' : th > pedalOn() ? 'PART GAS' : 'COAST', 171, y + 20, 12, brk ? '#fff' : '#08110c', 800, 'center');
      });
      /* scale bar */
      const m_ = [5, 10, 20, 50, 100].find((mm) => mm * k > 50) || 100;
      g.strokeStyle = TH().fg; g.lineWidth = 2; g.beginPath(); g.moveTo(14, H - 14); g.lineTo(14 + m_ * k, H - 14); g.stroke();
      text(g, m_ + ' m', 14, H - 20, 11, TH().dim);
      const arrow = getRoad().linePoints(sel.REF, a, a + 12, 6);
      if (arrow.length > 1) { const [u, v] = P(arrow[0][0], arrow[0][1]); haloText(g, 'entry →', u + 14, v + 24, 13, TH().fg, 800); }
      scrub.value = String(cview.t);
      clockEl.textContent = Math.min(dur, cview.t).toFixed(2) + ' s';
      go.textContent = cview.playing ? 'Pause' : 'Play';
    };
    const step = (now) => {
      if (!cview.playing || !cv.isConnected || getTorn()) { cview.playing = false; return; }
      cview.t += Math.max(0, now - cview.last) / 1000 * S.cspeed;
      cview.last = now;
      if (cview.t >= dur) {
        if (S.cloop && cview.t >= dur + 0.7 * S.cspeed) cview.t = 0;
        else if (!S.cloop) { cview.t = dur; cview.playing = false; }
      }
      draw();
      if (cview.playing) requestAnimationFrame(step);
    };
    go.onclick = (e) => {
      e.stopPropagation();
      cview.playing = !cview.playing;
      if (cview.playing) {
        if (cview.t >= dur) cview.t = 0;
        cview.last = performance.now();
        requestAnimationFrame(step);
      }
      draw();
    };
    box.querySelector<HTMLSelectElement>('[data-speed]')!.onchange = (e) => { e.stopPropagation(); S.cspeed = +(e.currentTarget as HTMLSelectElement).value; keep(); (e.currentTarget as HTMLSelectElement).blur(); };
    box.querySelector<HTMLInputElement>('[data-loop]')!.onchange = (e) => { e.stopPropagation(); S.cloop = (e.currentTarget as HTMLInputElement).checked; keep(); };
    box.querySelector<HTMLInputElement>('[data-tires]')!.onchange = (e) => {
      e.stopPropagation(); S.tyres = (e.currentTarget as HTMLInputElement).checked; keep();
      const k = box.querySelector<HTMLElement>('.tirekey');
      if (k) k.hidden = !S.tyres; else if (S.tyres) box.querySelector('.legend')?.insertAdjacentHTML('beforeend', tireLegend());
      draw();
    };
    box.querySelector<HTMLSelectElement>('[data-lines]')!.onchange = (e) => { e.stopPropagation(); S.clines = (e.currentTarget as HTMLSelectElement).value; keep(); pk(); draw(); };
    const pk = () => box.querySelectorAll<HTMLElement>('[data-pk]').forEach((q) => (q.hidden = S.clines !== 'pedal'));
    pk();
    box.querySelectorAll<HTMLButtonElement>('[data-st]').forEach((q) => (q.onclick = (ev) => { ev.stopPropagation(); cview.playing = false; cview.t = Math.max(0, Math.min(dur, cview.t + +q.dataset.st! * 0.05)); draw(); }));
    scrub.oninput = () => { cview.playing = false; cview.t = +scrub.value; draw(); };
    const zoomBy = (f) => {
      if (!f) { cview.zoom = 1; cview.px = cview.py = 0; }
      else { const z = Math.max(0.6, Math.min(12, cview.zoom * f)), r = z / cview.zoom; cview.zoom = z; cview.px *= r; cview.py *= r; }
      draw();
    };
    box.querySelectorAll<HTMLButtonElement>('[data-z]').forEach((e) => (e.onclick = (ev) => { ev.stopPropagation(); zoomBy(+e.dataset.z!); }));
    box.querySelectorAll<HTMLButtonElement>('[data-mult] button').forEach((e) => (e.onclick = (ev) => { ev.stopPropagation(); cview.mult = +e.dataset.v!; render(); }));
    box.querySelectorAll<HTMLButtonElement>('[data-solo] button').forEach((e) => (e.onclick = (ev) => {
      ev.stopPropagation();
      const key = e.dataset.key || '';
      cview.solo = key || null;
      box.querySelectorAll<HTMLButtonElement>('[data-solo] button').forEach((q) => q.classList.toggle('on', q === e));
      draw();
    }));
    cv.onwheel = (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2); };
    let drag: [number, number] | null = null;
    cv.onpointerdown = (e) => { drag = [e.clientX - cview.px, e.clientY - cview.py]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => { if (drag) { cview.px = e.clientX - drag[0]; cview.py = e.clientY - drag[1]; draw(); } };
    cv.onpointerup = cv.onpointercancel = () => (drag = null);
    if (cview.autoplay) { cview.autoplay = false; cview.t = 0; cview.playing = true; cview.last = performance.now(); requestAnimationFrame(step); }
    draw();
  }

  return { markup, attach, state: cview };
}
