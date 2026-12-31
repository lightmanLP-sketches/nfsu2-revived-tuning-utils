// The corner close-up's interactive canvas: road band, widened lines, markers,
// cars playing through the corner, zoom/pan and the controls under it.
// All drawing primitives come from replay.ts / road.ts; this module owns only
// the stage's view state and DOM interaction.
import type { Action, AtQuery, CanvasFit, CanvasText, DetailQuery, LabelText, NumberText, Projector, Sel, SpeedText, StateFlag, UnitText, View, WorldPoint } from '../contracts';
import type { Corner, Segment, ThemePalette } from '../model';
import type { createReplayGraphics } from '../replay';
import type { createRoad } from '../replay/road';
import type { IdealLine } from '../replay/ideal-line';
import type { CornerGeometry } from '../analysis/corner-geometry';
import { lineScale, lineWidthSelect } from '../display/line-width';
import { bindRateSlider, rateSliderHtml } from '../ui/rate-slider';
import { panForCanvasZoom, type ZoomPoint } from '../replay/zoom';
import { bindPlayerOptions, markerKeyHtml, playerOptions, playerOptionsHtml } from './corner-options';
import { Labels } from './labels';
import { drawTightestPoints } from './tightest';

type ReplayGfx = ReturnType<typeof createReplayGraphics>;
type Road = ReturnType<typeof createRoad>;
interface CornerViewState {
  c: number;
  zoom: number;
  px: number;
  py: number;
  mult: number;
  solo: string | null;
  /** the lap the camera follows */
  follow: string | null;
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
  idealLine: IdealLine;
  cornerGeometry: CornerGeometry;
  /** the game's sector limits when those are the sections in use */
  sectorCuts: () => number[] | null;
  /** the car tags and the dashboard, drawn as in Replay */
  replay: () => Pick<ReplayGfx, 'carTags' | 'offRoadLabels' | 'dashboard'>;
};

/** slow motion runs this close to the slowest point */
const NEAR_APEX_M = 25;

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
  const { idealLine } = deps;
  const { fit, text, projector, refPoints, label, spd, unit, num, detail, at, keep, render, getTorn } = deps;
  const indexAt = (s: Segment, t: number): number => {
    let lo = 0, hi = s.n - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (s.t[m] < t) lo = m + 1; else hi = m; }
    return lo;
  };
  const cview: CornerViewState = { c: -1, zoom: 1, px: 0, py: 0, mult: 1, solo: null, follow: null, t: 0, playing: false, last: 0, autoplay: false };

  const TH = (): ThemePalette => deps.getTheme?.() || ({ fg: '#fff', dim: '#bbb' } as ThemePalette);
  const pedalOn = () => Math.max(0.015, sel.S.pedalOn / 100);
  const fullAt = () => Math.min(0.999, sel.S.fullAt / 100);
  const hasTires = (list: Segment[]): boolean => list.some((s) => s.c.wheel_slip_long_0);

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
      lineWidthSelect(S) +
      '<label>Lines show <select data-lines><option value="car"' + (S.clines === 'car' ? ' selected' : '') + '>Car colour, braking marked</option><option value="pedal"' + (S.clines === 'pedal' ? ' selected' : '') + '>Throttle and brake</option></select></label>' +
      idealLine.checkbox() +
      getRoad().barriersTick() +
      '</div>' +
      '<div class="stagewrap"><canvas style="cursor:grab;touch-action:none"></canvas><div class="zoomfloat"><button data-z="1.4" title="Zoom in">+</button><button data-z="0.714" title="Zoom out">−</button><button data-z="0" title="Fit the corner">Fit</button></div></div>' +
      '<div class="row"><button class="primary" data-go style="min-width:74px">Play</button><button data-st="-1" title="Back a step">◀</button><button data-st="1" title="On a step">▶</button><input type="range" data-t min="0" step="0.02" style="flex:1;min-width:120px" aria-label="Position through the corner"><b data-clock></b>' +
      rateSliderHtml('cornerrate', S.cspeed, 'Corner') +
      '<label><input type="checkbox" data-loop' + (S.cloop ? ' checked' : '') + '> Loop</label>' +
      '<label title="' + (tires ? 'Each wheel in the colour of what its tire is doing' : 'These laps were recorded without tire data') + '"><input type="checkbox" data-tires' + (S.tyres ? ' checked' : '') + (tires ? '' : ' disabled') + '> Tires on the cars' + (tires ? '' : ' (no tire data)') + '</label></div>' +
      '<div class="legend"><span><i style="background:' + PEDAL().brake + '"></i>Braking</span><span data-pk><i style="background:' + PEDAL().full + '"></i>Full throttle</span><span data-pk><i style="background:' + PEDAL().part + '"></i>Part throttle</span><span data-pk><i style="background:' + PEDAL().coast + '"></i>Coasting</span>' +
      (tireLegend ? tireLegend() : '') +
      '</div>' +
      '<div class="row dim cpleg">' + markerKeyHtml() + (idealLine.isShown() ? '<span>┅ ideal line (generated)</span>' : '') + '<span>scroll to zoom, drag to move</span></div>' +
      playerOptionsHtml(S, list, cview.follow) +
      getRoad().roadNote(cview.mult) +
      idealLine.note() +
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
    if (cview.follow && !list.some((s) => s.key === cview.follow)) cview.follow = null;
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

    /** Follow: the camera keeps that car in the middle. */
    const followCar = (cars, fitP: ReturnType<Projector>, W: number, H: number): void => {
      const i = list.findIndex((s) => s.key === cview.follow);
      const p = cars[i] && getRoad().linePoints(list[i], cars[i].x, cars[i].x, 1, cview.mult)[0];
      if (!p) return;
      const [u, v] = fitP(p[0], p[1]);
      cview.px = -(u - W / 2) * cview.zoom;
      cview.py = -(v - H / 2) * cview.zoom;
    };
    const draw = () => {
      const H = Math.max(300, Math.min(640, Math.round((globalThis.innerHeight || 900) * 0.66)));
      const [g, W] = fit(cv, H);
      const lines = list.map((s) => getRoad().linePoints(s, a, b, 2, cview.mult));
      const flat = lines.flat();
      const fitP = projector(flat.length ? flat : refPoints(), 0, 0, W, H, 46);
      const o = fitP(0, 0), k = (fitP(1, 0)[0] - o[0]) * cview.zoom;
      const options = playerOptions(S);
      const scale = lineScale(S);
      /** where each car is now; all enter the corner at the same moment */
      const cars = list.map((s, i) => {
        if (t0[i] == null) return null;
        const n = indexAt(s, Math.min(s.t[s.n - 1], t0[i] + cview.t));
        return { n, x: Math.min(b, s.x[n]) };
      });
      followCar(cars, fitP, W, H);
      const P = (x: number, y: number): [number, number] => {
        const [u, v] = fitP(x, y);
        return [(u - W / 2) * cview.zoom + W / 2 + cview.px, (v - H / 2) * cview.zoom + H / 2 + cview.py];
      };
      const roadLaps = [...new Set([...sel.VALID.slice(0, 10), ...list])];
      const [from, to] = [Math.max(0, a - 40), Math.min(sel.LEN, b + 40)];
      // identical lines are nudged apart by a few pixels, so the road has to hold the outermost
      const nudgeStep = (S.clines === 'pedal' ? 12 : 5) * scale;
      const widestLine = 2.25 * scale + ((list.length - 1) / 2) * nudgeStep;
      // spread apart, only the lines on the screen have to fit: others would widen the road for nothing
      const roadLines = idealLine.among(cview.mult > 1 && getRoad().gameRoad() ? list : roadLaps);
      getRoad().roadDraw(g, getRoad().roadBand(roadLines, from, to, 3, cview.mult), P, k, widestLine);
      getRoad().barriersDraw(g, P, from, to, cview.mult, 3.5, roadLines);
      if (options.sectorLines) getRoad().sectorLines(g, P, text, deps.sectorCuts(), from, to, cview.mult, 0, roadLines);
      if (options.directionArrow) getRoad().directionArrow(g, P, Math.max(0, a - 28), 9);
      if (idealLine.isShown()) idealLine.draw(g, P, from, to, cview.mult);
      const labels = new Labels(W, H, TH().bg, [
        ...(options.cornerPanels ? [[8, 8, 208, 34 * list.length] as const] : []),
        // the zoom buttons over the picture, and the scale bar
        [W - 130, 0, 130, 46], [0, H - 40, 120, 40],
      ]);
      const order = [...list.keys()].sort(
        (i: number, j: number) => Number(list[i].key === cview.solo) - Number(list[j].key === cview.solo),
      );
      const nudge = (i, x) => {
        const r = getRoad().refFrame(x), d = (i - (list.length - 1) / 2) * nudgeStep;
        return [r.nx * d, -r.ny * d];
      };
      const S_ = (i, p) => {
        const [u, v] = P(p[0], p[1]), [du, dv] = nudge(i, p[2]);
        return [u + du, v + dv];
      };
      for (const i of order) {
        const s = list[i];
        const reached = options.linesDrawn === 'driven' ? (cars[i]?.x ?? -1) : Infinity;
        const l = lines[i].filter((p) => p[2] <= reached + 0.01);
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
          getRoad().strokePath(g, path); g.strokeStyle = s.color; g.lineWidth = 11 * scale; g.stroke();
          g.beginPath(); path.forEach((p, j) => j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.strokeStyle = '#0b0f14'; g.lineWidth = 8 * scale; g.stroke();
          for (const c_ of [PEDAL().coast, PEDAL().part, PEDAL().full, PEDAL().brake]) bands(c_, c_, (c_ === PEDAL().brake ? 8 : 6) * scale);
        } else {
          if (!dim) bands(PEDAL().brake, PEDAL().brake, 14 * scale);
          g.beginPath(); path.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = (dim ? 3 : 7.5) * scale; g.stroke();
          g.strokeStyle = s.color; g.lineWidth = (dim ? 2 : 4.5) * scale; g.stroke();
        }
        if (!dim) {
          const d = detail(s, c.a, c.b);
          if (d) {
            const mark = (x, shape, txt) => {
              if (x == null || x > reached) return;
              const p = l.find((q) => q[2] >= x);
              if (!p) return;
              const [u, v] = S_(i, p);
              g.fillStyle = s.color; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath();
              if (shape === 'sq') g.rect(u - 5, v - 5, 10, 10);
              else if (shape === 'tri') { g.moveTo(u, v - 7); g.lineTo(u + 7, v + 5); g.lineTo(u - 7, v + 5); g.closePath(); }
              else g.arc(u, v, 6, 0, 7);
              g.fill(); g.stroke();
              labels.keepClear([u - 7, v - 7, 14, 14]);
              if (txt && (cview.solo === s.key || list.length <= 2)) labels.add({ text: txt, x: u, y: v, colour: TH().fg, size: 13, rank: shape === 'o' ? 0 : 2 });
            };
            if (options.brakeMarks) mark(d.brake, 'sq', 'brake');
            if (options.slowestPoint) mark(d.apex, 'o', num(spd(d.min), 0) + ' ' + unit());
            if (options.throttleMarks) mark(d.full, 'tri', 'throttle');
          }
        }
        g.globalAlpha = 1;
      }
      // (drawn after the lines, so no line covers them)
      if (options.tightestPoints)
        drawTightestPoints(g, deps.cornerGeometry.tightest(c), {
          road: getRoad(), P, mult: cview.mult, lines: roadLines, colour: TH().accent, labels,
        });
      const now: { s: Segment; n: number }[] = [];
      const placed: { c: { s: Segment; i: number }; u: number; v: number }[] = [];
      list.forEach((s, i) => {
        const car = cars[i];
        if (!car) return;
        const { n, x } = car;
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
        placed.push({ c: { s, i: n }, u, v });
        labels.keepClear([u - size / 2, v - size / 2, size, size]);
      });
      /** boxes taken on the canvas, [x, y, width, height], so tags keep clear of them */
      const taken = placed.map(({ u, v }) => [u - 10, v - 10, 20, 20]);
      /* what each car is doing right now, top left */
      if (options.cornerPanels) now.forEach(({ s, n }, r) => {
        const y = 8 + r * 34, w = 236;
        taken.push([8, y, w, 31]);
        panelBox(g, 8, y, w, 31, 0.9);
        g.fillStyle = s.color; g.fillRect(8, y, 4, 31);
        const fg = TH().fg;
        text(g, fitText(g, label(s), 82, '600 12px BBX,system-ui,sans-serif'), 18, y + 13, 12, fg, 600);
        text(g, num(spd(s.kmh[n]), 0) + ' ' + unit(), 18, y + 27, 13, fg, 800);
        pedalBars(g, 106, y + 3, 25, s, n, 9);
        const brk = s.c.brake?.[n] > pedalOn(), th = s.c.throttle?.[n];
        g.fillStyle = pedalCol(s, n); g.fillRect(134, y + 7, 102, 17);
        text(g, brk ? 'BRAKE' : th >= fullAt() ? 'FULL GAS' : th > pedalOn() ? 'PART GAS' : 'COAST', 185, y + 20, 12, brk ? '#fff' : '#08110c', 800, 'center');
      });
      const focus = now.find(({ s }) => s.key === (cview.follow || cview.solo)) ?? now[0];
      if (options.rivalDash && focus) deps.replay().dashboard(g, 0, 0, W, H, focus.s, focus.n, taken);
      if (options.carTags && focus) deps.replay().carTags(g, 0, 0, W, H, placed, focus.s, { names: list.length <= 6 }, taken);
      if (options.offRoadLabels) deps.replay().offRoadLabels(g, [0, 0, W, H], placed, taken);
      /* scale bar */
      const m_ = [5, 10, 20, 50, 100].find((mm) => mm * k > 50) || 100;
      g.strokeStyle = TH().fg; g.lineWidth = 2; g.beginPath(); g.moveTo(14, H - 14); g.lineTo(14 + m_ * k, H - 14); g.stroke();
      text(g, m_ + ' m', 14, H - 20, 11, TH().dim);
      const arrow = options.directionArrow ? getRoad().linePoints(sel.REF, a, a + 12, 6) : [];
      if (arrow.length > 1) { const [u, v] = P(arrow[0][0], arrow[0][1]); labels.add({ text: 'entry →', x: u, y: v, colour: TH().fg, size: 13, rank: 1 }); }
      labels.draw(g);
      scrub.value = String(cview.t);
      clockEl.textContent = Math.min(dur, cview.t).toFixed(2) + ' s';
      go.textContent = cview.playing ? 'Pause' : 'Play';
    };
    /** Slow motion while the followed, highlighted or first car is near its slowest point. */
    const slowFactor = (): number => {
      if (!playerOptions(S).slowMotion) return 1;
      const i = Math.max(0, list.findIndex((s) => s.key === (cview.follow || cview.solo)));
      const apex = list[i] && t0[i] != null ? detail(list[i], c.a, c.b)?.apex : null;
      if (apex == null) return 1;
      const x = list[i].x[indexAt(list[i], Math.min(list[i].t[list[i].n - 1], (t0[i] as number) + cview.t))];
      return Math.abs(x - apex) < NEAR_APEX_M ? S.slowrate : 1;
    };
    const step = (now) => {
      if (!cview.playing || !cv.isConnected || getTorn()) { cview.playing = false; return; }
      cview.t += Math.max(0, now - cview.last) / 1000 * S.cspeed * slowFactor();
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
    bindRateSlider(box, 'cornerrate', (rate) => { S.cspeed = rate; keep(); });
    const freeCamera = (): void => {
      if (!cview.follow) return;
      cview.follow = null;
      const camera = box.querySelector<HTMLSelectElement>('[data-follow]');
      if (camera) camera.value = '';
    };
    bindPlayerOptions(box, {
      settings: () => sel.S, keep, draw: () => draw(), render,
      follow: (key) => {
        cview.follow = key;
        if (!key) cview.px = cview.py = 0;
      },
    });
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
    const zoomBy = (f, anchor?: ZoomPoint) => {
      if (!f) { cview.zoom = 1; cview.px = cview.py = 0; freeCamera(); }
      else {
        const z = Math.max(0.6, Math.min(12, cview.zoom * f)), r = z / cview.zoom;
        if (anchor) {
          const size = { width: cv.clientWidth, height: cv.clientHeight };
          const pan = panForCanvasZoom({ x: cview.px, y: cview.py }, size, anchor, r);
          cview.px = pan.x;
          cview.py = pan.y;
        } else {
          cview.px *= r;
          cview.py *= r;
        }
        cview.zoom = z;
      }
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
    cv.onwheel = (e) => {
      e.preventDefault();
      const box = cv.getBoundingClientRect();
      zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    let drag: [number, number] | null = null;
    cv.onpointerdown = (e) => { freeCamera(); drag = [e.clientX - cview.px, e.clientY - cview.py]; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = (e) => { if (drag) { cview.px = e.clientX - drag[0]; cview.py = e.clientY - drag[1]; draw(); } };
    cv.onpointerup = cv.onpointercancel = () => (drag = null);
    if (cview.autoplay) { cview.autoplay = false; cview.t = 0; cview.playing = true; cview.last = performance.now(); requestAnimationFrame(step); }
    draw();
  }

  return { markup, attach, state: cview };
}
