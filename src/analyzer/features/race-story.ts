// The race story: your place and the gaps to the cars around you through a whole
// race, from what the game reports with every sample of it.
import type { Run } from '../model';

export interface StoryPoint {
  time: number;
  place: number | null;
  /** seconds to the car ahead and to the car behind; null when there is none */
  gapAhead: number | null;
  gapBehind: number | null;
}
export interface PlaceChange {
  time: number;
  from: number;
  to: number;
}
export interface RaceStory {
  points: StoryPoint[];
  changes: PlaceChange[];
  laps: { time: number; lap: number }[];
  /** the last place seen on the track: at least this many cars raced */
  lastPlace: number;
  finish: number | null;
}

const POINT_EVERY_S = 0.2;
const MIN_POINTS = 20;
/** two cars side by side swap places for a moment: that is not a pass */
const FLICKER_S = 1.5;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const seconds = (value: unknown): number | null => (isNumber(value) ? value / 1000 : null);

/** Leaves out a place that flickers back at once. */
function realChanges(changes: PlaceChange[]): PlaceChange[] {
  const flicker = new Set<PlaceChange>();
  for (let i = 0; i + 1 < changes.length; i++) {
    const [change, next] = [changes[i], changes[i + 1]];
    if (!flicker.has(change) && next.time - change.time < FLICKER_S && next.to === change.from && next.from === change.to) {
      flicker.add(change);
      flicker.add(next);
    }
  }
  return changes.filter((change) => !flicker.has(change));
}

function buildStory(run: Run): RaceStory | null {
  const { race_position: places, race_time_s: times, race_gap_ahead_ms: ahead, race_gap_behind_ms: behind, lap: lapColumn } = run.c;
  // Without a gap there was nobody to race: an online race always reports one.
  const hasRivals = [ahead, behind].some((column) => column?.some(isNumber));
  if (!places || !times || !hasRivals) return null;
  const flag = run.c.state_finished?.indexOf(1) ?? -1;
  const end = flag >= 0 ? flag : run.n - 1;
  const points: StoryPoint[] = [];
  const changes: PlaceChange[] = [];
  const laps: RaceStory['laps'] = [];
  let place: number | null = null;
  let lap: number | null = null;
  let lastPlace = 1;
  for (let i = 0; i <= end; i++) {
    const time = times[i];
    if (!isNumber(time) || time <= 0) continue;
    const placeNow = places[i];
    const lapNow = lapColumn?.[i];
    if (isNumber(placeNow) && placeNow > 0) {
      if (place !== null && placeNow !== place) changes.push({ time, from: place, to: placeNow });
      place = placeNow;
      lastPlace = Math.max(lastPlace, placeNow);
    }
    if (isNumber(lapNow)) {
      if (lap !== null && lapNow > lap) laps.push({ time, lap: lapNow });
      lap = lapNow;
    }
    const previous = points[points.length - 1];
    if (!previous || time - previous.time >= POINT_EVERY_S || i === end)
      points.push({ time, place, gapAhead: seconds(ahead?.[i]), gapBehind: seconds(behind?.[i]) });
  }
  if (points.length < MIN_POINTS) return null;
  // Somebody behind you in last place still counts as a car.
  if (points.some((point) => point.place === lastPlace && point.gapBehind !== null)) lastPlace++;
  return { points, changes: realChanges(changes), laps, lastPlace, finish: points[points.length - 1].place };
}

const storyCache = new WeakMap<Run, RaceStory | null>();

/** The story of a recording made in an online race, or null. */
export function raceStoryOf(run: Run): RaceStory | null {
  if (!storyCache.has(run)) storyCache.set(run, buildStory(run));
  return storyCache.get(run) ?? null;
}
