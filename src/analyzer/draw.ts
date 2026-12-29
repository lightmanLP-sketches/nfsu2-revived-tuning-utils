// Canvas drawing shared by the screen, the PNG exports and the PDF pages.
// The palette (TH), the reference lap and the route length stay owned by
// app.ts, so everything here reads them through the accessors it was built with.
import { speaking } from '@nfsu2/common/i18n/canvas';
import { translator } from '@nfsu2/common/i18n/Translator';
import { amax, amin, km } from './format';
import { LOST } from './analysis/lost-ground';
import { cell, textCols } from './tables';
import type { AtQuery, CanvasFit, LabelText, Projector, SegmentQuery, SpeedText, UnitText, WorldPoint } from './contracts';
import type { CarEvent, Channel, NosBurst, ReplayMoment, Segment, TableModel, ThemePalette } from './model';
import type { createRoad } from './replay/road';
import type { MapFrame, MapView } from './ui/map-zoom';
import { ROAD, surfaceColour, surfaceName, surfaceUnder } from './display/surfaces';
import { type LegendItem, MapLegend } from './display/map-legend';
import { clusterMarks, drawMarkPin } from './display/pins';

/** Japanese, Chinese and Thai are written without spaces. */
const UNSPACED = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/;

export interface DrawSeries {
  color: string;
  dash?: number[];
  name?: string;
  f: (x: number) => number | null | undefined;
}

export interface MapDrawOptions {
  lap?: Segment | null;
  mode?: string;
  width?: number;
  other?: Segment | null;
  hits?: Segment[];
  cursor?: number | null;
  /** key moments to pin on the track */
  marks?: ReplayMoment[] | null;
  /** zoomed in: the part of the map in view */
  view?: MapView;
  /** leave the sector lines, the road and the direction out (small pictures) */
  plain?: boolean;
}

export function createDraw(deps: {
  document: Document;
  theme: () => ThemePalette;
  setTheme: (theme: ThemePalette) => void;
  accent: () => string;
  ref: () => Segment;
  len: () => number;
  circuit: () => boolean;
  /** which section a distance falls in, from 0 */
  sectionAt: (metres: number) => number;
  at: AtQuery;
  segment: SegmentQuery;
  events: (segment: Segment) => CarEvent[];
  isHard: (segment: Segment, event: CarEvent) => boolean;
  nosBursts: (segment: Segment) => NosBurst[];
  road: ReturnType<typeof createRoad>;
  /** the game's sector limits when those are the sections in use */
  sectorCuts: () => number[] | null;
  /** the line width setting as a factor */
  lineScale: () => number;
  /** the pedal settings: counted as pressed from, and as full from (0 to 1) */
  pedalOn: () => number;
  fullAt: () => number;
  spd: SpeedText;
  unit: UnitText;
  label: LabelText;
  sectionCount: () => number;
  pal: () => string[];
  palette?: (name: string) => ThemePalette;
}) {
  const { document, theme, setTheme, accent, ref, len, circuit, sectionAt, at, segment, events, isHard, nosBursts, road, sectorCuts, lineScale, pal, palette } =
    deps;
  const { pedalOn, fullAt, spd, unit, label, sectionCount } = deps;

  /** Build the palette for a theme name and install it. */
  function buildTheme(name: string): void {
    if (palette) {
      setTheme(palette(name));
      return;
    }
    const light = name === 'light';
    setTheme(
      light
        ? { bg: '#ffffff', card: '#ffffff', fg: '#171a21', dim: '#5d6472', line: '#dde0e7', track: '#c3c8d2', accent: accent() }
        : { bg: '#111215', card: '#1a1c21', fg: '#e9ebef', dim: '#949ba8', line: '#2d3038', track: '#454954', accent: accent() },
    );
  }
  function fit(cv: HTMLCanvasElement, h: number): [CanvasRenderingContext2D, number] {
    const d = Math.min(devicePixelRatio || 1, 2),
      w = cv.clientWidth || 600;
    const pixelWidth = Math.round(w * d),
      pixelHeight = Math.round(h * d);
    // Resizing the backing store clears the canvas and reallocates it; replay
    // redraws every frame at the same size, so only touch it when it changes.
    const g = speaking(cv.getContext('2d') as CanvasRenderingContext2D);
    // Every picture begins on a blank canvas with nothing set: line ends and dashes of the last one
    // must not show in this one. Older browsers only do that when the size is set.
    if (cv.width !== pixelWidth || cv.height !== pixelHeight || !g.reset) {
      cv.width = pixelWidth;
      cv.height = pixelHeight;
    } else g.reset();
    if (cv.style.height !== h + 'px') cv.style.height = h + 'px';
    g.setTransform(d, 0, 0, d, 0, 0);
    return [g, w];
  }
  function canvas(w: number, h: number, k = 1, bg?: string): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const c = document.createElement('canvas');
    c.width = w * k;
    c.height = h * k;
    const g = speaking(c.getContext('2d') as CanvasRenderingContext2D);
    g.scale(k, k);
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    return [c, g];
  }
  function text(
    g: CanvasRenderingContext2D,
    t: string,
    x: number,
    y: number,
    size: number,
    col?: string,
    weight?: number,
    align?: CanvasTextAlign,
  ): void {
    g.font = (weight >= 700 && !theme().upright ? 'italic ' : '') + (weight || 400) + ' ' + size + 'px BBX,system-ui,sans-serif';
    g.fillStyle = col || theme().fg;
    g.textAlign = align || 'left';
    g.fillText(t, x, y);
    g.textAlign = 'left';
  }
  const hue = (t: number): string => 'hsl(' + (230 - 230 * Math.max(0, Math.min(1, t))) + ',75%,55%)';

  /* line chart against distance. series: [{color,dash,f(x)}] */
  function drawLines(
    g: CanvasRenderingContext2D,
    X: number,
    Y: number,
    W: number,
    H: number,
    series: DrawSeries[],
    x0: number,
    x1: number,
    zero?: boolean,
  ): void {
    const L = 46,
      pw = W - L - 4,
      N = Math.max(2, Math.floor(pw));
    const data = series.map((s) => Array.from({ length: N }, (_, i) => s.f(x0 + ((x1 - x0) * i) / (N - 1))));
    let lo = Infinity,
      hi = -Infinity;
    for (const s of data)
      for (const v of s)
        if (v != null && isFinite(v)) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
    if (lo > hi) {
      lo = 0;
      hi = 1;
    }
    if (zero) {
      const m = Math.max(Math.abs(lo), Math.abs(hi), 0.1);
      lo = -m;
      hi = m;
    }
    if (hi - lo < 1e-6) hi = lo + 1;
    const py = (v: number): number => Y + H - 16 - ((v - lo) / (hi - lo)) * (H - 24);
    g.lineWidth = 1;
    g.strokeStyle = theme().line;
    g.lineCap = 'butt';
    for (const v of [lo, (lo + hi) / 2, hi]) {
      g.beginPath();
      g.moveTo(X + L, py(v));
      g.lineTo(X + W, py(v));
      g.stroke();
      text(g, hi - lo > 20 ? v.toFixed(0) : v.toFixed(2), X + 2, py(v) + 4, 11, theme().dim);
    }
    for (let i = 0; i <= 5; i++)
      text(
        g,
        km(x0 + ((x1 - x0) * i) / 5) + ' km',
        X + L + (pw * i) / 5,
        Y + H - 2,
        11,
        theme().dim,
        400,
        i === 5 ? 'right' : i ? 'center' : 'left',
      );
    data.forEach((s, k) => {
      if (series[k].name && (g as CanvasRenderingContext2D & { layer?: (name: string) => void }).layer)
        (g as CanvasRenderingContext2D & { layer: (name: string) => void }).layer(series[k].name as string);
      g.strokeStyle = series[k].color;
      g.lineWidth = 1.5;
      g.setLineDash(series[k].dash || []);
      g.beginPath();
      let pen = false;
      s.forEach((v, i) => {
        if (v == null) {
          pen = false;
          return;
        }
        const x = X + L + (pw * i) / (N - 1);
        pen ? g.lineTo(x, py(v)) : g.moveTo(x, py(v));
        pen = true;
      });
      g.stroke();
      if (series[k].name && (g as CanvasRenderingContext2D & { endLayer?: () => void }).endLayer)
        (g as CanvasRenderingContext2D & { endLayer: () => void }).endLayer();
    });
    g.setLineDash([]);
  }

  /* fit a set of world points into a box */
  const projector: Projector = (pts, X, Y, W, H, pad = 14) => {
    let a = 1e9,
      b = -1e9,
      c = 1e9,
      d = -1e9;
    for (const [x, y] of pts) {
      a = Math.min(a, x);
      b = Math.max(b, x);
      c = Math.min(c, y);
      d = Math.max(d, y);
    }
    const k = Math.min((W - 2 * pad) / (b - a || 1), (H - 2 * pad) / (d - c || 1));
    return (x, y) => [X + W / 2 + (x - (a + b) / 2) * k, Y + H / 2 - (y - (c + d) / 2) * k];
  };
  const refPoints = (): WorldPoint[] => {
    const p: WorldPoint[] = [];
    for (let i = 0; i < ref().n && ref().d[i] <= len(); i += 3)
      if (ref().offTrack?.[i] !== LOST) p.push([ref().c['pos_x'][i], ref().c['pos_y'][i], i]);
    return p;
  };
  const MODES = {
    speed: 'Speed',
    diff: 'Which lap is faster',
    pedal: 'Throttle and brake',
    gear: 'Gear',
    slip: 'Front tire slip',
    sect: 'Sections',
    nos: 'Nitrous',
    surface: 'Surface',
  };
  /** Map modes that need data only newer recordings carry. */
  const MODE_NEEDS: Record<string, string> = { surface: 'wheel_surface_0' };
  /** The sample of a lap nearest to a distance along the route. */
  const sampleAt = (lap: Segment, metres: number): number => {
    let low = 0,
      high = lap.n - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (lap.x[middle] < metres) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  /** The whole-track picture, or the part of it in view. */
  const mapProjection = (whole: ReturnType<Projector>, { centreX, centreY }: MapFrame, view?: MapView): ReturnType<Projector> =>
    !view || view.zoom <= 1
      ? whole
      : (x, y) => {
          const [u, v] = whole(x, y);
          return [centreX + (u - view.x) * view.zoom, centreY + (v - view.y) * view.zoom];
        };
  const legend = new MapLegend(text, theme, hue);
  const gearColour = (gear: number): string => (gear < 0 ? '#8b97ad' : gear === 0 ? '#9aa0a6' : pal()[(gear - 1) % pal().length]);
  const speedText = (kmh: number): string => String(Math.round(spd(kmh) ?? 0));

  /** What the colours of a map mode mean on this lap. */
  function modeLegend(mode: string, lap: Segment, other: Segment | null | undefined): LegendItem[] {
    switch (mode) {
      case 'speed': {
        const fastest = amax(lap.kmh);
        return [{ from: 'slow ' + speedText(Math.min(fastest, ...[amin(lap.kmh.filter((kmh) => kmh > 20))].filter(Number.isFinite))), to: speedText(fastest) + ' ' + unit() + ' fast' }];
      }
      case 'diff':
        return other
          ? [lap, other].map((each): LegendItem => ({ colour: each.color || theme().fg, label: label(each) + ' faster' })).concat({ colour: theme().track, label: 'level' })
          : [];
      case 'pedal':
        return [
          { colour: '#2fb574', label: 'full throttle' }, { colour: '#d8b93a', label: 'part throttle' },
          { colour: '#8b97ad', label: 'coasting' }, { colour: '#e5484d', label: 'braking (darker = harder)' },
        ];
      case 'gear':
        return [...new Set(lap.c.gear?.map((gear) => Math.round(Number(gear))) ?? [])].sort((a, b) => a - b)
          .map((gear) => ({ colour: gearColour(gear), label: gear < 0 ? 'reverse' : gear === 0 ? 'neutral' : 'gear ' + gear }));
      case 'slip':
        return [{ from: 'grips', to: 'front slides' }];
      case 'sect': {
        const colours = pal();
        return colours.slice(0, sectionCount()).map((colour, i) => ({ colour, label: 'S' + (i + 1) + (sectionCount() > colours.length + i ? ', S' + (i + 1 + colours.length) : '') }));
      }
      case 'nos':
        return [{ colour: '#ff4fd8', label: 'nitrous firing' }, { colour: theme().track, label: 'off' }, { colour: '#ff4fd8', mark: '1', label: 'burst number' }];
      case 'surface': {
        if (!lap.c.wheel_surface_0) return [];
        const seen = [...new Set(lap.kmh.map((_, i) => surfaceUnder(lap.c, i)))].sort((a, b) => Number(b === ROAD) - Number(a === ROAD));
        return seen.map((surface) => ({ colour: surface === ROAD ? theme().dim : surfaceColour(surface), label: surfaceName(surface) }));
      }
      default:
        return [];
    }
  }

  function legendOf(o: MapDrawOptions, mode: string, lap: Segment): LegendItem[] {
    if (o.plain) return [];
    return [
      ...modeLegend(mode, lap, o.other),
      ...(road.gameRoad() ? [{ colour: road.roadCols().edge, label: "the game's road" }] : []),
      ...(road.barriersShown() ? [{ colour: road.BARRIER_COLOUR, label: 'barrier' }] : []),
      ...(o.hits?.length ? [{ colour: theme().dim, mark: '×', label: 'hard hit (colour = lap)' }] : []),
      ...(o.marks?.length ? [{ colour: '#ffb020', mark: '1', label: 'key moment (click; 3× = three in one place)' }] : []),
    ];
  }

  /** Braking is darker the harder it is. */
  const pedalColour = (throttle: number, brake: number): string => {
    if (brake > pedalOn()) return 'hsl(358,75%,' + Math.round(75 - 30 * brake) + '%)';
    return throttle >= fullAt() ? '#2fb574' : throttle > pedalOn() ? '#d8b93a' : '#8b97ad';
  };

  /** The road under the lap, as wide as its line needs at this zoom, as in Replay. */
  function mapRoad(g: CanvasRenderingContext2D, P: ReturnType<Projector>, lineWidth: number): void {
    const [a, b] = [P(0, 0), P(16, 0)];
    const pixelsPerMetre = Math.hypot(b[0] - a[0], b[1] - a[1]) / 16;
    g.save();
    road.roadDraw(g, road.wholeTrack(), P, pixelsPerMetre, lineWidth / 2, lineWidth + 4);
    road.barriersDraw(g, P, 0, len(), 1, 2.5);
    g.restore();
  }
  function drawMap(g: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, o: MapDrawOptions = {}) {
    const A = o.lap || ref(),
      pts = refPoints(),
      outline = o.plain ? null : road.gameRoad(),
      mode = o.mode || 'speed',
      items = legendOf(o, mode, A),
      room = H - legend.heightFor(g, W, items),
      frame: MapFrame = { centreX: X + W / 2, centreY: Y + room / 2, width: W, height: room },
      P = mapProjection(projector(outline ? [...pts, ...outline.map(([x, y]): WorldPoint => [x, y, 0])] : pts, X, Y, W, room, 22), frame, o.view),
      lineWidth = (o.width || 5) * lineScale();
    const top = Math.max(...A.kmh),
      sm = A.slipF ? Math.max(...A.slipF) : 1;
    g.save();
    g.beginPath();
    g.rect(X, Y, W, room);
    g.clip();
    if (outline) mapRoad(g, P, lineWidth);
    g.lineWidth = lineWidth;
    g.lineCap = 'round';
    const n = pts.length;
    for (let k = 1; k < n; k++) {
      const i = pts[k][2],
        d = ref().d[i];
      let col = theme().track;
      const v = (a: Channel | number[]): number | null => (A === ref() ? Number(a[i]) : at(A, a, d));
      if (mode === 'speed') col = hue((v(A.kmh) || 0) / top);
      else if (mode === 'diff' && o.other) {
        // a local 120 m window, kept inside the clamp so both sides have real samples
        const w = (o.lap || ref()).win || { a: 0, b: len() },
          lo = Math.max(w.a, d - 60),
          hi = Math.min(w.b, d + 60);
        const a = lo < hi ? segment(o.lap || ref(), lo, hi) : null,
          b = lo < hi && o.other ? segment(o.other, lo, hi) : null;
        if (a && b) {
          const q = a.time - b.time;
          col = Math.abs(q) < 0.006 ? theme().track : q < 0 ? (o.lap || ref()).color || theme().fg : o.other?.color || theme().fg;
        }
      } else if (mode === 'pedal' && A.c.brake && A.c.throttle)
        col = pedalColour(v(A.c.throttle) ?? 0, v(A.c.brake) ?? 0);
      else if (mode === 'gear' && A.c.gear) col = gearColour(Math.round(v(A.c.gear) ?? 0));
      else if (mode === 'slip' && A.slipF) col = hue(((v(A.slipF) ?? 0) / sm) * 1.5);
      else if (mode === 'sect') col = pal()[sectionAt(d) % pal().length];
      else if (mode === 'surface' && A.c.wheel_surface_0) {
        const surface = surfaceUnder(A.c, sampleAt(A, d));
        col = surface === ROAD ? theme().dim : surfaceColour(surface);
      } else if (mode === 'nos' && A.c.nitrous_on) col = v(A.c.nitrous_on) > 0.5 ? '#ff4fd8' : theme().track;
      g.strokeStyle = col;
      g.beginPath();
      g.moveTo(...P(pts[k - 1][0], pts[k - 1][1]));
      g.lineTo(...P(pts[k][0], pts[k][1]));
      g.stroke();
    }
    if (!o.plain) {
      if (circuit()) road.sectorLines(g, P, text, sectorCuts(), 0, len(), 1, lineWidth + 6);
      road.directionArrow(g, P, Math.min(len() * 0.03, 60) + 12, 7);
    }
    const step = len() < 2500 ? 500 : 1000;
    for (let m = 0; m < len() - step * 0.3; m += step) {
      const i = Math.max(
          0,
          ref().d.findIndex((v) => v >= m),
        ),
        p = P(ref().c['pos_x'][i], ref().c['pos_y'][i]);
      const near = p[0] > X + W - (m ? 40 : 84);
      text(
        g,
        m ? m / 1000 + ' km' : circuit() ? 'Start / finish' : 'Start',
        p[0] + (near ? -7 : 7),
        p[1] - 7,
        11,
        theme().fg,
        600,
        near ? 'right' : 'left',
      );
    }
    for (const s of o.hits || [])
      for (const e of events(s).filter((e) => isHard(s, e))) {
        const p = P(s.c.pos_x[e.i], s.c.pos_y[e.i]);
        g.strokeStyle = s.color || theme().fg;
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(p[0] - 5, p[1] - 5);
        g.lineTo(p[0] + 5, p[1] + 5);
        g.moveTo(p[0] + 5, p[1] - 5);
        g.lineTo(p[0] - 5, p[1] + 5);
        g.stroke();
      }
    if (mode === 'nos')
      nosBursts(A).forEach((b, n) => {
        const p = P(A.c.pos_x[b.i], A.c.pos_y[b.i]);
        g.fillStyle = '#ff4fd8';
        g.beginPath();
        g.arc(p[0], p[1], 9, 0, 7);
        g.fill();
        text(g, String(n + 1), p[0], p[1] + 4, 11, '#111', 700, 'center');
      });
    const pins = clusterMarks((o.marks ?? []).map((moment) => {
      const middle = ((moment.a ?? 0) + (moment.b ?? 0)) / 2;
      const i = Math.max(0, ref().d.findIndex((metres) => metres >= middle));
      const [x, y] = P(ref().c.pos_x[i], ref().c.pos_y[i]);
      return { x, y, moment };
    }), 18).map(({ x, y, list }) => ({ x, y, moments: list.map(({ moment }) => moment) }));
    for (const { x, y, moments } of pins) drawMarkPin(g, text, theme().bg, x, y, moments);
    if (o.cursor != null) {
      let i = ref().d.findIndex((v) => v >= o.cursor);
      if (i < 0) i = ref().n - 1;
      const p = P(ref().c['pos_x'][i], ref().c['pos_y'][i]);
      g.beginPath();
      g.arc(p[0], p[1], 7, 0, 7);
      g.strokeStyle = theme().fg;
      g.lineWidth = 2;
      g.stroke();
    }
    g.restore();
    legend.draw(g, X, Y + room, W, items);
    return { P, pts, frame, pins };
  }
  /** Where a line may break: at spaces, and between the signs of scripts written without them. */
  const placesToBreak = (t: string): string[] => t.split(/(?<= )/).flatMap((word) =>
    (UNSPACED.test(word) && 'Segmenter' in Intl
      ? [...new Intl.Segmenter(translator.language, { granularity: 'word' }).segment(word)].reduce<string[]>((parts, { segment }) => {
        // a full stop or a closing bracket stays with the word before it
        if (parts.length && !/^[\p{L}\p{N}(「『（]/u.test(segment)) parts[parts.length - 1] += segment;
        else parts.push(segment);
        return parts;
      }, [])
      : [word]));
  function wrapText(g: CanvasRenderingContext2D, t: string, w: number): string[] {
    const out: string[] = [];
    let line = '';
    // translated as a whole: its lines are no messages
    for (const word of placesToBreak(translator.text(String(t)))) {
      const longer = line + word;
      if (g.measureText(longer.trimEnd()).width > w && line) {
        out.push(line.trimEnd());
        line = word;
      } else line = longer;
    }
    out.push(line.trimEnd());
    return out;
  }
  /* draws table rows [from,to) and returns the height used. Columns shrink to fit the width. */
  function tableLayout(g: CanvasRenderingContext2D, t: TableModel, W: number, size: number) {
    const rows = t.rows.map((r) => r.cells.map(cell));
    for (; ; size -= 0.5) {
      g.font = '600 ' + size + 'px system-ui,sans-serif';
      const widths = t.cols.map((c, j) => {
        const head = typeof c === 'object' ? c.t : c;
        let m = g.measureText(String(head)).width;
        for (const r of rows) if (r[j] && !r[j].wrap) m = Math.max(m, g.measureText(String(r[j].t)).width + (r[j].sw ? 14 : 0));
        return m + size * 1.4;
      });
      const wi = t.cols.findIndex((_c, j) => rows.some((r) => r[j]?.wrap));
      const total = widths.reduce((s, v, j) => s + (j === wi ? 0 : v), 0);
      if (wi >= 0) widths[wi] = Math.max(W - total, W * 0.25);
      const sum = widths.reduce((s, v) => s + v, 0);
      if (sum <= W + 1 || size <= 6) {
        const k = sum > W ? W / sum : Math.min(1.5, W / sum);
        return { widths: widths.map((v) => v * k), size, rows, wi };
      }
    }
  }
  function drawTable(
    g: CanvasRenderingContext2D,
    t: TableModel,
    X: number,
    Y: number,
    W: number,
    o: { size?: number; from?: number; maxY?: number; onRow?: (i: number, x: number, y: number, w: number, h: number) => void } = {},
  ) {
    const L = tableLayout(g, t, W, o.size || 13),
      { widths, size } = L,
      A = textCols(t),
      lh = size * 1.35,
      from = o.from || 0,
      maxY = o.maxY || 1e9;
    let y = Y;
    const head = () => {
      let x = X;
      t.cols.forEach((c, j) => {
        const left = A[j] || j === L.wi;
        text(
          g,
          typeof c === 'object' ? c.t : c,
          left ? x + (j ? 6 : 4) : x + widths[j] - 6,
          y + size + 3,
          size - 1,
          theme().dim,
          600,
          left ? 'left' : 'right',
        );
        x += widths[j];
      });
      y += lh + 8;
      g.fillStyle = theme().line;
      g.fillRect(
        X,
        y - 3,
        widths.reduce((s, v) => s + v, 0),
        1,
      );
    };
    head();
    let i = from;
    for (; i < L.rows.length; i++) {
      const r = L.rows[i];
      g.font = '400 ' + size + 'px system-ui,sans-serif';
      const lines = r.map((c, j) => (c.wrap ? wrapText(g, String(c.t), widths[j] - 12) : [String(c.t)])),
        h = Math.max(...lines.map((l) => l.length)) * lh + 7;
      if (y + h > maxY && i > from) break;
      o.onRow?.(
        i,
        X,
        y - 2,
        widths.reduce((s, v) => s + v, 0),
        h,
      );
      let x = X;
      r.forEach((c, j) => {
        if (c.bg) {
          g.fillStyle = c.bg;
          g.fillRect(x, y - 2, widths[j], h);
        }
        if (c.sw) {
          g.fillStyle = c.sw;
          g.beginPath();
          g.arc(x + 8, y + size * 0.62, 4, 0, 7);
          g.fill();
        }
        const col = c.best ? theme().accent : c.dim ? theme().dim : c.color || theme().fg;
        lines[j].forEach((s, n) =>
          text(
            g,
            s,
            c.wrap ? x + 6 : A[j] ? x + (c.sw ? 18 : j ? 6 : 4) : x + widths[j] - 6,
            y + size + n * lh,
            size,
            col,
            c.best ? 700 : 400,
            c.wrap || A[j] ? 'left' : 'right',
          ),
        );
        x += widths[j];
      });
      y += h;
      g.fillStyle = theme().line;
      g.fillRect(
        X,
        y - 3,
        widths.reduce((s, v) => s + v, 0),
        0.6,
      );
    }
    return { h: y - Y, next: i < L.rows.length ? i : null };
  }
  return {
    theme: buildTheme,
    fit,
    canvas,
    text,
    hue,
    drawLines,
    projector,
    refPoints,
    MODES,
    MODE_NEEDS,
    drawMap,
    wrapText,
    tableLayout,
    drawTable,
  };
}
