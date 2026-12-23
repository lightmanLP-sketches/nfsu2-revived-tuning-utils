// The Dyno card as a picture (PNG): the same readings as the card on Tuning, drawn in
// the image style picked on Export & share.
import type { CanvasText } from '../contracts';
import type { ThemePalette } from '../model';
import type { DynoCard, NotchRow, SliderReading, SliderRow } from '../features/dyno-card';
import { DYNO_NOTE, MAX_TIER, NOTCHES, horsepower, notchRange } from '../features/dyno-card';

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
const GAP = 22;
const COLUMN = (WIDTH - 2 * MARGIN - GAP) / 2;
const PAD = 16;
const PANEL_HEAD = 40;
const FONT = 'px BBX,system-ui,sans-serif';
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
    let left = this.engine(card, top);
    left = this.transmission(card, left, texts.unit);
    const right = this.sliders(card, top, left);
    let y = this.parts(card, Math.max(left, right));
    const notes = [card.labels, card.hasSliders ? DYNO_NOTE : '', card.isCompared ? 'Lit: different from the recording before (its value is the small tick).' : ''];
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

  private engine(card: DynoCard, y: number): number {
    const { curve, notches, revLimit } = card;
    if (!revLimit || (!curve && !notches.length)) return y;
    const theme = this.deps.theme();
    const { g } = this;
    const graph = { x: MARGIN + PAD + 52, w: COLUMN - 2 * PAD - 52, h: 150 };
    const barHeight = 40;
    const height = PANEL_HEAD + (curve ? 24 + graph.h + 8 : 0) + notches.length * (barHeight + 6) + 48;
    this.panel(MARGIN, y, COLUMN, height, 'Engine');
    let row = y + PANEL_HEAD;
    if (curve) {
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
      this.write('power', right, row + 12, 12, theme.dim, 400, 'right');
      this.write('torque', right - 62, row + 12, 12, theme.dim, 400, 'right');
      g.setLineDash([5, 3]);
      this.line(right - 54, row + 8, right - 40, row + 8, theme.fg, 2);
      g.setLineDash([]);
      this.line(right - 118, row + 8, right - 104, row + 8, theme.accent, 3);
      row += 24;
      const x = (rpm: number): number => graph.x + (graph.w * rpm) / revLimit;
      const at = (share: number): number => row + graph.h - 6 - (graph.h - 14) * share;
      if (card.redLine > 0 && card.redLine < revLimit) {
        g.fillStyle = RED_ZONE;
        g.fillRect(x(card.redLine), row, graph.x + graph.w - x(card.redLine), graph.h);
      }
      for (let notch = 1; notch < NOTCHES; notch++) this.line(graph.x + (graph.w * notch) / NOTCHES, row, graph.x + (graph.w * notch) / NOTCHES, row + graph.h, theme.line);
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
    }
    for (const notch of notches) {
      this.notchBars(notch, graph.x, row, graph.w, barHeight);
      row += barHeight + 6;
    }
    for (let notch = 0; notch < NOTCHES; notch++)
      this.write(notchRange(notch, revLimit), graph.x + (graph.w * (notch + 0.5)) / NOTCHES, row + 12, 11, theme.dim, 400, 'center');
    this.write('rpm ×1000' + (notches.length ? "  ·  bars: each notch's value as the game reports it (the line across is 0)" : ''), MARGIN + PAD, row + 30, 11, theme.dim);
    return y + height + GAP;
  }

  private notchBars(row: NotchRow, left: number, y: number, width: number, height: number): void {
    const theme = this.deps.theme();
    const { g } = this;
    const step = width / NOTCHES;
    this.write(row.name, MARGIN + PAD, y + height / 2 + 5, 13, theme.dim);
    row.levels.forEach((level, notch) => {
      const x = left + notch * step + 2;
      const w = step - 4;
      const filled = height * Math.max(level, 0.015);
      this.box(x, y, w, height, 3, theme.line);
      g.fillStyle = theme.accent;
      g.fillRect(x, y + height - filled, w, filled);
      this.line(x, y + height / 2 + 0.5, x + w, y + height / 2 + 0.5, theme.bg);
      const before = row.before[notch];
      if (before === null) return;
      this.line(x, y + height * (1 - before), x + w, y + height * (1 - before), theme.fg, 2);
      g.strokeStyle = theme.accent;
      g.lineWidth = 1.5;
      g.strokeRect(x + 0.75, y + 0.75, w - 1.5, height - 1.5);
    });
  }

  private transmission(card: DynoCard, y: number, unit: string): number {
    const { gears, finalDrive, revLimit, redLine } = card;
    if (!gears.length && !finalDrive) return y;
    const theme = this.deps.theme();
    const tileHeight = 58;
    const facts: [string, string, boolean][] = [];
    if (finalDrive) facts.push(['Final drive', finalDrive, card.isFinalDriveMoved]);
    if (revLimit) facts.push(['Rev limit', revs(revLimit) + (redLine && redLine < revLimit ? '   ·   red line ' + revs(redLine) : ''), false]);
    const height = PANEL_HEAD + (gears.length ? tileHeight + 26 : 0) + facts.length * 26 + 6;
    this.panel(MARGIN, y, COLUMN, height, 'Transmission');
    let row = y + PANEL_HEAD;
    if (gears.length) {
      const width = (COLUMN - 2 * PAD - (gears.length - 1) * 6) / gears.length;
      gears.forEach((gear, i) => {
        const x = MARGIN + PAD + i * (width + 6);
        const middle = x + width / 2;
        const ratio = gear.ratio.toFixed(2);
        this.box(x, row, width, tileHeight, 7, null, gear.isMoved ? theme.accent : theme.line);
        this.write(String(i + 1), middle, row + 15, 11, theme.dim, 400, 'center');
        this.write(gear.topSpeed === null ? ratio : String(Math.round(this.deps.speed(gear.topSpeed))), middle, row + 36, 19, gear.isMoved ? theme.accent : theme.fg, 800, 'center');
        if (gear.topSpeed !== null) this.write(ratio, middle, row + 51, 11, theme.dim, 400, 'center');
      });
      const hasSpeeds = gears.some((gear) => gear.topSpeed !== null);
      row += tileHeight + 8;
      this.write(hasSpeeds ? 'top speed in each gear (' + unit + ' at the ' + revs(card.gearRevs) + ' red line) and its ratio' : 'gear ratios', MARGIN + PAD, row + 10, 11, theme.dim);
      row += 18;
    }
    for (const [name, value, isMoved] of facts) {
      this.write(name, MARGIN + PAD, row + 16, 14, theme.dim);
      this.write(value, MARGIN + PAD + 114, row + 16, 14, isMoved ? theme.accent : theme.fg, 600);
      row += 26;
    }
    return y + height + GAP;
  }

  /** The two slider panels; their rows share out the room so the column ends level with the left one. */
  private sliders(card: DynoCard, y: number, leftEnd: number): number {
    const panels: [string, SliderRow[]][] = [
      ['Suspension', card.suspension],
      ['Tires, brakes, aero' + (card.hasNitrous ? ', nitrous' : ''), card.tires],
    ];
    const shown = panels.filter(([, rows]) => rows.length);
    const knobRows = shown.reduce((sum, [, rows]) => sum + rows.filter((row) => !row.fact).length, 0);
    const facts = shown.reduce((sum, [, rows]) => sum + rows.filter((row) => row.fact).length, 0);
    if (!knobRows) return y;
    const natural = shown.length * (PANEL_HEAD + 24 + GAP) + knobRows * 40 + facts * 28;
    const rowHeight = 40 + Math.max(0, Math.min(12, (leftEnd - y - natural) / knobRows));
    let top = y;
    for (const [title, rows] of shown) top = this.sliderPanel(title, rows, top, rowHeight);
    return top;
  }

  private sliderPanel(title: string, rows: SliderRow[], y: number, rowHeight: number): number {
    const theme = this.deps.theme();
    const nameWidth = 112;
    const valueWidth = 46;
    const left = MARGIN + COLUMN + GAP;
    const knobWidth = (COLUMN - 2 * PAD - nameWidth - 2 * valueWidth - 12) / 2;
    const columns = [left + PAD + nameWidth, left + PAD + nameWidth + knobWidth + valueWidth + 12];
    const height = PANEL_HEAD + 24 + rows.reduce((sum, row) => sum + (row.fact ? 28 : rowHeight), 0);
    this.panel(left, y, COLUMN, height, title);
    let at = y + PANEL_HEAD;
    ['FRONT', 'REAR'].forEach((side, i) => this.write(side, columns[i] + knobWidth / 2, at + 10, 10, theme.dim, 700, 'center'));
    at += 20;
    for (const row of rows) {
      const isMoved = row.readings.some((reading) => reading?.before != null);
      this.write(row.name, left + PAD, at + 14, 14, isMoved ? theme.accent : theme.dim, isMoved ? 700 : 400);
      if (row.fact) {
        this.write(row.fact, columns[0], at + 14, 14, theme.fg, 600);
        at += 28;
        continue;
      }
      // a single slider spans both columns
      const width = row.readings.length > 1 ? knobWidth : columns[1] + knobWidth - columns[0];
      row.readings.forEach((reading, i) => reading && this.knob(reading, columns[i], width, valueWidth, at));
      at += rowHeight;
    }
    return y + height + GAP;
  }

  private knob(reading: SliderReading, x: number, width: number, valueWidth: number, y: number): void {
    const theme = this.deps.theme();
    const track = { x: x + 6, w: width - 12 };
    const at = (position: number): number => track.x + track.w * position;
    this.box(track.x, y + 6, track.w, 6, 3, theme.line);
    this.line(at(0.5), y + 3, at(0.5), y + 15, theme.dim);
    this.write(reading.ends[0], x, y + 29, 11, theme.dim);
    this.write(reading.ends[1], x + width, y + 29, 11, theme.dim, 400, 'right');
    if (reading.before !== null) this.line(at(reading.before), y + 2, at(reading.before), y + 16, theme.fg, 2);
    this.g.fillStyle = theme.accent;
    this.g.beginPath();
    this.g.arc(at(reading.position), y + 9, 6.5, 0, 7);
    this.g.fill();
    this.write(reading.text, x + width + valueWidth, y + 14, 15, reading.before === null ? theme.fg : theme.accent, 600, 'right');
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
      this.write(part.name + (part.isUnique ? ' ★' : ''), x, top + 14, 14, isMoved ? theme.accent : theme.dim, isMoved ? 700 : 400);
      for (let step = 0; step < MAX_TIER; step++) this.box(x + 112 + step * 17, top + 5, 13, 7, 2, step < part.tier ? theme.accent : theme.line);
    });
    return y + height + GAP;
  }
}
