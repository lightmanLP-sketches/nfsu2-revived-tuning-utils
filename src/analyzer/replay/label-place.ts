// Finds a place for a label by a car: clear of the cars and of the labels already there,
// near its car, and inside the picture. With several cars close together the near places
// run out, so it looks further out, then at a smaller label, and only then lets them overlap.
export type Box = [x: number, y: number, width: number, height: number];

const MARGIN = 3;
/** space kept between a label and the picture edge */
const EDGE = 2;
/** gaps between car and label, nearest first */
const DISTANCES = [16, 34, 56, 82, 112];
/** directions from the car, above and below first */
const DIRECTIONS: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

const sharedArea = (a: Box, b: number[]): number =>
  Math.max(0, Math.min(a[0] + a[2] + MARGIN, b[0] + b[2]) - Math.max(a[0] - MARGIN, b[0])) *
  Math.max(0, Math.min(a[1] + a[3] + MARGIN, b[1] + b[3]) - Math.max(a[1] - MARGIN, b[1]));

export const covered = (box: Box, taken: number[][]): number => taken.reduce((sum, other) => sum + sharedArea(box, other), 0);

export interface Place {
  box: Box;
  /** which of the sizes it has */
  size: number;
}

/**
 * `sizes` from the wanted size to the smallest. `before` is where this label was on the last
 * frame, from its car: it stays there while that is free, so it does not jump about.
 */
export function placeLabel(car: { u: number; v: number }, sizes: [number, number][], area: Box, taken: number[][], before?: Place & { car: { u: number; v: number } }): Place {
  const [X, Y, W, H] = area;
  if (before && before.size < sizes.length) {
    const [w, h] = sizes[before.size];
    const box: Box = [car.u + before.box[0] - before.car.u, car.v + before.box[1] - before.car.v, w, h];
    const isInside = box[0] >= X + EDGE && box[1] >= Y + EDGE && box[0] + w <= X + W - EDGE && box[1] + h <= Y + H - EDGE;
    if (isInside && !covered(box, taken)) return { box, size: before.size };
  }
  const inside = (value: number, from: number, length: number, size: number): number => Math.max(from + EDGE, Math.min(from + length - size - EDGE, value));
  let best: (Place & { cost: number }) | null = null;
  for (const [size, [w, h]] of sizes.entries())
    for (const distance of DISTANCES)
      for (const [dx, dy] of DIRECTIONS) {
        const box: Box = [
          inside(car.u - w / 2 + dx * (w / 2 + distance), X, W, w),
          inside(car.v - h / 2 + dy * (h / 2 + distance), Y, H, h),
          w, h,
        ];
        const cost = covered(box, taken);
        if (!cost) return { box, size };
        if (!best || cost < best.cost) best = { box, size, cost };
      }
  return best ?? { box: [car.u, car.v, ...sizes[0]], size: 0 };
}
