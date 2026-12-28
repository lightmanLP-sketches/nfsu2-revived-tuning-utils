import { canonicalRouteName } from '@nfsu2/common/telemetry/track-names';

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function nearestPoint(
  points: readonly (readonly number[])[],
  x: number,
  y: number,
  from: number,
  to: number,
): { i: number; d: number } {
  let best = from;
  let bestDistance = Infinity;
  const start = Math.max(0, from);
  const end = Math.min(points.length, to);
  for (let index = start; index < end; index++) {
    const squared = (points[index][0] - x) ** 2 + (points[index][1] - y) ** 2;
    if (squared < bestDistance) {
      bestDistance = squared;
      best = index;
    }
  }
  return { i: best, d: Math.sqrt(bestDistance) };
}

/** How far a place is on the way from one point to the next: 0 at the first, 1 at the second, -1 as far before it. */
export function shareAlong(from: readonly number[], to: readonly number[], x: number, y: number): number {
  const [stepX, stepY] = [to[0] - from[0], to[1] - from[1]];
  const lengthSquared = stepX ** 2 + stepY ** 2;
  return lengthSquared ? Math.max(-1, Math.min(1, ((x - from[0]) * stepX + (y - from[1]) * stepY) / lengthSquared)) : 0;
}

interface RaceLike {
  kind?: string;
  name?: string;
  reverse?: boolean;
}

interface RaceMessageLike {
  race?: RaceLike;
  state?: { roam?: boolean };
}

export function raceKey(message: RaceMessageLike): string | null {
  const race = message.race;
  return race && race.kind && race.kind !== 'none' && race.name
    ? `${race.name.trim()}|${race.reverse ? 'r' : 'f'}`
    : null;
}

export function raceKind(message: RaceMessageLike): string {
  const race = message.race;
  return race && race.kind && race.kind !== 'none' ? race.kind : '';
}

export function isInRace(message: RaceMessageLike): boolean {
  const race = message.race;
  return Boolean(race && race.kind && race.kind !== 'none' && race.kind !== 'roam' && !(message.state && message.state.roam));
}

export function routeLabel(record: LapRecord): string {
  const canonical = canonicalRouteName(record.rkey, undefined, ' (reverse)');
  if (canonical) return canonical;
  if (!record.race) return 'Lap without race data';
  const name = record.race.replace(/\|[rf]$/, '');
  return /\|r$/.test(record.race) && !/\brev(erse|ersed)?\b/i.test(name)
    ? name + ' (reverse)'
    : name;
}

export function lapLabel(record: LapRecord): string {
  return record.name || routeLabel(record);
}
