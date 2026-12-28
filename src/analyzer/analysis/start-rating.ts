// How good a race start was, against the best one with the same car and tune: a share of its
// time, and where along the first 100 m the difference was made. Other cars and tunes are
// other limits, and what the game's physics would allow is not known, so neither is rated.
import type { RaceStart } from './race-start';

export interface StartPhase {
  name: string;
  /** seconds this start took for it */
  took: number;
  /** seconds more than the best start; below 0 where it was quicker */
  behind: number;
}
export interface StartRating {
  best: RaceStart;
  /** 1 for the best start, 0.95 when the best took 95% of its time */
  share: number;
  /** they add up to the time to 100 m */
  phases: StartPhase[];
}

/** the quickest start needs one other to say anything */
const FEWEST = 2;

type Timed = RaceStart & { movedAt: number; to10: number; to50: number; to100: number };
const isTimed = (start: RaceStart): start is Timed => [start.movedAt, start.to10, start.to50, start.to100].every((time) => time !== null);

const phasesOf = (start: Timed): [name: string, seconds: number][] => [
  ['Until it rolls', start.movedAt],
  ['To 10 m', start.to10 - start.movedAt],
  ['10 to 50 m', start.to50 - start.to10],
  ['50 to 100 m', start.to100 - start.to50],
];

/** The ratings of the starts that can be rated; `kindOf` names what may be compared (car and tune). */
export function rateStarts(starts: RaceStart[], kindOf: (start: RaceStart) => string): Map<RaceStart, StartRating> {
  const groups = new Map<string, Timed[]>();
  for (const start of starts) {
    if (start.wasHit || !isTimed(start)) continue;
    const kind = kindOf(start);
    groups.set(kind, [...(groups.get(kind) ?? []), start]);
  }
  const ratings = new Map<RaceStart, StartRating>();
  for (const group of groups.values()) {
    if (group.length < FEWEST) continue;
    const best = group.reduce((a, b) => (b.to100 < a.to100 ? b : a));
    const ideal = phasesOf(best);
    for (const start of group)
      ratings.set(start, {
        best,
        share: best.to100 / start.to100,
        phases: phasesOf(start).map(([name, took], i) => ({ name, took, behind: took - ideal[i][1] })),
      });
  }
  return ratings;
}

/** What the recording shows the start did, in plain words; observations, not reasons. */
export function seenAt(start: RaceStart): string[] {
  const seen: string[] = [];
  const seconds = (value: number): string => value.toFixed(1) + ' s';
  if (start.throttleAt) seen.push('throttle ' + start.throttleAt.toFixed(2) + ' s after the go');
  if (start.lifted >= 0.05) seen.push('off the throttle ' + seconds(start.lifted));
  if (start.wheelspin !== null && start.wheelspin >= 0.1) seen.push('wheelspin ' + seconds(start.wheelspin));
  if (start.noseUp !== null && start.noseUp >= 0.1) seen.push('front wheels up ' + seconds(start.noseUp));
  if (start.hydraulics.length) seen.push('hydraulics: ' + start.hydraulics.join(', '));
  if (start.isNitrousRefilled) seen.push('nitrous refilled');
  return seen;
}
