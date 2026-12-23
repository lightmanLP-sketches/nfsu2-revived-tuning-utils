// The small corner close-up used in the corner PDF and PNG pages: each selected
// lap's line through the corner, its braking and full-throttle markers and an
// entry label. Screen rendering lives in stage/corner.ts.
import type { AtQuery, CanvasText, DetailQuery, Projector } from '../contracts';
import type { Corner, Segment, ThemePalette } from '../model';

export function createCornerCloseup(deps: {
  at: AtQuery;
  projector: Projector;
  text: CanvasText;
  theme: () => ThemePalette;
  detail: DetailQuery;
}) {
  const { at, projector, text, theme, detail } = deps;
  return function closeupDraw(
    g: CanvasRenderingContext2D,
    X: number,
    Y: number,
    W: number,
    H: number,
    c: Corner,
    list: Segment[],
  ): void {
    const lines: [number, number, number][][] = list.map((s) => {
      const p: [number, number, number][] = [];
      for (let x = c.a; x <= c.b; x += 3) {
        const px = at(s, s.c.pos_x, x),
          py = at(s, s.c.pos_y, x);
        if (px != null) p.push([px, py, x]);
      }
      return p;
    });
    const flat = lines.flat();
    if (!flat.length) return;
    const P = projector(flat, X, Y, W, H, 30),
      TH = theme();
    lines.forEach((l, i) => {
      if (!l.length) return;
      const s = list[i];
      g.strokeStyle = s.color;
      g.lineWidth = 2;
      g.beginPath();
      l.forEach((p, j) => (j ? g.lineTo(...P(p[0], p[1])) : g.moveTo(...P(p[0], p[1]))));
      g.stroke();
      const d = detail(s, c.a, c.b);
      if (!d) return;
      const mark = (x: number | null, sq: boolean): void => {
        if (x == null) return;
        const p = l.find((q) => q[2] >= x);
        if (!p) return;
        const [u, v] = P(p[0], p[1]);
        g.fillStyle = s.color;
        g.beginPath();
        sq ? g.rect(u - 5, v - 5, 10, 10) : g.arc(u, v, 5, 0, 7);
        g.fill();
      };
      mark(d.brake, true);
      mark(d.full, false);
    });
    if (lines[0]?.length) {
      const [u, v] = P(lines[0][0][0], lines[0][0][1]);
      text(g, 'entry', u + 8, v - 8, 12, TH.fg, 600);
    }
  };
}
