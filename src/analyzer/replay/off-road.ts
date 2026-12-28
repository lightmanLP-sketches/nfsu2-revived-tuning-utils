// The pop-up by a car that leaves the road: how many wheels were off, and on what.
// A car with a wheel left on the road is still within the track, so only a car with
// none on it is called off road; two or three wheels off get a quieter label.
import type { CanvasText } from '../contracts';
import type { RunColumns, Segment } from '../model';
import { isAirSurface, isMissingSurface } from '../analysis/surfaces';
import { type Box, type Place, placeLabel } from './label-place';
import { offRoadSurfaces } from './road-surface';

/** What the player calls off the track: kerbs (COBBLESTONE) and rough patches of road are part of it. */
const BESIDE_THE_ROAD: Record<string, string> = {
  GRASS: 'grass', DIRT: 'dirt', GRAVEL: 'gravel', SIDEWALK: 'sidewalk', DEEP_WATER: 'water', WATER: 'water',
};
const WHEELS = [0, 1, 2, 3];
const FEWEST_WHEELS = 2;
/** how long the label stays after the wheels are back, so that a short cut can be read */
const HOLD_S = 0.6;
const FADE_S = 0.25;
/** shorter than this is a wheel brushing the edge, or one odd sample */
const SHORTEST_S = 0.08;
/** a wheel in the air counts as where it last touched, for this long */
const LONGEST_HOP_S = 0.5;

export interface OffRoadMoment {
  /** 2, 3 or 4 */
  wheels: number;
  /** the surface under most of those wheels, in plain words */
  surface: string;
  /** 1 while it happens, down to 0 as the label fades */
  strength: number;
}

type Lap = { t: ArrayLike<number>; c: RunColumns };

/** The surfaces beside the road on this route; one the track itself is laid with is left out. */
export const besideTheRoad = (laps: Segment[]): Set<string> =>
  new Set([...offRoadSurfaces(laps as Parameters<typeof offRoadSurfaces>[0])].filter((surface) => surface in BESIDE_THE_ROAD));

/** The surface a wheel is on, or was on when it left the ground a moment ago. */
function surfaceOf({ t, c }: Lap, wheel: number, sample: number): string {
  const surfaces = c['wheel_surface_' + wheel];
  for (let i = sample; i >= 0 && t[sample] - t[i] <= LONGEST_HOP_S; i--) {
    const surface = String(surfaces?.[i] ?? '');
    if (!isAirSurface(surface)) return isMissingSurface(surface) ? '' : surface;
  }
  return '';
}

/** Fills `out` with the wheels off at this sample (count alone when `out` is null). */
const wheelsOffInto = (lap: Lap, sample: number, beside: Set<string>, out: string[] | null): number => {
  let count = 0;
  if (out) out.length = 0;
  for (const wheel of WHEELS) {
    const surface = surfaceOf(lap, wheel, sample);
    if (!beside.has(surface)) continue;
    count++;
    if (out) out.push(surface);
  }
  return count;
};

function mostCommon(surfaces: string[]): string {
  let best = surfaces[0],
    top = 0;
  for (const surface of surfaces) {
    let count = 0;
    for (const other of surfaces) if (other === surface) count++;
    if (count > top) {
      top = count;
      best = surface;
    }
  }
  return best;
}

/** What the label by this car says at a sample; null while it is on the road. */
export function offRoadMoment(lap: Lap, sample: number, beside: Set<string>): OffRoadMoment | null {
  if (!beside.size || !lap.c.wheel_surface_0) return null;
  const { t } = lap;
  const isStillOff = wheelsOffInto(lap, sample, beside, null) >= FEWEST_WHEELS;
  const scratch: string[] = [];
  // from the newest sample back: the first stay that lasted long enough, most wheels first
  const longEnough = (fewest: number): { surface: string; ended: number } | null => {
    let ended = -1;
    let surfaces: string[] = [];
    for (let i = sample; i >= 0; i--) {
      const offCount = wheelsOffInto(lap, i, beside, scratch);
      if (offCount >= fewest) {
        if (ended < 0) ended = i;
        for (const surface of scratch) surfaces.push(surface);
        if (t[ended] - t[i] >= SHORTEST_S) return { surface: mostCommon(surfaces), ended };
      } else {
        ended = -1;
        surfaces = [];
        if (t[sample] - t[i] > HOLD_S) return null;
      }
    }
    return null;
  };
  for (let wheels = WHEELS.length; wheels >= FEWEST_WHEELS; wheels--) {
    const stay = longEnough(wheels);
    if (!stay) continue;
    const since = t[sample] - t[stay.ended];
    if (since >= HOLD_S) continue;
    return { wheels, surface: BESIDE_THE_ROAD[stay.surface], strength: isStillOff ? 1 : Math.min(1, (HOLD_S - since) / FADE_S) };
  }
  return null;
}

export const offRoadText = ({ wheels, surface }: OffRoadMoment): { title: string; detail: string } =>
  wheels === WHEELS.length
    ? { title: 'OFF ROAD', detail: 'all 4 wheels · ' + surface }
    : { title: wheels + ' WHEELS OFF', detail: surface };

const OFF_COLOUR = '#ff5a1f';
const PARTLY_COLOUR = '#ffb020';
const DARK = '#14161b';
const LIGHT = '#f3f4f6';
const FONT = 'px BBX,system-ui,sans-serif';
/** a label further from its car than this gets a line to it */
const NEAR_PX = 24;

export type LabelPlace = Place & { car: { u: number; v: number } };

/** Draws the label by the car, clear of the boxes already taken, and adds its own box to them. */
export function drawOffRoadLabel(
  g: CanvasRenderingContext2D,
  text: CanvasText,
  moment: OffRoadMoment,
  car: { u: number; v: number; colour: string },
  area: Box,
  taken: number[][],
  /** one line only: for when several cars are off at once */
  isShort: boolean,
  before?: LabelPlace,
): LabelPlace {
  const { title, detail } = offRoadText(moment);
  const isOff = moment.wheels === WHEELS.length;
  const titleSize = isOff ? 15 : 12;
  const widthOf = (value: string, font: string): number => {
    g.font = font;
    return Math.ceil(g.measureText(value).width);
  };
  const short: [number, number] = [widthOf(title, '800 11' + FONT) + 14, 17];
  const full: [number, number] = [Math.max(widthOf(title, '800 ' + titleSize + FONT), widthOf(detail, '700 11' + FONT)) + 20, isOff ? 36 : 30];
  const sizes = isShort ? [short] : [full, short];
  const place = placeLabel(car, sizes, area, taken, before);
  const { box } = place;
  const [x, y, w, h] = box;
  taken.push(box);
  const alpha = g.globalAlpha;
  g.globalAlpha = alpha * moment.strength;
  const nearestX = Math.max(x, Math.min(x + w, car.u));
  const nearestY = Math.max(y, Math.min(y + h, car.v));
  if (Math.hypot(nearestX - car.u, nearestY - car.v) > NEAR_PX) {
    g.strokeStyle = car.colour;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(car.u, car.v);
    g.lineTo(nearestX, nearestY);
    g.stroke();
  }
  g.fillStyle = isOff ? OFF_COLOUR : DARK;
  g.fillRect(x, y, w, h);
  g.strokeStyle = isOff ? DARK : PARTLY_COLOUR;
  g.lineWidth = isOff ? 1 : 2;
  g.strokeRect(x, y, w, h);
  // whose label it is, when several cars are close together
  g.fillStyle = car.colour;
  g.fillRect(x, y, 4, h);
  const ink = isOff ? DARK : PARTLY_COLOUR;
  const middle = x + w / 2 + 2;
  if (sizes[place.size] === full) {
    text(g, title, middle, y + titleSize + 2, titleSize, ink, 800, 'center');
    text(g, detail, middle, y + h - 6, 11, isOff ? DARK : LIGHT, 700, 'center');
  } else text(g, title, middle, y + 12.5, 11, ink, 800, 'center');
  g.globalAlpha = alpha;
  return { ...place, car: { u: car.u, v: car.v } };
}
