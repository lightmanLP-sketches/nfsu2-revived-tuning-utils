// The game's own sectors: where its sector lines are on the reference lap, the
// time it gave each lap for a sector, and how consistent the laps are in each.
//
// A line is placed where the recordings crossed it (the middle of all crossings).
// Without crossings the track outline's shares of the lap are used, when the take
// carries them.
import type { ClampWindow, Run, RunColumns, Segment } from '../model';
import { mean, med } from '../format';

/** One sector line crossed, as the game reported it. */
export interface SectorCrossing {
  /** the sample recorded right after the line */
  sample: number;
  lap: number;
  /** 1 for the first sector; the last one ends at the finish line */
  sector: number;
  sectorCount: number;
  timeMs: number;
  /** a new best for that sector in the game's session */
  isSessionBest: boolean;
  /** false after a reset, a tow or autopilot in the lap */
  isClean: boolean;
}

/** The game's time for one sector of one lap. */
export interface GameSectorTime {
  time: number;
  isSessionBest: boolean;
  isClean: boolean;
}

export interface SectorConsistency {
  sector: number;
  best: number;
  typical: number;
  spread: number;
  /** typical minus best, seconds */
  toGain: number;
  laps: number;
}

export interface ConsistencyReport {
  sectors: SectorConsistency[];
  possible: number;
  typical: number;
  /** the sector with the most to gain, when that is worth a mention */
  weakest: SectorConsistency | null;
}

/** What the sectors read of the analyzer: the settings and the reference lap of the moment. */
interface SectorContext {
  readonly S: { gameSectors?: boolean };
  readonly REF: Segment | null;
  readonly LEN: number;
  readonly isCircuit: boolean;
}

const DEFAULT_SECTOR_COUNT = 3;
/** a crossing further than this from the reference lap is on another road */
const MAX_LINE_DISTANCE_M = 60;
/** lines closer together (or to the start) than this are not sector lines */
const MIN_SECTOR_M = 50;
/** a window cut shorter than this on either end still holds whole sectors */
const FULL_LAP_SLACK_M = 15;
const WORTH_A_MENTION_S = 0.05;

const numberAt = (c: RunColumns, name: string, sample: number): number | null => {
  const cell = c[name]?.[sample];
  return typeof cell === 'number' && Number.isFinite(cell) ? cell : null;
};

/** Every crossing of a take. Latched columns (sector_crossings) change at a line; older takes hold one filled row per line. */
export function crossingsOf(c: RunColumns, samples: number): SectorCrossing[] {
  const out: SectorCrossing[] = [];
  const latched = Boolean(c.sector_crossings);
  let counted: number | null = null;
  for (let sample = 0; sample < samples; sample++) {
    const sector = numberAt(c, 'sector_n', sample);
    if (sector === null || sector < 1) continue;
    if (latched) {
      const count = numberAt(c, 'sector_crossings', sample);
      if (count === counted) continue;
      counted = count;
    }
    out.push({
      sample,
      lap: numberAt(c, 'sector_lap', sample) ?? 0,
      sector,
      sectorCount: numberAt(c, 'sector_count', sample) ?? DEFAULT_SECTOR_COUNT,
      timeMs: numberAt(c, 'sector_ms', sample) ?? 0,
      isSessionBest: numberAt(c, 'sector_pb', sample) === 1,
      isClean: numberAt(c, 'sector_valid', sample) === 1,
    });
  }
  return out;
}

export class GameSectors {
  private readonly crossingCache = new WeakMap<Run, SectorCrossing[]>();
  private lineCache: { key: string; lines: number[] | null } = { key: '', lines: null };

  constructor(
    private readonly context: SectorContext,
    private readonly routeRuns: () => Run[],
  ) {}

  private crossings(run: Run): SectorCrossing[] {
    let list = this.crossingCache.get(run);
    if (!list) this.crossingCache.set(run, (list = crossingsOf(run.c, run.n)));
    return list;
  }

  /** The route has sector lines, whether or not they are the sections in use. */
  known(): boolean {
    return this.lines() !== null;
  }

  /** The sector lines between start and finish, metres along the reference lap; null when unknown. */
  private lines(): number[] | null {
    const reference = this.context.REF;
    const runs = this.routeRuns();
    if (!reference || !this.context.isCircuit) return null;
    const key = [reference.key, Math.round(this.context.LEN), ...runs.map((run) => run.id)].join('|');
    if (this.lineCache.key !== key)
      this.lineCache = { key, lines: this.linesFromCrossings(reference, runs) ?? this.linesFromOutline(runs) };
    return this.lineCache.lines;
  }

  private linesFromCrossings(reference: Segment, runs: Run[]): number[] | null {
    const placed = new Map<number, number[]>();
    for (const run of runs) {
      for (const crossing of this.crossings(run)) {
        if (crossing.sector >= crossing.sectorCount) continue;
        const at = Math.max(0, crossing.sample - 1);
        const metres = distanceAlong(reference, run.c.pos_x[at], run.c.pos_y[at]);
        if (metres === null) continue;
        const list = placed.get(crossing.sector) ?? [];
        list.push(metres);
        placed.set(crossing.sector, list);
      }
    }
    const lines = [...placed.keys()].sort((a, b) => a - b).map((sector) => med(placed.get(sector) ?? []) ?? 0);
    const inOrder = lines.every(
      (metres, i) => metres > (i ? lines[i - 1] : 0) + MIN_SECTOR_M && metres < this.context.LEN - MIN_SECTOR_M,
    );
    return lines.length && inOrder ? lines : null;
  }

  private linesFromOutline(runs: Run[]): number[] | null {
    const shares = runs.find((run) => run.outline?.sectorShares.length)?.outline?.sectorShares;
    return shares ? shares.map((share) => share * this.context.LEN) : null;
  }

  /** The section limits when the game's sectors are the sections in use, else null. */
  cuts(window: ClampWindow): number[] | null {
    if (this.context.S.gameSectors === false) return null;
    const lines = this.lines();
    if (!lines || lines[0] <= window.a || lines[lines.length - 1] >= window.b) return null;
    return [window.a, ...lines, window.b];
  }

  /** The game's own time of a lap in a sector (0 for the first), or null. */
  timeOf(segment: Segment, sector: number, window: ClampWindow): GameSectorTime | null {
    const isWholeLap = window.a <= FULL_LAP_SLACK_M && window.b >= this.context.LEN - FULL_LAP_SLACK_M;
    if (segment.avg || !segment.run || !isWholeLap || !this.cuts(window)) return null;
    const lap = numberAt(segment.c, 'lap', segment.n >> 1);
    const crossings = this.crossings(segment.run);
    const crossing = crossings.find((entry) => entry.lap === lap && entry.sector === sector + 1);
    const isLapClean = crossing?.isClean && crossings.filter((entry) => entry.lap === lap).every((entry) => entry.isClean);
    if (!crossing || !(crossing.timeMs > 0) || !isLapClean) return null;
    return { time: crossing.timeMs / 1000, isSessionBest: crossing.isSessionBest, isClean: true };
  }

  /** Best, typical and spread per sector; null until every sector has two clean times. */
  consistency(laps: Segment[], window: ClampWindow): ConsistencyReport | null {
    const cuts = this.cuts(window);
    if (!cuts) return null;
    const sectors: SectorConsistency[] = [];
    for (let sector = 0; sector < cuts.length - 1; sector++) {
      const times = laps
        .map((lap) => this.timeOf(lap, sector, window))
        .filter((entry): entry is GameSectorTime => entry !== null && entry.isClean)
        .map((entry) => entry.time);
      if (times.length < 2) return null;
      const best = Math.min(...times);
      const typical = med(times) ?? best;
      const middle = mean(times) ?? best;
      const spread = Math.sqrt(times.reduce((sum, time) => sum + (time - middle) ** 2, 0) / times.length);
      sectors.push({ sector: sector + 1, best, typical, spread, toGain: typical - best, laps: times.length });
    }
    const weakest = sectors.reduce((a, b) => (b.toGain > a.toGain ? b : a));
    return {
      sectors,
      possible: sectors.reduce((sum, entry) => sum + entry.best, 0),
      typical: sectors.reduce((sum, entry) => sum + entry.typical, 0),
      weakest: weakest.toGain > WORTH_A_MENTION_S ? weakest : null,
    };
  }
}

/** The distance along a lap of the point of it nearest to (x, y), or null when that is too far off. */
function distanceAlong(lap: Segment, x: number, y: number): number | null {
  let nearest = MAX_LINE_DISTANCE_M ** 2;
  let metres: number | null = null;
  for (let i = 0; i < lap.n; i += 2) {
    const squared = (lap.c.pos_x[i] - x) ** 2 + (lap.c.pos_y[i] - y) ** 2;
    if (squared < nearest) {
      nearest = squared;
      metres = lap.d[i];
    }
  }
  return metres;
}
