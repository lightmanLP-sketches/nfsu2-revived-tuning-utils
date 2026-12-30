// A piece of the city around a free roam drive: the streets that lead off the one driven, cut
// from the game's own road network (game-tracks.ts). From every place where the drive touches a
// road the joints of the network are followed outwards, so the turns of a crossing come along
// whole. Nothing is cut off at a line: a street gets paler from the edge of the road driven on
// and is gone after FADE_M. How pale depends on the place alone, so lanes, turns and crossing
// streets that lie on each other are one ground without seams.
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

/** A piece of street that is one shade: the middle and the width at one place after the other. */
export interface StreetPart {
  /** 0 is the road's own colour, 1 the page's */
  fade: number;
  places: [x: number, y: number, width: number][];
}

interface Place extends RoadPoint {
  alongX: number;
  alongY: number;
}

/** m between the places a road is looked at */
const STEP_M = 4;
/** m from the edge of the road driven to where nothing is left of a street */
const FADE_M = 30;
/** a street that runs along beside the road is as pale after this way (m) as one that leads away is after FADE_M */
const FADE_ALONG_M = 75;
/** this much of either (m) still is the crossing: no fading there */
const CROSSING_M = 4;
/** where the game's road just ends (m from its end) it fades as well */
const FADE_END_M = 18;
/** gaps between two lanes narrower than twice this (m) are no gaps */
const GAP_M = 0.75;
/** the shades a street fades in; finer steps cannot be told apart */
const SHADES = 14;
/** m of height within which two roads are on one level */
const LEVEL_M = 4.5;
/** the cosine from which two roads run the same way */
const SAME_WAY = 0.94;
/** the other carriageway belongs to the street up to this much ground (m) between the two */
const MEDIAN_M = 12;
/** m along the drive that one of its places stands for, either way */
const BESIDE_M = 5;
const EDGE_M = 1;
/** a road that sticks out of the one driven by less (m) is the same road, drawn a little differently */
const COVERED_M = 2.5;
/** a shorter strip (m) says nothing */
const SHORTEST_M = 12;
/** m a road may lie beside a roundabout's circle and still be part of it */
const ROUND_M = 9;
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
  /** m of way from the road driven; infinite where the piece does not reach */
  away: number;
  /** how pale the street is here, 0 to 1: once it is gone it does not come back */
  fade: number;
  /** m from the edge of the road driven, straight over the ground */
  beside: number;
  isCovered: boolean;
  isRound: boolean;
}

export function cutStreets(network: StreetNetwork, drive: readonly DrivenPlace[]): StreetPart[] {
  const driven = new Grid<DrivenPlace>();
  drive.forEach((place) => driven.add(place));
  const roads = nodesNear(network, driven);
  const all = [...roads.values()].flat();
  const ground = roundsDriven(network.rounds ?? [], all.filter((node) => touches(node, driven)), all);
  all.forEach((node) => (node.beside = ground.has(node) ? 0 : besideDrive(node, driven)));
  // a roundabout is ground of its own, and its streets fade from it
  const round = new Grid<Node>();
  ground.forEach((node) => node.isRound && round.add(node));
  all.forEach((node) => (node.beside = Math.min(node.beside, besideRound(node, round))));

  const reached = follow([...ground]);
  const strips = [...roads.values()].flatMap((road) => runsOf(road, reached)).filter((strip) => !strip.every(({ isCovered }) => isCovered));
  return joined(strips.filter(isWorthwhile), driven).flatMap((strip) => partsOf(strip, reached)).sort((a, b) => b.fade - a.fade);
}

/** The places driven, and where they are on a roundabout all of it: its circle is never cut open. */
function roundsDriven(rounds: NonNullable<StreetNetwork['rounds']>, touched: Node[], all: Node[]): Set<Node> {
  const ground = new Set(touched);
  for (const [x, y, radius] of rounds) {
    const isOnIt = (node: Node): boolean => {
      const [dx, dy] = [node.x - x, node.y - y];
      const away = Math.hypot(dx, dy);
      const isAlong = Math.abs(dx * node.alongX + dy * node.alongY) < 0.5 * away;
      return Math.abs(away - radius) < ROUND_M && isAlong;
    };
    if (!touched.some(isOnIt)) continue;
    for (const node of all) if (isOnIt(node)) {
      node.isRound = true;
      ground.add(node);
    }
  }
  return ground;
}

/** m from the edge of the road driven; infinite further off than the piece reaches. */
function besideDrive(node: Node, driven: Grid<DrivenPlace>): number {
  let nearest = Infinity;
  for (const place of driven.near(node)) {
    if (Math.abs(place.z - node.z) > LEVEL_M) continue;
    const { ahead, offset } = seenFrom(place, node);
    const sideways = Math.max(0, offset - place.left, place.right - offset);
    nearest = Math.min(nearest, Math.hypot(Math.max(0, Math.abs(ahead) - BESIDE_M), sideways));
  }
  return nearest;
}

function besideRound(node: Node, round: Grid<Node>): number {
  let nearest = Infinity;
  for (const place of round.near(node)) nearest = Math.min(nearest, metres(place, node) - Math.max(place.left, place.right));
  return Math.max(0, nearest);
}

/** How pale a street is so far from the road driven, over the ground and along the way. */
function fadeOf(beside: number, away: number): number {
  const share = Math.max((beside - CROSSING_M) / (FADE_M - CROSSING_M), (away - CROSSING_M) / (FADE_ALONG_M - CROSSING_M));
  const clamped = Math.max(0, Math.min(1, share));
  // begins and ends gently
  return clamped * clamped * (3 - 2 * clamped);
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
          z: mix('z'), left: mix('left'), right: mix('right'), alongX: 0, alongY: 0, road, links: [], away: Infinity, fade: 1, beside: Infinity, isRound: false, isCovered: false,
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

/** Follows the network from the ground driven to where the streets are gone. */
function follow(from: Node[]): Set<Node> {
  const reached = new Set(from);
  from.forEach((node) => ([node.away, node.fade] = [0, 0]));
  // every step is a few metres, so going outwards round by round is near enough to the best way
  let edge = from;
  while (edge.length) {
    const next = new Set<Node>();
    for (const node of edge)
      for (const other of node.links) {
        const away = node.away + metres(node, other);
        const fade = Math.max(node.fade, fadeOf(other.beside, away));
        if (fade >= other.fade) continue;
        [other.away, other.fade] = [away, fade];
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

/** A strip in pieces of one shade each, every piece reaching a place into the next. */
function partsOf(strip: Node[], reached: Set<Node>): StreetPart[] {
  // a road's points need not be in its middle: a strip's are
  const places = strip.map(({ x, y, alongX, alongY, left, right }): StreetPart['places'][number] => {
    const shift = (left - right) / 2;
    return [x - alongY * shift, y + alongX * shift, left + right + 2 * GAP_M];
  });
  const isOpen = (end: Node): boolean => end.beside > CROSSING_M && !end.links.some((other) => other.road !== end.road && reached.has(other));
  const ends = [strip[0], strip[strip.length - 1]].filter(isOpen);
  const shades = strip.map((node) => {
    const toEnd = Math.min(...ends.map((end) => metres(node, end)));
    return Math.round(Math.max(node.fade, 1 - toEnd / FADE_END_M) * SHADES);
  });
  const parts: StreetPart[] = [];
  for (let from = 0; from < strip.length;) {
    let to = from;
    while (to + 1 < strip.length && shades[to + 1] === shades[from]) to++;
    if (shades[from] < SHADES) parts.push({ fade: shades[from] / SHADES, places: places.slice(Math.max(0, from - 1), to + 2) });
    from = to + 1;
  }
  return parts;
}
