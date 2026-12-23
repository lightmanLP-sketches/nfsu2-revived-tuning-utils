// The numbered pins of the key moments, on the replay and on the maps. Pins that would
// cover each other share one, which says how many it holds.
import type { CanvasText } from '../contracts';
import type { ReplayMoment } from '../model';

const PIN = '#ffb020';

export interface PinCluster<T> {
  x: number;
  y: number;
  list: T[];
}

export function clusterMarks<T extends { x: number; y: number }>(items: T[], radius: number): PinCluster<T>[] {
  const clusters: PinCluster<T>[] = [];
  for (const item of items) {
    const near = clusters.find((cluster) => (cluster.x - item.x) ** 2 + (cluster.y - item.y) ** 2 < radius * radius);
    if (!near) {
      clusters.push({ x: item.x, y: item.y, list: [item] });
      continue;
    }
    near.list.push(item);
    const count = near.list.length;
    near.x = (near.x * (count - 1) + item.x) / count;
    near.y = (near.y * (count - 1) + item.y) / count;
  }
  return clusters;
}

export function drawMarkPin(g: CanvasRenderingContext2D, text: CanvasText, edge: string, x: number, y: number, moments: Pick<ReplayMoment, 'n'>[]): void {
  const isShared = moments.length > 1;
  const radius = isShared ? 11 : 8;
  g.fillStyle = PIN;
  g.strokeStyle = edge;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(x, y, radius, 0, 7);
  g.fill();
  g.stroke();
  if (isShared) {
    g.strokeStyle = PIN;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, radius + 3.5, 0, 7);
    g.stroke();
  }
  text(g, isShared ? moments.length + '×' : String(moments[0].n), x, y + 4, isShared ? 11 : 12, '#111', 800, 'center');
}
