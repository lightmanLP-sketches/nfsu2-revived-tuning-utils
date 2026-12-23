// The colour key under a track map. It is drawn into the picture itself, so it is there on
// the screen and in every PDF and PNG.
import type { CanvasText } from '../contracts';
import type { ThemePalette } from '../model';

export type LegendItem =
  | { colour: string; label: string; /** drawn as a numbered pin in place of a swatch */ mark?: string }
  | { from: string; to: string };

const LINE_HEIGHT = 18;
const EDGE = 10;
const RAMP_STEPS = 12;
const RAMP_WIDTH = 66;
const FONT = '400 12px BBX,system-ui,sans-serif';

const isRamp = (item: LegendItem): item is { from: string; to: string } => 'from' in item;

export class MapLegend {
  constructor(
    private readonly text: CanvasText,
    private readonly theme: () => ThemePalette,
    private readonly hue: (share: number) => string,
  ) {}

  private widthOf(g: CanvasRenderingContext2D, item: LegendItem): number {
    return isRamp(item) ? g.measureText(item.from + item.to).width + RAMP_WIDTH + 22 : g.measureText(item.label).width + 32;
  }

  private *placed(g: CanvasRenderingContext2D, width: number, items: LegendItem[]): Generator<{ item: LegendItem; x: number; line: number }> {
    g.font = FONT;
    let x = EDGE;
    let line = 0;
    for (const item of items) {
      const itemWidth = this.widthOf(g, item);
      if (x + itemWidth > width - 6 && x > EDGE) {
        x = EDGE;
        line++;
      }
      yield { item, x, line };
      x += itemWidth;
    }
  }

  /** The room the key needs under a map of this width. */
  heightFor(g: CanvasRenderingContext2D, width: number, items: LegendItem[]): number {
    let lines = 0;
    for (const { line } of this.placed(g, width, items)) lines = line + 1;
    return lines * LINE_HEIGHT;
  }

  draw(g: CanvasRenderingContext2D, left: number, top: number, width: number, items: LegendItem[]): void {
    const { text, hue } = this;
    const theme = this.theme();
    for (const { item, x: at, line } of [...this.placed(g, width, items)]) {
      let x = left + at;
      const y = top + 8 + line * LINE_HEIGHT;
      if (isRamp(item)) {
        text(g, item.from, x, y + 4, 12, theme.dim);
        x += g.measureText(item.from).width + 6;
        for (let step = 0; step < RAMP_STEPS; step++) {
          g.fillStyle = hue(step / (RAMP_STEPS - 1));
          g.fillRect(x + step * 5, y - 4, 5.5, 9);
        }
        text(g, item.to, x + RAMP_WIDTH, y + 4, 12, theme.dim);
        continue;
      }
      g.fillStyle = item.colour;
      if (item.mark) {
        g.beginPath();
        g.arc(x + 5, y, 7, 0, 7);
        g.fill();
        text(g, item.mark, x + 5, y + 4, 11, '#111', 800, 'center');
      } else g.fillRect(x, y - 4, 11, 9);
      text(g, item.label, x + 16, y + 4, 12, theme.fg);
    }
  }
}
