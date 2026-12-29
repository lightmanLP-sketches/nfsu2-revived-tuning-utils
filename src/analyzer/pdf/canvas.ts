// The drawing surface the report layout talks to. It has the shape of a 2D
// canvas context, but instead of rasterising it appends PDF operators, so the
// same layout code can paint either an offscreen canvas (PNG) or a PDF page.
import { translator } from '@nfsu2/common/i18n/Translator';
import { HV, HB } from './afm';
import { winAnsi } from './winansi';
import { n2 } from './num';
import type { createPdf } from './doc';

interface PdfLink { x: number; y: number; w: number; h: number; key: string }
type PdfState = [string, string, number, number, string, string];

// One shared 2D context is enough: it only resolves CSS colours and measures
// strings the built-in fonts cannot encode. It is created on first use so the
// module can be imported before a document exists.
let probe: CanvasRenderingContext2D | null = null;
const canvas2d = () => (probe ||= document.createElement('canvas').getContext('2d'));

export const rgb = (colour: string): [number, number, number, number] => {
  const col = colour;
  const probe = canvas2d();
  probe.fillStyle = '#000';
  probe.fillStyle = col;
  // fillStyle is typed as string | CanvasGradient | CanvasPattern; writing a CSS
  // colour and reading it back always yields the normalised string form.
  const v = probe.fillStyle as string;
  if (v[0] === '#') return [1, 3, 5].map((i) => parseInt(v.substr(i, 2), 16) / 255).concat(1) as [number, number, number, number];
  const p = (v.match(/[\d.]+/g) as RegExpMatchArray).map(Number);
  return [p[0] / 255, p[1] / 255, p[2] / 255, p[3] ?? 1];
};

export class PdfCtx {
  doc: ReturnType<typeof createPdf>;
  ops: string[];
  path: string[];
  links: PdfLink[];
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  globalAlpha: number;
  font: string;
  textAlign: string;
  lineCap: string;
  lineJoin: string;
  dash: number[];
  stack: PdfState[];

  constructor(doc: ReturnType<typeof createPdf>) {
    this.doc = doc;
    this.ops = [];
    this.path = [];
    this.links = [];
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.lineWidth = 1;
    this.globalAlpha = 1;
    this.font = '400 12px sans-serif';
    this.textAlign = 'left';
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.dash = [];
    this.stack = [];
  }
  fontInfo() {
    const m = this.font.match(/(?:(\d{3}) )?([\d.]+)px/) || [0, 400, 12];
    return { bold: +m[1] >= 600, size: +m[2] };
  }
  measureText(t) {
    t = translator.text(String(t));
    const { bold, size } = this.fontInfo(),
      codes = winAnsi(t);
    if (!codes) {
      const probe = canvas2d();
      probe.font = this.font;
      return { width: probe.measureText(t).width };
    }
    const w = bold ? HB : HV;
    return {
      width:
        (codes.reduce(
          (s, c) =>
            s +
            (c < 127
              ? w[c - 32]
              : c === 150
                ? 556
                : c === 215 || c === 183
                  ? c === 183
                    ? 278
                    : 584
                  : c === 149
                    ? 350
                    : 556),
          0,
        ) *
          size) /
        1000,
    };
  }
  save() {
    this.stack.push([this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha, this.font, this.textAlign]);
    this.ops.push('q');
  }
  restore() {
    [this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha, this.font, this.textAlign] = this.stack.pop() as PdfState;
    this.ops.push('Q');
  }
  setLineDash(d) {
    this.dash = d;
  }
  beginPath() {
    this.path = [];
  }
  moveTo(x, y) {
    this.path.push(n2(x) + ' ' + n2(y) + ' m');
  }
  lineTo(x, y) {
    this.path.push(n2(x) + ' ' + n2(y) + (this.path.length ? ' l' : ' m'));
  }
  rect(x, y, w, h) {
    this.path.push(n2(x) + ' ' + n2(y) + ' ' + n2(w) + ' ' + n2(h) + ' re');
  }
  arc(x, y, r) {
    const k = 0.5523 * r,
      P = (...a) => a.map(n2).join(' ');
    this.path.push(
      P(x + r, y) + ' m',
      P(x + r, y + k, x + k, y + r, x, y + r) + ' c',
      P(x - k, y + r, x - r, y + k, x - r, y) + ' c',
      P(x - r, y - k, x - k, y - r, x, y - r) + ' c',
      P(x + k, y - r, x + r, y - k, x + r, y) + ' c',
      'h',
    );
  }
  closePath(): void {
    this.path.push('h');
  }
  /** Square corners: at the size of a report's marks the rounding does not show. */
  roundRect(x: number, y: number, w: number, h: number): void {
    this.rect(x, y, w, h);
  }
  translate(x: number, y: number): void {
    this.transform(1, 0, 0, 1, x, y);
  }
  rotate(angle: number): void {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    this.transform(cos, sin, -sin, cos, 0, 0);
  }
  scale(x: number, y: number): void {
    this.transform(x, 0, 0, y, 0, 0);
  }
  private transform(...matrix: number[]): void {
    // two decimals are not enough for an angle
    this.ops.push(matrix.map((value) => Math.round(value * 1e5) / 1e5).join(' ') + ' cm');
  }
  clip() {
    this.ops.push(...this.path, 'W n');
  }
  paint(col: string, stroke?: boolean): string {
    const [r, g, b, a] = rgb(col);
    return this.doc.alpha(a * this.globalAlpha) + ' ' + n2(r) + ' ' + n2(g) + ' ' + n2(b) + (stroke ? ' RG' : ' rg');
  }
  stroke() {
    if (!this.path.length) return;
    this.ops.push(
      this.paint(this.strokeStyle, true),
      n2(this.lineWidth) +
        ' w ' +
        (this.lineCap === 'round' ? 1 : 0) +
        ' J ' +
        (this.lineJoin === 'round' ? 1 : 0) +
        ' j [' +
        this.dash.join(' ') +
        '] 0 d',
      ...this.path,
      'S',
    );
  }
  fill() {
    if (!this.path.length) return;
    this.ops.push(this.paint(this.fillStyle), ...this.path, 'f');
  }
  fillRect(x, y, w, h) {
    this.ops.push(this.paint(this.fillStyle), n2(x) + ' ' + n2(y) + ' ' + n2(w) + ' ' + n2(h) + ' re f');
  }
  strokeRect(x, y, w, h) {
    this.ops.push(
      this.paint(this.strokeStyle, true),
      n2(this.lineWidth) + ' w [] 0 d ' + n2(x) + ' ' + n2(y) + ' ' + n2(w) + ' ' + n2(h) + ' re S',
    );
  }
  fillText(t, x, y) {
    t = translator.text(String(t));
    if (!t) return;
    const { bold, size } = this.fontInfo(),
      w = this.measureText(t).width,
      codes = winAnsi(t);
    if (this.textAlign === 'center') x -= w / 2;
    else if (this.textAlign === 'right') x -= w;
    if (!codes) {
      const im = this.doc.textImage(t, this.font, size, this.fillStyle, w);
      this.ops.push(
        'q ' + n2(im.w) + ' 0 0 ' + n2(-im.h) + ' ' + n2(x) + ' ' + n2(y - size + im.h) + ' cm /' + im.name + ' Do Q',
      );
      return;
    }
    const s = codes
      .map((c) =>
        c === 40 || c === 41 || c === 92
          ? '\\' + String.fromCharCode(c)
          : c > 126
            ? '\\' + c.toString(8)
            : String.fromCharCode(c),
      )
      .join('');
    this.ops.push(
      this.paint(this.fillStyle),
      'BT /' + (bold ? 'F2' : 'F1') + ' ' + n2(size) + ' Tf 1 0 0 -1 ' + n2(x) + ' ' + n2(y) + ' Tm (' + s + ') Tj ET',
    );
  }
  layer(name) {
    this.ops.push('/OC /' + this.doc.layer(name) + ' BDC');
  }
  endLayer() {
    this.ops.push('EMC');
  }
  link(x, y, w, h, key) {
    this.links.push({ x, y, w, h, key });
  }
}
