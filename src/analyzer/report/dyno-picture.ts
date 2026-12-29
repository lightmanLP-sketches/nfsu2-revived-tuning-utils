// The Dyno card as a picture (PNG): the same readings as the card on Tuning, drawn in
// the image style picked on Export & share.
import type { CanvasText } from '../contracts';
import type { ThemePalette } from '../model';
import type { DynoCard, SliderReading, SliderRow, TorqueScreen } from '../features/dyno-card';
import { MAX_TIER, horsepower, thousandsOfRevs } from '../features/dyno-card';

export interface DynoPictureTexts {
  route: string;
  car: string;
  /** tune, date and lap count */
  details: string;
  /** "best 1:23.45", or empty */
  best: string;
  credits: string;
  unit: string;
}

type PictureDeps = {
  canvas: (w: number, h: number, scale?: number, bg?: string) => [HTMLCanvasElement, CanvasRenderingContext2D];
  text: CanvasText;
  theme: () => ThemePalette;
  /** m/s in the unit in use */
  speed: (metresPerSecond: number) => number;
};

const WIDTH = 1200;
const MARGIN = 32;
const TILE_HEIGHT = 58;
const GAP = 22;
const COLUMN = (WIDTH - 2 * MARGIN - GAP) / 2;
const PAD = 16;
const PANEL_HEAD = 40;
const COLUMNS = [MARGIN, MARGIN + COLUMN + GAP];
const FONT = 'px BBX,system-ui,sans-serif';
const CURVE_HEIGHT = 170;
const SLIDER_ROW = 42;
const TORQUE_HEIGHT = 130;
/** of what tells the two lines of the engine curve apart */
const KEY_WIDTH = 150;
/** between a name and the slider or the value it belongs to */
const NAME_GAP = 8;
const RED_ZONE = 'rgba(229,72,77,.14)';
const revs = (rpm: number): string => Math.round(rpm).toLocaleString('en') + ' rpm';

export class DynoPicture {
  private g!: CanvasRenderingContext2D;

  constructor(private readonly deps: PictureDeps) {}

  /** Draws the card once to measure it and once for real. */
  draw(card: DynoCard, texts: DynoPictureTexts): HTMLCanvasElement {
    const { canvas, theme } = this.deps;
    this.g = canvas(10, 10)[1];
    const height = this.paint(card, texts);
    const [picture, g] = canvas(WIDTH, height, 2, theme().bg);
    this.g = g;
    this.paint(card, texts);
    return picture;
  }

  private write(value: string, x: number, y: number, size: number, colour = this.deps.theme().fg, weight = 400, align: CanvasTextAlign = 'left'): void {
    this.deps.text(this.g, value, x, y, size, colour, weight, align);
  }

  private widthOf(value: string, size: number, weight = 400): number {
    this.g.font = weight + ' ' + size + FONT;
    return this.g.measureText(value).width;
  }

  /** Smaller letters rather than letters over what stands beside them: names are longer in other languages. */
  private writeWithin(room: number, value: string, x: number, y: number, size: number, colour?: string, weight?: number, align?: CanvasTextAlign): void {
    this.write(value, x, y, size * Math.min(1, room / this.widthOf(value, size, weight)), colour, weight, align);
  }

  private line(x0: number, y0: number, x1: number, y1: number, colour: string, width = 1): void {
    const { g } = this;
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }

  private box(x: number, y: number, w: number, h: number, radius: number, fill: string | null, border?: string): void {
    const { g } = this;
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, radius);
    else g.rect(x, y, w, h);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 1;
      g.stroke();
    }
  }

  private panel(x: number, y: number, w: number, h: number, title: string): void {
    const theme = this.deps.theme();
    this.box(x, y, w, h, 10, theme.card, theme.line);
    this.write(title.toUpperCase(), x + PAD, y + 24, 12, theme.dim, 800);
  }

  private paint(card: DynoCard, texts: DynoPictureTexts): number {
    const theme = this.deps.theme();
    const top = this.header(card, texts);
    const row = Math.max(this.engineHeight(card), this.transmissionHeight(card));
    const hasEngine = this.engineHeight(card) > 0;
    if (hasEngine) this.engine(card, top, row);
    if (this.transmissionHeight(card)) this.transmission(card, COLUMNS[hasEngine ? 1 : 0], top, row, texts.unit);
    let y = this.torque(card, row ? top + row + GAP : top);
    y = this.sliders(card, y);
    y = this.parts(card, y);
    const notes = [card.labels, card.isCompared ? 'Lit: different from the recording before.' : ''];
    for (const note of notes.filter(Boolean)) {
      this.write(note, MARGIN, y + 4, 11.5, theme.dim);
      y += 20;
    }
    this.g.fillStyle = theme.line;
    this.g.fillRect(0, y + 8, WIDTH, 1);
    this.write('BLACKBOX  ·  NFSU2.XYZ  ·  by ' + texts.credits, MARGIN, y + 34, 13, theme.dim, 600);
    return y + 48;
  }

  private header(card: DynoCard, texts: DynoPictureTexts): number {
    const theme = this.deps.theme();
    this.g.fillStyle = theme.accent;
    this.g.fillRect(0, 0, WIDTH, 6);
    this.write('BLACKBOX  ·  DYNO CARD (EXPERIMENTAL)  ·  ' + texts.route.toUpperCase().slice(0, 48), MARGIN, 40, 14, theme.accent, 800);
    this.write(texts.car.slice(0, 40), MARGIN, 84, 36, theme.fg, 800);
    this.write(texts.details, MARGIN, 110, 16, theme.dim, 500);
    if (texts.best) this.write(texts.best, WIDTH - MARGIN, 84, 26, theme.accent, 800, 'right');
    let x = MARGIN;
    let y = 134;
    for (const [name, value] of card.specs) {
      const nameWidth = this.widthOf(name, 15);
      const width = nameWidth + 7 + this.widthOf(value, 17, 600);
      if (x + width > WIDTH - MARGIN) {
        x = MARGIN;
        y += 26;
      }
      this.write(name, x, y + 16, 15, theme.dim);
      this.write(value, x + nameWidth + 7, y + 16, 17, theme.fg, 600);
      x += width + 30;
    }
    return y + 34;
  }

  private engineHeight(card: DynoCard): number {
    return card.revLimit && card.curve ? PANEL_HEAD + 24 + CURVE_HEIGHT + 8 + 40 : 0;
  }

  private engine(card: DynoCard, y: number, height: number): void {
    const { curve, revLimit } = card;
    if (!curve) return;
    const theme = this.deps.theme();
    const { g } = this;
    const graph = { x: MARGIN + PAD, w: COLUMN - 2 * PAD, h: CURVE_HEIGHT };
    this.panel(MARGIN, y, COLUMN, height, 'Engine');
    let row = y + PANEL_HEAD;
    const readouts: [string, string][] = [
      [String(horsepower(curve.peakPower.value)), 'hp @ ' + revs(curve.peakPower.rpm)],
      [String(Math.round(curve.peakTorque.value)), 'N·m @ ' + revs(curve.peakTorque.rpm)],
    ];
    readouts.forEach(([value, unit], i) => {
      const x = MARGIN + PAD + i * 194;
      this.write(value, x, row + 14, 19, theme.fg, 800);
      this.write(unit, x + this.widthOf(value, 19, 800) + 6, row + 14, 14);
    });
    const right = MARGIN + COLUMN - PAD;
    // the key is written from the right, each name with its line before it
    const dash = 14;
    const size = 12 * Math.min(1, KEY_WIDTH / (this.widthOf('power', 12) + this.widthOf('torque', 12) + 2 * dash + 24));
    const power = right - this.widthOf('power', size);
    const torque = power - 6 - dash - 12 - this.widthOf('torque', size);
    this.write('power', power, row + 12, size, theme.dim);
    this.write('torque', torque, row + 12, size, theme.dim);
    g.setLineDash([5, 3]);
    this.line(power - 6 - dash, row + 8, power - 6, row + 8, theme.fg, 2);
    g.setLineDash([]);
    this.line(torque - 6 - dash, row + 8, torque - 6, row + 8, theme.accent, 3);
    row += 24;
    const x = (rpm: number): number => graph.x + (graph.w * rpm) / revLimit;
    const at = (share: number): number => row + graph.h - 6 - (graph.h - 14) * share;
    if (card.redLine > 0 && card.redLine < revLimit) {
      g.fillStyle = RED_ZONE;
      g.fillRect(x(card.redLine), row, graph.x + graph.w - x(card.redLine), graph.h);
    }
    for (const rpm of thousandsOfRevs(revLimit)) this.line(x(rpm), row, x(rpm), row + graph.h, theme.line);
    this.line(graph.x, row + graph.h + 0.5, graph.x + graph.w, row + graph.h + 0.5, theme.line);
    const trace = (key: 'torque' | 'power', peak: { rpm: number; value: number }, colour: string, width: number, dash: number[]): void => {
      g.lineJoin = 'round';
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      curve.points.forEach((point, i) => (i ? g.lineTo(x(point.rpm), at(point[key] / peak.value)) : g.moveTo(x(point.rpm), at(point[key] / peak.value))));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = colour;
      g.beginPath();
      g.arc(x(peak.rpm), at(1), 4, 0, 7);
      g.fill();
    };
    trace('torque', curve.peakTorque, theme.accent, 2.5, []);
    trace('power', curve.peakPower, theme.fg, 2, [6, 4]);
    row += graph.h + 8;
    for (const rpm of thousandsOfRevs(revLimit)) this.write(String(rpm / 1000), x(rpm), row + 12, 11, theme.dim, 400, 'center');
    this.write('rpm ×1000', MARGIN + PAD, row + 28, 11, theme.dim);
  }

  private transmissionHeight({ gears, finalDrive, revLimit }: DynoCard): number {
    if (!gears.length && !finalDrive) return 0;
    return PANEL_HEAD + (gears.length ? TILE_HEIGHT + 26 : 0) + [finalDrive, revLimit].filter(Boolean).length * 26 + 6;
  }

  private transmission(card: DynoCard, left: number, y: number, height: number, unit: string): void {
    const { gears, finalDrive, revLimit, redLine } = card;
    const theme = this.deps.theme();
    const facts: [string, string, boolean][] = [];
    if (finalDrive) facts.push(['Final drive', finalDrive, card.isFinalDriveMoved]);
    if (revLimit) facts.push(['Rev limit', revs(revLimit) + (redLine && redLine < revLimit ? '   ·   red line ' + revs(redLine) : ''), false]);
    this.panel(left, y, COLUMN, height, 'Transmission');
    let row = y + PANEL_HEAD;
    if (gears.length) {
      const width = (COLUMN - 2 * PAD - (gears.length - 1) * 6) / gears.length;
      gears.forEach((gear, i) => {
        const x = left + PAD + i * (width + 6);
        const middle = x + width / 2;
        const ratio = gear.ratio.toFixed(2);
        this.box(x, row, width, TILE_HEIGHT, 7, null, gear.isMoved ? theme.accent : theme.line);
        this.write(String(i + 1), middle, row + 15, 11, theme.dim, 400, 'center');
        this.write(gear.topSpeed === null ? ratio : String(Math.round(this.deps.speed(gear.topSpeed))), middle, row + 36, 19, gear.isMoved ? theme.accent : theme.fg, 800, 'center');
        if (gear.topSpeed !== null) this.write(ratio, middle, row + 51, 11, theme.dim, 400, 'center');
      });
      const hasSpeeds = gears.some((gear) => gear.topSpeed !== null);
      row += TILE_HEIGHT + 8;
      this.writeWithin(COLUMN - 2 * PAD, hasSpeeds ? 'top speed in each gear (' + unit + ' at the ' + revs(card.gearRevs) + ' red line) and its ratio' : 'gear ratios', left + PAD, row + 10, 11, theme.dim);
      row += 18;
    }
    for (const [name, value, isMoved] of facts) {
      this.writeWithin(114 - NAME_GAP, name, left + PAD, row + 16, 14, theme.dim);
      this.write(value, left + PAD + 114, row + 16, 14, isMoved ? theme.accent : theme.fg, 600);
      row += 26;
    }
  }

  /** The ECU and turbo graphs, side by side. */
  private torque(card: DynoCard, y: number): number {
    if (!card.torqueScreens.length) return y;
    const height = PANEL_HEAD + TORQUE_HEIGHT + 36;
    card.torqueScreens.forEach((screen, i) => this.torquePanel(screen, COLUMNS[i], y, height));
    return y + height + GAP;
  }

  private torquePanel({ name, top, columns }: TorqueScreen, left: number, y: number, height: number): void {
    const theme = this.deps.theme();
    const { g } = this;
    this.panel(left, y, COLUMN, height, name + ', N·m by thousand revs');
    const foot = y + PANEL_HEAD + TORQUE_HEIGHT;
    const x0 = left + PAD + 40;
    const step = (COLUMN - 2 * PAD - 40) / columns.length;
    const at = (value: number): number => foot - (TORQUE_HEIGHT * value) / top;
    for (const value of [0, top / 2, top]) {
      this.write(String(value), x0 - 10, at(value) + 4, 11, theme.dim, 400, 'right');
      this.line(x0, at(value), x0 + step * columns.length, at(value), theme.line);
    }
    columns.forEach(({ value, least, most, before }, i) => {
      const [x, width] = [x0 + i * step + 2, step - 4];
      const bar = (to: number, colour: string, alpha: number): void => {
        g.globalAlpha = alpha;
        g.fillStyle = colour;
        g.fillRect(x, at(to), width, foot - at(to));
        g.globalAlpha = 1;
      };
      bar(most, '#e5484d', 0.2);
      bar(value, theme.card, 1);
      bar(value, theme.accent, 0.42);
      bar(least, theme.card, 0.5);
      if (before !== null) this.line(x + width * 0.15, at(before), x + width * 0.85, at(before), theme.fg, 2);
      g.fillStyle = theme.accent;
      g.beginPath();
      g.arc(x + width / 2, at(value), 5, 0, 7);
      g.fill();
      this.write(String(i + 1), x + width / 2, foot + 18, 11, theme.dim, 400, 'center');
    });
  }

  /** The slider settings, in panels side by side of one height. */
  private sliders(card: DynoCard, y: number): number {
    const panels: [string, SliderRow[]][] = [['Suspension', card.suspension], ['Tires, brakes, aero, nitrous', card.tires]];
    const shown = panels.filter(([, rows]) => rows.length);
    if (!shown.length) return y;
    const height = PANEL_HEAD + 24 + Math.max(...shown.map(([, rows]) => rows.length)) * SLIDER_ROW;
    shown.forEach(([title, rows], i) => this.sliderPanel(title, rows, COLUMNS[i], y, height));
    return y + height + GAP;
  }

  private sliderPanel(title: string, rows: SliderRow[], left: number, y: number, height: number): void {
    const theme = this.deps.theme();
    const nameWidth = 112;
    const valueWidth = 46;
    const knobWidth = (COLUMN - 2 * PAD - nameWidth - 2 * valueWidth - 12) / 2;
    const columns = [left + PAD + nameWidth, left + PAD + nameWidth + knobWidth + valueWidth + 12];
    this.panel(left, y, COLUMN, height, title);
    let at = y + PANEL_HEAD;
    ['FRONT', 'REAR'].forEach((side, i) => this.write(side, columns[i] + knobWidth / 2, at + 10, 10, theme.dim, 700, 'center'));
    at += 20;
    for (const row of rows) {
      const isMoved = row.readings.some((reading) => reading?.isMoved);
      this.writeWithin(nameWidth - NAME_GAP + 6, row.name, left + PAD, at + 14, 14, isMoved ? theme.accent : theme.dim, isMoved ? 700 : 400);
      // a single slider spans both columns
      const width = row.readings.length > 1 ? knobWidth : columns[1] + knobWidth - columns[0];
      row.readings.forEach((reading, i) => reading && this.knob(reading, columns[i], width, valueWidth, at));
      at += SLIDER_ROW;
    }
  }

  private knob(reading: SliderReading, x: number, width: number, valueWidth: number, y: number): void {
    const theme = this.deps.theme();
    const { position, before, isMoved } = reading;
    this.write(reading.text.slice(0, 7), x + width + valueWidth, y + 14, 15, isMoved ? theme.accent : theme.fg, 600, 'right');
    if (position === null) return;
    const track = { x: x + 6, w: width - 12 };
    const at = (share: number): number => track.x + track.w * share;
    this.box(track.x, y + 6, track.w, 6, 3, theme.line);
    this.g.globalAlpha = 0.45;
    this.box(track.x, y + 6, Math.max(1, track.w * position), 6, 3, theme.accent);
    this.g.globalAlpha = 1;
    this.writeWithin(width / 2, reading.ends[0], x, y + 29, 11, theme.dim);
    this.writeWithin(width / 2, reading.ends[1], x + width, y + 29, 11, theme.dim, 400, 'right');
    if (before !== null) this.line(at(before), y + 2, at(before), y + 16, theme.fg, 2);
    this.g.fillStyle = theme.accent;
    this.g.beginPath();
    this.g.arc(at(position), y + 9, 6.5, 0, 7);
    this.g.fill();
  }

  private parts(card: DynoCard, y: number): number {
    if (!card.parts.length) return y;
    const theme = this.deps.theme();
    const perRow = 5;
    const width = WIDTH - 2 * MARGIN;
    const cell = (width - 2 * PAD) / perRow;
    const height = PANEL_HEAD + Math.ceil(card.parts.length / perRow) * 26 + 6;
    this.panel(MARGIN, y, width, height, 'Parts');
    card.parts.forEach((part, i) => {
      const x = MARGIN + PAD + (i % perRow) * cell;
      const top = y + PANEL_HEAD + Math.floor(i / perRow) * 26;
      const isMoved = part.before !== null;
      this.writeWithin(112 - NAME_GAP, part.name + (part.isUnique ? ' ★' : ''), x, top + 14, 14, isMoved ? theme.accent : theme.dim, isMoved ? 700 : 400);
      for (let step = 0; step < MAX_TIER; step++) this.box(x + 112 + step * 17, top + 5, 13, 7, 2, step < part.tier ? theme.accent : theme.line);
    });
    return y + height + GAP;
  }
}
