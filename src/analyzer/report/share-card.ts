// The share card: a picture made to be posted. The time, the car, the track coloured by
// speed and the speed across the lap, in the analyzer's theme.
import { dateLanguage } from '@nfsu2/common/i18n/Translator';
import type { CanvasText, KmText, NumberText, Projector, SpeedText, TimeText, UnitText } from '../contracts';
import type { RouteGroup, Segment, SegmentStats, ThemePalette } from '../model';
import { CREDITS } from '../credits';
import { amax, amin } from '../format';
import { LOST } from '../analysis/lost-ground';

type ShareCardDeps = {
  canvas: (w: number, h: number, scale?: number, bg?: string) => [HTMLCanvasElement, CanvasRenderingContext2D];
  text: CanvasText;
  theme: () => ThemePalette;
  hue: (share: number) => string;
  projector: (...args: Parameters<Projector>) => ReturnType<Projector>;
  stats: (segment: Segment) => SegmentStats;
  /** the complete laps, and every lap */
  valid: () => Segment[];
  segs: () => Segment[];
  fastest: (list: Segment[]) => Segment | null;
  theoretical: (list: Segment[]) => number | null;
  circuit: () => boolean;
  len: () => number;
  km: KmText;
  curRoute: () => RouteGroup;
  num: NumberText;
  spd: SpeedText;
  unit: UnitText;
  fmtT: TimeText;
};

const WIDTH = 1200;
const HEIGHT = 675;
const MARGIN = 56;
const FAMILY = 'px BBX,system-ui,sans-serif';
const TRACK = { x: 640, y: 40, w: 520, h: 400, pad: 26 };
const SPEED = { x: MARGIN, y: 500, w: WIDTH - 2 * MARGIN, h: 104 };
const INK_ON_ACCENT = '#0b0f08';

export class ShareCard {
  private g!: CanvasRenderingContext2D;

  constructor(private readonly deps: ShareCardDeps) {}

  draw(lap: Segment): HTMLCanvasElement {
    const [picture, g] = this.deps.canvas(WIDTH, HEIGHT, 2, this.deps.theme().bg);
    this.g = g;
    this.background();
    this.header(lap);
    this.pills(lap);
    this.tiles(lap);
    this.track(lap);
    this.speedAcross(lap);
    this.footer(lap);
    return picture;
  }

  private get isLight(): boolean {
    return this.deps.theme().bg === '#ffffff';
  }

  private background(): void {
    const { g } = this;
    const theme = this.deps.theme();
    const shade = g.createLinearGradient(0, 0, WIDTH, HEIGHT);
    shade.addColorStop(0, theme.card);
    shade.addColorStop(0.6, theme.bg);
    shade.addColorStop(1, theme.bg);
    g.fillStyle = shade;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    const glow = g.createRadialGradient(WIDTH - 260, 190, 20, WIDTH - 260, 190, 520);
    glow.addColorStop(0, theme.accent + '26');
    glow.addColorStop(1, theme.accent + '00');
    g.fillStyle = glow;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    g.fillStyle = theme.accent;
    g.fillRect(0, 0, WIDTH, 6);
  }

  /** The text cut to a width, with … at the end. */
  private fitted(text: string, width: number, size: number): string {
    this.g.font = 'italic 800 ' + size + FAMILY;
    let fits = text;
    while (fits.length > 1 && this.g.measureText(fits === text ? fits : fits + '…').width > width) fits = fits.slice(0, -1);
    return fits === text ? text : fits + '…';
  }

  private header(lap: Segment): void {
    const { g } = this;
    const { text, curRoute, circuit, km, len, segs, fmtT } = this.deps;
    const theme = this.deps.theme();
    const sameTake = segs().filter((other) => other.run === lap.run).length;
    const date = lap.run.when ? new Date(lap.run.when).toLocaleDateString(dateLanguage(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const kind = circuit() ? 'Lap ' + lap.lap + (sameTake > 1 ? ' of ' + sameTake : '') : 'Sprint';
    text(g, 'BLACKBOX  ·  ' + curRoute().name.toUpperCase().slice(0, 40), MARGIN, 58, 15, theme.accent, 800);
    text(g, this.fitted(lap.car, 560, 50), 54, 118, 50, theme.fg, 800);
    text(g, [kind, km(len()) + ' km', date].filter(Boolean).join('   ·   '), MARGIN, 152, 19, theme.dim, 500);
    text(g, lap.complete ? fmtT(lap.time) : 'Incomplete', 50, 268, 112, this.isLight ? theme.fg : '#ffffff', 800);
  }

  private pill(label: string, x: number, fill: string, ink: string): number {
    const { g } = this;
    g.font = 'italic 800 18' + FAMILY;
    const width = g.measureText(label).width + 30;
    g.fillStyle = fill;
    g.beginPath();
    if (g.roundRect) g.roundRect(x, 292, width, 34, 17);
    else g.rect(x, 292, width, 34);
    g.fill();
    this.deps.text(g, label, x + 15, 316, 18, ink, 800);
    return x + width + 10;
  }

  private pills(lap: Segment): void {
    const { valid, fastest, theoretical } = this.deps;
    const theme = this.deps.theme();
    const best = fastest(valid());
    let x = MARGIN;
    if (best === lap && valid().length > 1) x = this.pill('PERSONAL BEST', x, theme.accent, INK_ON_ACCENT);
    else if (best && best !== lap && lap.complete) x = this.pill('+' + (lap.time - best.time).toFixed(2) + ' s off the best', x, theme.line, theme.fg);
    const possible = theoretical(valid());
    if (best === lap && possible && lap.time - possible > 0.05) this.pill((lap.time - possible).toFixed(2) + ' s still on the table', x, 'transparent', theme.dim);
  }

  private tiles(lap: Segment): void {
    const { g } = this;
    const { text, num, spd, unit, stats } = this.deps;
    const theme = this.deps.theme();
    const measured = stats(lap);
    const tiles: [string, string, string][] = [
      ['TOP SPEED', num(spd(measured.top), 0), unit()],
      ['AVERAGE', num(spd(measured.avg), 0), unit()],
      ['FULL THROTTLE', num(measured.thr, 0), '%'],
      measured.nos != null && measured.nos > 0 ? ['NITROUS', num(measured.nos, 1), 's'] : ['BRAKING', num(measured.brk, 0), '%'],
    ];
    tiles.forEach(([name, value, inUnit], i) => {
      const [x, y] = [MARGIN + i * 140, 362];
      g.fillStyle = theme.line;
      g.fillRect(x, y, 3, 64);
      text(g, name, x + 14, y + 18, 13, theme.dim, 700);
      text(g, value, x + 14, y + 56, 34, theme.fg, 800);
      g.font = 'italic 800 34' + FAMILY;
      text(g, inUnit, x + 18 + g.measureText(value).width, y + 56, 14, theme.dim, 600);
    });
  }

  private track(lap: Segment): void {
    const { g } = this;
    const { text, hue, num, spd, unit, projector } = this.deps;
    const theme = this.deps.theme();
    const [xs, ys] = [lap.c.pos_x, lap.c.pos_y];
    const points = lap.kmh.flatMap((kmh, i): [number, number, number][] => (i % 2 || lap.offTrack?.[i] === LOST ? [] : [[xs[i], ys[i], kmh]]));
    const [slowest, fastest] = [amin(lap.kmh), amax(lap.kmh)];
    const at = projector(points, TRACK.x, TRACK.y, TRACK.w, TRACK.h, TRACK.pad);
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = this.isLight ? '#0002' : '#0009';
    g.lineWidth = 16;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(...at(x, y)) : g.moveTo(...at(x, y))));
    g.stroke();
    g.lineWidth = 7;
    for (let i = 1; i < points.length; i++) {
      g.strokeStyle = hue((points[i][2] - slowest) / (fastest - slowest || 1));
      g.beginPath();
      g.moveTo(...at(points[i - 1][0], points[i - 1][1]));
      g.lineTo(...at(points[i][0], points[i][1]));
      g.stroke();
    }
    const start = at(points[0][0], points[0][1]);
    g.fillStyle = '#fff';
    g.strokeStyle = '#000';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(start[0], start[1], 8, 0, 7);
    g.fill();
    g.stroke();
    text(g, 'START', start[0] + 13, start[1] + 5, 13, theme.fg, 800);
    const topAt = lap.kmh.indexOf(fastest);
    const top = at(xs[topAt], ys[topAt]);
    const isByStart = Math.hypot(top[0] - start[0], top[1] - start[1]) < 70;
    g.fillStyle = theme.accent;
    g.beginPath();
    g.arc(top[0], top[1], 7, 0, 7);
    g.fill();
    const lift = isByStart ? (top[1] > start[1] ? 24 : -14) : -8;
    text(g, 'TOP ' + num(spd(fastest), 0) + ' ' + unit(), top[0] + (isByStart ? -12 : 12), top[1] + lift, 14, theme.fg, 800, isByStart ? 'right' : 'left');
    const key = { x: 900, y: 452, w: 220 };
    for (let i = 0; i < key.w; i++) {
      g.fillStyle = hue(i / key.w);
      g.fillRect(key.x + i, key.y, 1, 7);
    }
    text(g, num(spd(slowest), 0), key.x, key.y + 24, 12, theme.dim, 600);
    text(g, num(spd(fastest), 0) + ' ' + unit(), key.x + key.w, key.y + 24, 12, theme.dim, 600, 'right');
  }

  private speedAcross(lap: Segment): void {
    const { g } = this;
    const theme = this.deps.theme();
    const [slowest, fastest] = [amin(lap.kmh), amax(lap.kmh)];
    const length = lap.d[lap.n - 1] || 1;
    const x = (metres: number): number => SPEED.x + (SPEED.w * metres) / length;
    const floor = SPEED.y + SPEED.h;
    const y = (kmh: number): number => floor - (SPEED.h * (kmh - slowest)) / (fastest - slowest || 1);
    const trace = (first: 'moveTo' | 'lineTo'): void => {
      for (let i = 0; i < lap.n; i += 2) g[i ? 'lineTo' : first](x(lap.d[i]), y(lap.kmh[i]));
    };
    this.deps.text(g, 'SPEED ACROSS THE ' + (this.deps.circuit() ? 'LAP' : 'RUN'), SPEED.x, SPEED.y - 12, 13, theme.dim, 700);
    const fill = g.createLinearGradient(0, SPEED.y, 0, floor);
    fill.addColorStop(0, theme.accent + '55');
    fill.addColorStop(1, theme.accent + '00');
    g.beginPath();
    g.moveTo(SPEED.x, floor);
    trace('lineTo');
    g.lineTo(SPEED.x + SPEED.w, floor);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.beginPath();
    trace('moveTo');
    g.strokeStyle = theme.accent;
    g.lineWidth = 2.5;
    g.stroke();
    g.strokeStyle = theme.line;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(SPEED.x, floor + 0.5);
    g.lineTo(SPEED.x + SPEED.w, floor + 0.5);
    g.stroke();
  }

  private footer(lap: Segment): void {
    const { g } = this;
    const { text, valid, fastest, fmtT } = this.deps;
    const theme = this.deps.theme();
    const best = fastest(valid());
    g.fillStyle = theme.line;
    g.fillRect(0, HEIGHT - 46, WIDTH, 1);
    text(g, 'BLACKBOX  ·  NFSU2.XYZ  ·  by ' + CREDITS, MARGIN, HEIGHT - 18, 14, theme.dim, 600);
    const facts = [valid().length > 1 && best ? 'Best of ' + valid().length + ': ' + fmtT(best.time) : '', lap.run.input?.pedals ? 'analog pedals' : ''];
    text(g, facts.filter(Boolean).join('   ·   '), WIDTH - MARGIN, HEIGHT - 18, 14, theme.dim, 600, 'right');
  }
}
