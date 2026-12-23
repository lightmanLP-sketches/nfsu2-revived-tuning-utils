// The ◆ marks of a corner's tightest points: a dashed bar across the road, a diamond,
// and a label outside the road on whichever side keeps it on the canvas.
import type { TightPoint } from '../analysis/corner-geometry';
import { type CentrePoint, TrackCentre } from '../replay/track-centre';
import type { createRoad } from '../replay/road';

type MarkDeps = {
  road: ReturnType<typeof createRoad>;
  P: (x: number, y: number) => [number, number];
  /** half the drawn road, px */
  half: number;
  width: number;
  height: number;
  colour: string;
  label: (g: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string, align: CanvasTextAlign) => void;
};

const LABEL = 'TIGHTEST POINT';
const LABEL_GAP = 14;
/** room the label needs to stay on the canvas */
const LABEL_ROOM = { x: 90, top: 20, bottom: 10 };
const DIAMOND = 9;

export function drawTightestPoints(g: CanvasRenderingContext2D, points: TightPoint[], deps: MarkDeps): void {
  const centre: CentrePoint[] | null = deps.road.gameRoad();
  for (const { at } of points) {
    const frame = deps.road.refFrame(at);
    const [x, y] = centre ? centre[TrackCentre.nearest(centre, frame.x, frame.y, null)] : [frame.x, frame.y];
    drawMark(g, deps.P(x, y), [frame.nx, -frame.ny], deps);
  }
}

function drawMark(g: CanvasRenderingContext2D, [u, v]: [number, number], [nx, ny]: [number, number], deps: MarkDeps): void {
  const { half, width, height, colour, label } = deps;
  g.save();
  g.setLineDash([6, 5]);
  for (const [stroke, thickness] of [['#000a', 2.5], [colour, 1.6]] as const) {
    g.strokeStyle = stroke;
    g.lineWidth = thickness;
    g.beginPath();
    g.moveTo(u - nx * half, v - ny * half);
    g.lineTo(u + nx * half, v + ny * half);
    g.stroke();
  }
  g.setLineDash([]);
  g.beginPath();
  g.moveTo(u, v - DIAMOND);
  g.lineTo(u + DIAMOND, v);
  g.lineTo(u, v + DIAMOND);
  g.lineTo(u - DIAMOND, v);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = '#000';
  g.stroke();
  const reach = half + LABEL_GAP;
  const isOnCanvas = (side: number): boolean => {
    const [x, y] = [u + side * nx * reach, v + side * ny * reach];
    return x >= LABEL_ROOM.x && x <= width - LABEL_ROOM.x && y >= LABEL_ROOM.top && y <= height - LABEL_ROOM.bottom;
  };
  const side = isOnCanvas(1) ? 1 : -1;
  const across = side * nx;
  label(g, LABEL, u + across * reach, v + side * ny * reach + 4, colour, Math.abs(across) < 0.35 ? 'center' : across > 0 ? 'left' : 'right');
  g.restore();
}
