// Places the words on the corner picture so that none covers another word, a mark or a
// panel. Words are asked for while the picture is drawn and put down at the end, the most
// important first; one that has no free place near its mark is left out, because the mark
// itself is explained in the key under the picture.
export type Box = readonly [x: number, y: number, width: number, height: number];

export interface LabelRequest {
  text: string;
  /** the mark it belongs to */
  x: number;
  y: number;
  colour: string;
  size: number;
  /** lower goes first */
  rank: number;
}

const WEIGHT = 700;
const FONT = 'px BBX,system-ui,sans-serif';
/** from the mark's middle to the word */
const NEAR = 12;
const FAR = 24;
const EDGE = 6;
const PAD = 2;

export class Labels {
  private readonly requests: LabelRequest[] = [];

  /** `halo` is the colour around the words, `taken` are places already in use. */
  constructor(private readonly width: number, private readonly height: number, private readonly halo: string, private readonly taken: Box[]) {}

  keepClear(box: Box): void {
    this.taken.push(box);
  }

  add(request: LabelRequest): void {
    this.requests.push(request);
  }

  draw(g: CanvasRenderingContext2D): void {
    g.save();
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const { text, x, y, colour, size } of [...this.requests].sort((a, b) => a.rank - b.rank)) {
      g.font = WEIGHT + ' ' + size + FONT;
      const [width, height] = [g.measureText(text).width, size + 2];
      const box = this.freePlace(x, y, width, height);
      if (!box) continue;
      this.taken.push(box);
      g.lineWidth = 3.5;
      g.strokeStyle = this.halo;
      g.strokeText(text, box[0], box[1] + height / 2);
      g.fillStyle = colour;
      g.fillText(text, box[0], box[1] + height / 2);
    }
    g.restore();
  }

  private freePlace(x: number, y: number, width: number, height: number): Box | null {
    for (const gap of [NEAR, FAR]) {
      const [right, left, middle] = [x + gap, x - gap - width, x - width / 2];
      const [level, above, below] = [y - height / 2, y - gap - height, y + gap];
      const places: [number, number][] = [
        [right, level], [left, level], [right, above], [right, below], [left, above], [left, below], [middle, above], [middle, below],
      ];
      for (const [px, py] of places) {
        const box: Box = [px, py, width, height];
        if (this.isFree(box)) return box;
      }
    }
    return null;
  }

  private isFree([x, y, width, height]: Box): boolean {
    if (x < EDGE || y < EDGE || x + width > this.width - EDGE || y + height > this.height - EDGE) return false;
    return this.taken.every(([tx, ty, tw, th]) => x + width + PAD <= tx || tx + tw + PAD <= x || y + height + PAD <= ty || ty + th + PAD <= y);
  }
}
