// Builds the ideal lap for one car and race: the fastest 150 m stretch of the
// track from all kept laps, stitched into one lap for delta comparison.
import { distance, nearestPoint } from './DeltaGeometry';
import type { DeltaLapStore } from './DeltaLapStore';
import type { DeltaRouteQuery } from './DeltaTypes';

export interface DeltaIdeal {
  key: string;
  sig: string;
  f: LapRecord;
}

const IDEAL_STRETCH = 150;

export class DeltaIdealBuilder {
  private ideal: DeltaIdeal | null = null;
  private busyKey = '';
  private pending: Promise<void> | null = null;

  constructor(private readonly store: DeltaLapStore) {}

  whenIdle(): Promise<void> {
    return this.pending ?? Promise.resolve();
  }

  get current(): DeltaIdeal | null {
    return this.ideal;
  }

  /** The one name an ideal lap is made and looked for under. */
  static keyOf(source: DeltaRouteQuery): string {
    return source.car + '\u0001' + (source.rkey || source.routeKey || source.race);
  }

  signatureFor(source: DeltaRouteQuery): string {
    const records = this.store.refs;
    const best = records
      .filter((item) => item.kind !== 'lap' && this.store.sameRoute(item, source) && !item.name)
      .sort((a, b) => (a.ss ? 1 : 0) - (b.ss ? 1 : 0))[0];
    const laps = records.filter((item) => item.kind === 'lap' && !item.inv && this.store.sameRoute(item, source));
    return best
      ? `${best.id}|${laps.length}|${laps.reduce((sum, lap) => sum + (lap.time || 0), 0).toFixed(2)}`
      : '';
  }

  private make(best: LapRecord, lapPoints: DeltaPoint[][]): LapRecord | null {
    const bestPoints = best.pts;
    if (!bestPoints || bestPoints.length < 30) return null;
    const marks = [0];
    let travelled = 0;
    for (let index = 1; index < bestPoints.length; index++) {
      travelled += distance(
        bestPoints[index][0], bestPoints[index][1],
        bestPoints[index - 1][0], bestPoints[index - 1][1],
      );
      if (travelled >= IDEAL_STRETCH && bestPoints.length - 1 - index > 10) {
        marks.push(index);
        travelled = 0;
      }
    }
    marks.push(bestPoints.length - 1);

    const crossings = (points: DeltaPoint[]): number[] | null => {
      const positions: number[] = [];
      let start = 0;
      for (const mark of marks) {
        const hit = nearestPoint(points, bestPoints[mark][0], bestPoints[mark][1], start, Math.min(points.length, start + 400));
        if (hit.d > 20) return null;
        positions.push(hit.i);
        start = hit.i;
      }
      return positions;
    };
    const laps = [bestPoints, ...lapPoints]
      .map((points) => ({ points, positions: crossings(points) }))
      .filter((lap) => lap.positions);
    if (!laps.length) return null;

    const result: DeltaPoint[] = [];
    let totalTime = 0;
    for (let part = 0; part + 1 < marks.length; part++) {
      let chosen: { points: DeltaPoint[]; positions: number[] } | null = null;
      let span = Infinity;
      laps.forEach((lap) => {
        const duration = lap.points[lap.positions![part + 1]][2] - lap.points[lap.positions![part]][2];
        if (duration > 0 && duration < span) {
          span = duration;
          chosen = { points: lap.points, positions: lap.positions! };
        }
      });
      if (!chosen) return null;
      const startTime = chosen.points[chosen.positions[part]][2];
      for (let index = chosen.positions[part]; index < chosen.positions[part + 1]; index++) {
        const point = chosen.points[index].slice();
        point[2] = Math.round((totalTime + point[2] - startTime) * 100) / 100;
        result.push(point);
      }
      totalTime += span;
    }
    const lastPoint = laps[0].points[laps[0].points.length - 1].slice();
    lastPoint[2] = Math.round(totalTime * 100) / 100;
    result.push(lastPoint);
    return Object.assign({}, best, {
      id: 'ideal',
      kind: 'ideal' as const,
      time: Math.round(totalTime * 1000) / 1000,
      pts: result,
      ss: undefined,
    });
  }

  build(source: DeltaRouteQuery, then: (ideal: LapRecord | null) => void): void {
    const records = this.store.refs;
    const best = records
      .filter((item) => item.kind !== 'lap' && this.store.sameRoute(item, source) && !item.name)
      .sort((a, b) => (a.ss ? 1 : 0) - (b.ss ? 1 : 0))[0];
    if (!best || !this.store.hot(best)) {
      then(null);
      return;
    }
    const laps = records.filter((item) => item.kind === 'lap' && !item.inv && this.store.sameRoute(item, source));
    const have = laps.filter((item) => this.store.hot(item)).map((item) => item.pts);
    const cold = laps.filter((item) => !this.store.hot(item));
    const finish = (more: DeltaPoint[][]) => {
      try { then(this.make(best, have.concat(more))); } catch (_) { then(null); }
    };
    if (!cold.length || !this.store.persistent) {
      finish([]);
      return;
    }
    this.store.readStoredPoints(cold, finish);
  }

  async ensure(source: DeltaRouteQuery, onReady: () => void): Promise<void> {
    const key = DeltaIdealBuilder.keyOf(source);
    const signature = this.signatureFor(source);
    const current = this.ideal;
    const fits = (candidate: LapRecord): boolean => this.store.sameRoute(candidate, source) && this.store.startsHere(candidate, source);
    if (current && current.key === key && current.sig === signature) {
      if (current.f && fits(current.f)) return;
    } else if (signature) {
      const busy = key + signature;
      if (this.busyKey !== busy) {
        this.busyKey = busy;
        this.pending = new Promise<void>((resolve) => {
          setTimeout(() => this.build(source, (record) => {
            this.busyKey = '';
            this.ideal = { key, sig: signature, f: record as LapRecord };
            this.pending = null;
            resolve();
            onReady();
          }), 0);
        });
      }
    }
  }

  matches(record: LapRecord | null): DeltaIdeal | null {
    return record && record.id === 'ideal' && this.ideal && record === this.ideal.f ? this.ideal : null;
  }
}
