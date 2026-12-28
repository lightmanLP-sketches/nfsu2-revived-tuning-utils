// Read-side ranking, matching, geometry labels and record sizing for saved laps.
import { distance, lapLabel, routeLabel } from './DeltaGeometry';
import type { DeltaListItem, DeltaLapSource, DeltaRouteQuery } from './DeltaTypes';

const MIN_TYPICAL_LAP = 400;

export class DeltaRanking {
  private readonly pointCopies = new WeakMap<object, { count: number; pts: DeltaPoint[] }>();
  private readonly sizeCache = new WeakMap<object, number>();

  hot(record: LapRecord): boolean {
    return Array.isArray(record.pts) && record.pts.length > 0;
  }

  estimate(record: LapRecord): number {
    return (this.hot(record) ? (record.pts as DeltaPoint[]).length * 30 : 0) + 260;
  }

  copyOf(points: DeltaPoint[]): DeltaPoint[] {
    const cached = this.pointCopies.get(points);
    if (cached && cached.count === points.length) return cached.pts;
    const result = points.map((point) => point.slice());
    this.pointCopies.set(points, { count: points.length, pts: result });
    return result;
  }

  lenOf(record: LapRecord): number {
    if (typeof record.len === 'number') return record.len;
    const points = record.pts || [];
    let total = 0;
    for (let index = 1; index < points.length; index++) {
      total += distance(points[index][0], points[index][1], points[index - 1][0], points[index - 1][1]);
    }
    record.len = Math.round(total);
    return record.len;
  }

  sizeOf(record: LapRecord): number {
    if (record.bytes) return record.bytes;
    let size = this.sizeCache.get(record);
    if (size === undefined) {
      size = this.estimate(record);
      this.sizeCache.set(record, size);
    }
    return size;
  }

  sameKind(a: LapRecord, b: LapRecord): boolean {
    return Boolean(a.ss) === Boolean(b.ss);
  }

  routeKeyOf(source: { rkey?: unknown; routeKey?: unknown }): string {
    const key = source.rkey ?? source.routeKey;
    return typeof key === 'string' ? key : '';
  }

  sameRoute(record: LapRecord, source: DeltaRouteQuery): boolean {
    if (record.name || record.car !== source.car) return false;
    const recordKey = this.routeKeyOf(record);
    const sourceKey = this.routeKeyOf(source);
    // The canonical route key outranks the localized race name across languages.
    if (recordKey && sourceKey) {
      return recordKey === sourceKey && (!record.rk || !source.rk || record.rk === source.rk);
    }
    return source.race || record.race
      ? record.race === source.race && (!record.rk || !source.rk || record.rk === source.rk)
      : distance(record.x0, record.y0, source.x0, source.y0) < 40
        && (!source.dir || record.dir[0] * source.dir[0] + record.dir[1] * source.dir[1] > 0.3);
  }

  private sameRaceReference(record: LapRecord, race: string | null | undefined, routeKey?: string): boolean {
    const recordKey = this.routeKeyOf(record);
    if (recordKey && routeKey) return recordKey === routeKey;
    return record.race === race;
  }

  startsHere(record: LapRecord, source: { x0: number; y0: number }): boolean {
    const points = record.pts || [];
    const count = Math.max(2, Math.ceil(points.length * 0.15));
    for (let index = 0; index < count && index < points.length; index++) {
      if (distance(points[index][0], points[index][1], source.x0, source.y0) < 120) return true;
    }
    return false;
  }

  typical(refs: LapRecord[], record: DeltaRouteQuery): number {
    const lengths = refs
      .filter((candidate) => this.sameRoute(candidate, record))
      .map((candidate) => this.lenOf(candidate))
      .filter((length) => length > MIN_TYPICAL_LAP / 2)
      .sort((a, b) => a - b);
    return lengths.length ? lengths[Math.floor(lengths.length / 2)] : 0;
  }

  findBestFor(refs: LapRecord[], car: string, race: string | undefined, standing: boolean, runId?: string, routeKey?: string): LapRecord | undefined {
    return refs.find((record) => record.kind !== 'lap'
      && record.car === car && this.sameRaceReference(record, race, routeKey) && !record.name
      && (runId !== undefined ? record.run === runId : Boolean(record.ss) === standing));
  }

  findBestForRun(refs: LapRecord[], run: { car: string; race: string | null; rolling: boolean; routeKey?: string }): LapRecord | undefined {
    return refs.find((record) => record.kind !== 'lap'
      && record.car === run.car && this.sameRaceReference(record, run.race, run.routeKey) && !record.name
      && Boolean(record.ss) === (run.rolling === false));
  }

  findLapForRecord(refs: LapRecord[], record: LapRecord): LapRecord | null {
    return refs.find((candidate) => candidate.kind === 'lap'
      && ((record.run && candidate.run === record.run)
        || (!record.run && candidate.time === record.time && Math.abs((candidate.when || 0) - (record.when || 0)) < 5000))) || null;
  }

  keepFastest(refs: LapRecord[], count: number, keepIds?: string[]): { kept: LapRecord[]; gone: LapRecord[] } {
    const groups = new Map<string, LapRecord[]>();
    refs.filter((record) => record.kind === 'lap').forEach((record) => {
      const key = record.car + '\u0001' + (this.routeKeyOf(record) || record.race);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(record);
    });
    const safe = new Set(keepIds || []);
    const gone: LapRecord[] = [];
    // Unclean laps go last: they never push a clean one out of the kept ten.
    groups.forEach((group) => group.sort((a, b) => Number(Boolean(a.inv)) - Number(Boolean(b.inv))
      || (a.time || 0) - (b.time || 0)).slice(count).forEach((record) => {
      if (!safe.has(record.id) && !record.title) gone.push(record);
    }));
    return { kept: refs.filter((record) => !gone.includes(record)), gone };
  }

  list(refs: LapRecord[]): DeltaListItem[] {
    return refs.map((record) => ({
      id: record.id,
      name: lapLabel(record),
      route: routeLabel(record),
      race: record.race || null,
      lap: record.kind === 'lap',
      named: Boolean(record.name),
      title: record.title || '',
      run: record.run || '',
      ss: Boolean(record.ss),
      inv: Boolean(record.inv),
      car: record.car,
      model: record.model || '',
      time: record.time,
      when: record.when || null,
      bytes: this.sizeOf(record),
    }));
  }

  get(refs: LapRecord[], id: string): { id: string; name: string; named: boolean; car: string; model: string; time: number | null } | null {
    const record = refs.find((candidate) => candidate.id === id);
    return record ? {
      id: record.id,
      name: lapLabel(record),
      named: Boolean(record.name),
      car: record.car,
      model: record.model || '',
      time: record.time,
    } : null;
  }
}
