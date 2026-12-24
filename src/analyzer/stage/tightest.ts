// The ◆ marks of a corner's tightest points: a dashed bar from edge to edge of the road, a
// diamond in the middle, and a label where there is room for it.
import type { TightPoint } from '../analysis/corner-geometry';
import type { RoadLine, createRoad } from '../replay/road';
import type { Labels } from './labels';

type MarkDeps = {
  road: ReturnType<typeof createRoad>;
  P: (x: number, y: number) => [number, number];
  mult: number;
  /** the lines the road was drawn for */
  lines: RoadLine[];
  colour: string;
  labels: Labels;
};

const LABEL = 'tightest point';
const LABEL_SIZE = 12;
const LABEL_RANK = 3;
const DIAMOND = 7;

export function drawTightestPoints(g: CanvasRenderingContext2D, points: TightPoint[], deps: MarkDeps): void {
  for (const { at } of points) {
    const { left, right } = deps.road.edgesAt(at, deps.mult, deps.lines);
    const middle: [number, number] = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
    drawMark(g, deps.P(...middle), deps.P(...left), deps.P(...right), deps);
  }
}

function drawMark(g: CanvasRenderingContext2D, [u, v]: [number, number], left: [number, number], right: [number, number], deps: MarkDeps): void {
  const { colour, labels } = deps;
  g.save();
  g.setLineDash([4, 5]);
  g.strokeStyle = colour;
  g.globalAlpha = 0.8;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(...left);
  g.lineTo(...right);
  g.stroke();
  g.globalAlpha = 1;
  g.setLineDash([]);
  g.beginPath();
  g.moveTo(u, v - DIAMOND);
  g.lineTo(u + DIAMOND, v);
  g.lineTo(u, v + DIAMOND);
  g.lineTo(u - DIAMOND, v);
  g.closePath();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(0,0,0,.75)';
  g.stroke();
  g.fillStyle = colour;
  g.fill();
  g.restore();
  labels.keepClear([u - DIAMOND, v - DIAMOND, 2 * DIAMOND, 2 * DIAMOND]);
  // beside whichever end of the bar has room
  const outer = Math.hypot(left[0] - u, left[1] - v) > Math.hypot(right[0] - u, right[1] - v) ? right : left;
  labels.add({ text: LABEL, x: outer[0], y: outer[1], colour, size: LABEL_SIZE, rank: LABEL_RANK });
}
