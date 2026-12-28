// A piece of the city around a free roam drive: the streets that lead off the one driven, cut
// from the game's own road network (game-tracks.ts). From every place where the drive touches a
// road the joints of the network are followed a short way out, so the turns of a crossing come
// along whole; a street ends before the next crossing, and its lanes end on one straight line.
import type { RoadPoint, StreetNetwork } from './game-tracks';
import { catmullRom } from './catmull-rom';

/** A place of the drive with the road under it: how far it reaches to the right (negative) and left of the car. */
export interface DrivenPlace {
  x: number;
  y: number;
  z: number;
  /** unit vector of the way driven */
  alongX: number;
  alongY: number;
  right: number;
  left: number;
}

/** The middle and the width of a piece of street, one place after the other. */
export type StreetStrip = [x: number, y: number, width: number][];

interface Place extends RoadPoint {
  alongX: number;
  alongY: number;
}

/** m between the places a road is looked at */
const STEP_M = 6;
/** m a street goes on from the road driven; a crossing is always finished, with this much street after it */
const REACH_M = 38;
const AFTER_CROSSING_M = 14;
/** and no way is followed further than this (m), as downtown one crossing runs into the next */
const FURTHEST_M = 110;
/** m of height within which two roads are on one level */
const LEVEL_M = 4.5;
/** roads within this distance (m) of a place that run another way make it part of a crossing */
const CROSSING_M = 22;
/** the cosine from which two roads run the same way */
const SAME_WAY = 0.94;
/** the other carriageway belongs to the street up to this much ground (m) between the two */
const MEDIAN_M = 12;
/** m along the drive that one of its places stands for, either way */
const BESIDE_M = 5;
const EDGE_M = 1;
/** a road that sticks out of the one driven by less (m) is the same road, drawn a little differently */
const COVERED_M = 2.5;
/** lanes that end this near to each other (m) end on one line */
const ONE_CUT_M = 25;
const KERB_M = 3;
/** a shorter strip (m) says nothing */
const SHORTEST_M = 12;
const CELL_M = 40;

/** Things by where they are, to find those near a place. */
class Grid<T extends { x: number; y: number }> {
  private readonly cells = new Map<string, T[]>();

  add(item: T): void {
    const key = Math.floor(item.x / CELL_M) + ',' + Math.floor(item.y / CELL_M);
    const cell = this.cells.get(key);
    if (cell) cell.push(item);
    else this.cells.set(key, [item]);
  }

  /** Everything up to CELL_M away, and some of what is further. */
  *near({ x, y }: { x: number; y: number }): Generator<T> {
    const [column, row] = [Math.floor(x / CELL_M), Math.floor(y / CELL_M)];
    for (let i = column - 1; i <= column + 1; i++) for (let j = row - 1; j <= row + 1; j++) yield* this.cells.get(i + ',' + j) ?? [];
  }

  has(at: { x: number; y: number }): boolean {
    return !this.near(at).next().done;
  }
}

type Way = Pick<Place, 'alongX' | 'alongY'>;
const sameWay = (a: Way, b: Way): number => a.alongX * b.alongX + a.alongY * b.alongY;
const metres = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** m ahead of a place, and to its left. */
function seenFrom({ x, y, alongX, alongY }: Way & { x: number; y: number }, node: Node): { ahead: number; offset: number } {
  const [dx, dy] = [node.x - x, node.y - y];
  return { ahead: dx * alongX + dy * alongY, offset: alongX * dy - alongY * dx };
}

/** A node of the network: a place of a road, with where it can be left for. */
interface Node extends Place {
  road: number;
  links: Node[];
  /** m from the road driven; infinite where the piece does not reach */
  away: number;
  /** m of clear street since the last crossing on the way here */
  clearFor: number;
  isCovered: boolean;
}

/** The ends of a strip that were cut, and may have to move back to end on one line with others. */
interface CutEnd {
  strip: Node[];
  isLast: boolean;
}

export function cutStreets(network: StreetNetwork, drive: readonly DrivenPlace[]): StreetStrip[] {
  const driven = new Grid<DrivenPlace>();
  drive.forEach((place) => driven.add(place));
  const roads = nodesNear(network, driven);
  const nodes = new Grid<Node>();
  for (const road of roads.values()) road.forEach((node) => nodes.add(node));

  const reached = follow([...roads.values()].flat().filter((node) => touches(node, driven)), nodes);
  const strips = [...roads.values()].flatMap((road) => runsOf(road, reached)).filter((strip) => !strip.every(({ isCovered }) => isCovered));
  return joined(trimmed(strips, reached).filter(isWorthwhile), driven).map(widths);
}

/**
 * The strips whose ground hangs together with the road driven. The network also joins roads across
 * open ground of a crossing, which it does not describe: a street behind such a gap would float.
 */
function joined(strips: Node[][], driven: Grid<DrivenPlace>): Node[][] {
  const kept = new Grid<Node>();
  const isOn = (ground: Way & { x: number; y: number; z: number }, right: number, left: number, node: Node): boolean => {
    if (Math.abs(ground.z - node.z) > LEVEL_M) return false;
    const { ahead, offset } = seenFrom(ground, node);
    // how far the strip itself reaches towards the side of that ground
    const reach = Math.max(node.left, node.right) * Math.abs(sameWay(ground, node)) + EDGE_M;
    return Math.abs(ahead) <= BESIDE_M + EDGE_M && offset >= right - reach && offset <= left + reach;
  };
  const meets = (node: Node): boolean => {
    // the other carriageway belongs to the road driven, with the median between them
    if (!node.away) return true;
    for (const place of driven.near(node)) if (isOn(place, place.right, place.left, node)) return true;
    for (const other of kept.near(node)) if (isOn(other, -other.right, other.left, node)) return true;
    return false;
  };
  const found: Node[][] = [];
  for (let [rest, more] = [strips, true]; more;) {
    const next = rest.filter((strip) => strip.some(meets));
    next.flat().forEach((node) => kept.add(node));
    found.push(...next);
    more = next.length > 0;
    rest = rest.filter((strip) => !next.includes(strip));
  }
  return found;
}

/** Whether enough of a strip shows beside the road driven. */
function isWorthwhile(strip: Node[]): boolean {
  let shown = 0;
  for (let i = 1; i < strip.length; i++) if (!strip[i].isCovered) shown += metres(strip[i - 1], strip[i]);
  return shown >= SHORTEST_M;
}

/** The roads that pass near the drive, as linked places STEP_M apart. */
function nodesNear({ roads, joints }: StreetNetwork, driven: Grid<DrivenPlace>): Map<number, Node[]> {
  const found = new Map<number, Node[]>();
  /** the node at each of a road's own points */
  const atPoint = new Map<number, Node[]>();
  roads.forEach((points, road) => {
    if (points.length < 2 || !points.some((point, i) => driven.has(point) || (i > 0 && driven.has(middle(points[i - 1], point))))) return;
    const own: Node[] = [];
    const list: Node[] = [];
    const at = (i: number): RoadPoint => points[Math.max(0, Math.min(points.length - 1, i))];
    for (let i = 0; i < points.length; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const parts = i === points.length - 1 ? 1 : Math.max(1, Math.round(metres(p1, p2) / STEP_M));
      for (let part = 0; part < parts; part++) {
        const share = part / parts;
        const mix = (name: 'z' | 'left' | 'right'): number => p1[name] + (p2[name] - p1[name]) * share;
        list.push({
          x: catmullRom(p0.x, p1.x, p2.x, p3.x, share), y: catmullRom(p0.y, p1.y, p2.y, p3.y, share),
          z: mix('z'), left: mix('left'), right: mix('right'), alongX: 0, alongY: 0, road, links: [], away: Infinity, clearFor: 0, isCovered: false,
        });
        if (!part) own.push(list[list.length - 1]);
      }
    }
    list.forEach((node, i) => {
      const [before, after] = [list[Math.max(0, i - 1)], list[Math.min(list.length - 1, i + 1)]];
      const length = metres(before, after) || 1;
      [node.alongX, node.alongY] = [(after.x - before.x) / length, (after.y - before.y) / length];
      if (i) link(list[i - 1], node);
    });
    found.set(road, list);
    atPoint.set(road, own);
  });
  for (const [road, point, otherRoad, otherPoint] of joints) {
    const [a, b] = [atPoint.get(road)?.[point], atPoint.get(otherRoad)?.[otherPoint]];
    if (a && b) link(a, b);
  }
  return found;
}

const middle = (a: RoadPoint, b: RoadPoint): { x: number; y: number } => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function link(a: Node, b: Node): void {
  a.links.push(b);
  b.links.push(a);
}

/** Whether a place is on the road driven or on its other carriageway; notes when the drawn road covers all of it. */
function touches(node: Node, driven: Grid<DrivenPlace>): boolean {
  let isTouched = false;
  for (const place of driven.near(node)) {
    if (Math.abs(place.z - node.z) > LEVEL_M) continue;
    const { ahead, offset } = seenFrom(place, node);
    if (Math.abs(ahead) > BESIDE_M) continue;
    if (offset >= place.right - EDGE_M && offset <= place.left + EDGE_M) isTouched = true;
    const turn = sameWay(node, place);
    if (Math.abs(turn) < SAME_WAY) continue;
    const [toRight, toLeft] = turn > 0 ? [node.right, node.left] : [node.left, node.right];
    const [from, to] = [offset - toRight, offset + toLeft];
    if (from <= place.left + MEDIAN_M && to >= place.right - MEDIAN_M) isTouched = true;
    if (from >= place.right - COVERED_M && to <= place.left + COVERED_M) node.isCovered = true;
  }
  return isTouched;
}

/** Follows the network from the places touched: out of the crossing, a short way down each street, and never into the next one. */
function follow(from: Node[], nodes: Grid<Node>): Set<Node> {
  const clear = new Map<Node, boolean>();
  const isClear = (node: Node): boolean => {
    const known = clear.get(node);
    if (known !== undefined) return known;
    let answer = true;
    for (const other of nodes.near(node))
      if (Math.abs(other.z - node.z) <= LEVEL_M && metres(other, node) <= CROSSING_M && Math.abs(sameWay(other, node)) < SAME_WAY) {
        answer = false;
        break;
      }
    clear.set(node, answer);
    return answer;
  };
  const reached = new Set(from);
  from.forEach((node) => (node.away = 0));
  // every step is a few metres, so going outwards round by round is near enough to the shortest way
  let edge = from;
  while (edge.length) {
    const next = new Set<Node>();
    for (const node of edge)
      for (const other of node.links) {
        const step = metres(node, other);
        const away = node.away + step;
        const clearFor = isClear(other) ? node.clearFor + step : 0;
        const isFar = away > FURTHEST_M || (away > REACH_M && clearFor > AFTER_CROSSING_M);
        if (isFar || away >= other.away || (node.clearFor > 0 && !clearFor)) continue;
        [other.away, other.clearFor] = [away, clearFor];
        reached.add(other);
        next.add(other);
      }
    edge = [...next];
  }
  return reached;
}

/** The parts of a road that belong to the piece. */
function runsOf(road: Node[], reached: Set<Node>): Node[][] {
  const runs: Node[][] = [];
  let run: Node[] = [];
  for (const node of [...road, null]) {
    if (node && reached.has(node)) {
      run.push(node);
      continue;
    }
    if (run.length > 1) runs.push(run);
    run = [];
  }
  return runs;
}

/** Ends the lanes of each street on one line, at the lane that is the shortest. */
function trimmed(strips: Node[][], reached: Set<Node>): Node[][] {
  const open: CutEnd[] = [];
  for (const strip of strips)
    for (const isLast of [false, true]) {
      const end = strip[isLast ? strip.length - 1 : 0];
      // where a joint leads on to another road of the piece nothing was cut
      if (end.away > 0 && !end.links.some((other) => other.road !== end.road && reached.has(other) && other.away >= end.away)) open.push({ strip, isLast });
    }
  const endOf = ({ strip, isLast }: CutEnd): Node => strip[isLast ? strip.length - 1 : 0];
  /** the way out of the piece at an end */
  const outOf = (cut: CutEnd): Way => {
    const { alongX, alongY } = endOf(cut);
    return cut.isLast ? { alongX, alongY } : { alongX: -alongX, alongY: -alongY };
  };
  const cuts = new Map<CutEnd, number>();
  for (const cut of open) {
    const [end, out] = [endOf(cut), outOf(cut)];
    let back = 0;
    for (const other of open) {
      const [otherEnd, otherOut] = [endOf(other), outOf(other)];
      if (other === cut || Math.abs(otherEnd.z - end.z) > LEVEL_M || sameWay(out, otherOut) < SAME_WAY) continue;
      const [dx, dy] = [otherEnd.x - end.x, otherEnd.y - end.y];
      const ahead = dx * out.alongX + dy * out.alongY;
      const sideways = Math.abs(out.alongX * dy - out.alongY * dx);
      const isBeside = sideways <= Math.max(end.left, end.right) + Math.max(otherEnd.left, otherEnd.right) + KERB_M;
      if (isBeside && ahead > -ONE_CUT_M) back = Math.min(back, ahead);
    }
    cuts.set(cut, back);
  }
  for (const [cut, back] of cuts) if (back < 0) shorten(cut, -back);
  return strips.filter((strip) => strip.length > 1);
}

/** Takes `length` metres off an end of a strip, measured straight along the way out. */
function shorten({ strip, isLast }: CutEnd, length: number): void {
  const end = strip[isLast ? strip.length - 1 : 0];
  const { alongX, alongY } = end;
  const beyond = (node: Node): number => length - Math.abs((end.x - node.x) * alongX + (end.y - node.y) * alongY);
  while (strip.length > 1) {
    const [last, before] = isLast ? [strip[strip.length - 1], strip[strip.length - 2]] : [strip[0], strip[1]];
    const [over, under] = [beyond(last), -beyond(before)];
    if (over <= 0) return;
    if (isLast) strip.pop();
    else strip.shift();
    if (under < 0) continue;
    const share = over / (over + under || 1);
    const mix = (a: number, b: number): number => a + (b - a) * share;
    const cut: Node = { ...last, x: mix(last.x, before.x), y: mix(last.y, before.y), left: mix(last.left, before.left), right: mix(last.right, before.right) };
    if (isLast) strip.push(cut);
    else strip.unshift(cut);
    return;
  }
}

/** A road's points need not be in its middle: a strip's are. */
const widths = (strip: Node[]): StreetStrip =>
  strip.map(({ x, y, alongX, alongY, left, right }) => {
    const shift = (left - right) / 2;
    return [x - alongY * shift, y + alongX * shift, left + right];
  });
