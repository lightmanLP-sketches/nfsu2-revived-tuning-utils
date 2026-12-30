// Routes, laps and statistics: the adapters that bind routes.ts, stats.ts and
// groups.ts to the current settings and route, the corner cache, the rebuild that
// derives groups, segments and the reference lap from the recordings, and the
// aggregate/STATS pair the tables read. ALL, ROUTES, SEGS, VALID, REF, LEN,
// isCircuit, routeId, carSel, refKey, library and cornerCache stay owned by
// index.ts, so they come in as accessors.
import type { AggregateResult, Segment, StatColumn } from '../model';
import type { Sel, SpeedText } from '../contracts';
import { fmtT, mean, num } from '../format';
import { average as averageOf, groupSegs as groupSegsOf } from '../groups';
import { balanceOf as balanceOfFn } from '../analysis/balance';
import { createBestPossible } from '../analysis/best-possible';
import { GameSectors } from '../analysis/game-sectors';
import {
  activeInfo as activeInfoOf,
  carFacts as carFactsOf,
  evidence as evidenceOf,
  labelChanges as labelChangesOf,
  labelsOf as labelsOfOf,
  tuneChanges as tuneChangesOf,
  tuneKey as tuneKeyOf,
  tuneName as tuneNameOf,
  typedFacts as typedFactsOf,
} from '../analysis/tuning';
import { perfBest as perfBestOf, perfCell as perfCellOf, perfList as perfListOf, perfNames as perfNamesOf, perfSpecs as perfSpecsOf } from '../features/performance';
import { bestShift as bestShiftOf, gearData as gearDataOf } from '../features/gears';
import {
  at as atOf,
  chooseRef as chooseRefOf,
  clamp as clampOf,
  defaultRouteOf,
  gameName as gameNameOf,
  groupRoutes as groupRoutesOf,
  label as labelOf,
  routeSegs as routeSegsOf,
  shared as sharedOf,
  syncStarts as syncStartsOf,
} from '../routes';
import {
  allCorners as allCornersOf,
  cornerName as cornerNameOf,
  corners as cornersOf,
  detail as detailOf,
  events as eventsOf,
  fastest as fastestOf,
  isHard as isHardOf,
  newest as newestOf,
  reasons as reasonsOf,
  sections as sectionsOf,
  segment as segmentOf,
  spread as spreadOf,
  stats as statsOf,
} from '../stats';
type CreateLibraryDeps = {
  /** the loaded routes, laps, reference lap and route length */
  sel: Sel;
  spd: SpeedText;
  PAL: readonly string[];
};
/** Binds route/lap/statistics algorithms to the current session selection. */
export class SessionLibrary {
  private readonly sel: Sel;
  private readonly spd: SpeedText;
  private readonly PAL: readonly string[];
  private routeHint: readonly string[] | null = null;
  readonly STATS: StatColumn[];
  readonly bestPossible: ReturnType<typeof createBestPossible>;
  readonly gameSectors: GameSectors;

  constructor(deps: CreateLibraryDeps) {
    this.sel = deps.sel;
    this.spd = deps.spd;
    this.PAL = deps.PAL;
    this.gameSectors = new GameSectors(this.sel, () => this.curRoute()?.runs ?? []);
    this.bestPossible = createBestPossible({
      ref: () => this.sel.REF,
      len: () => this.sel.LEN,
      at: (s, v, x) => this.at(s, v, x),
      segment: (s, a, b) => this.segment(s, a, b),
      corners: () => this.corners(),
      section: () => this.sel.S.section,
      sectorCuts: () => this.gameSectors.cuts(this.window()),
    });
    this.STATS = [
    ['time', 'Lap time', (v) => fmtT(v), -1],
    ['top', 'Top speed', (v) => num(this.spd(v), 0), 1],
    ['avg', 'Average speed', (v) => num(this.spd(v), 0), 1],
    ['thr', 'Full throttle %', (v) => num(v), 1],
    ['brk', 'Braking %', (v) => num(v), 0],
    ['coast', 'Coasting s', (v) => num(v, 2), -1],
    ['spin', 'Wheelspin s', (v) => num(v, 2), -1],
    ['lock', 'Wheels locked s', (v) => num(v, 2), -1],
    ['nos', 'Nitrous burning s', (v) => num(v, 2), 0],
    ['nosUsed', 'Nitrous used (bottles)', (v) => num(v, 2), 0],
    ['hand', 'Handbrake s', (v) => num(v, 2), 0],
    ['limit', 'On the rev limit s', (v) => num(v, 2), -1],
    ['slide', 'Biggest slide angle °', (v) => num(v), 0],
    ['apps', 'Brake presses', (v) => (Number.isInteger(v) ? String(v) : num(v)), 0],
    ['taps', 'Full-lock presses /km', (v) => num(v), -1],
    ['flips', 'Left-right changes /km', (v) => num(v), -1],
    ['hits', 'Hard hits', (v) => (Number.isInteger(v) ? String(v) : num(v)), -1],
    ['rough', 'Rough road %', (v) => num(v), -1],
    ['g', 'Cornering g (95%)', (v) => num(v, 2), 1],
    ['part', 'Part throttle %', (v) => num(v), 1],
    ['bavg', 'Average brake pressure %', (v) => num(v, 0), 0],
    ['trail', 'Braking while turning (s)', (v) => num(v, 2), -1],
    ['move', 'Steering movement /km', (v) => num(v), -1],
    ['us', 'Balance', (v) => (v == null ? '–' : v > 0.05 ? 'over ' + num(100 * v, 0) + '%' : v < -0.05 ? 'under ' + num(100 * -v, 0) + '%' : 'balanced'), 0],
  ];
  }

  at(s, v, x) { return atOf(s, v, x); }
  cornerName = cornerNameOf;
  events(s) { return eventsOf(s, this.sel.S.units); }
  fastest = fastestOf;
  newest = newestOf;
  spread = spreadOf;
  routeSegs(g) { return routeSegsOf(g, this.sel.S.crop); }
  private chooseRef(g, segs) { return chooseRefOf(g, segs, this.sel.refKey, this.sel.S.crop); }
  private syncStarts(segs) { return syncStartsOf(segs, this.sel.S.startMode); }
  label(s) { return labelOf(s, this.sel.isCircuit); }
  isHard(s, e) { return isHardOf(s, e, this.sel.S.hard); }
  stats(s) { return statsOf(s, this.sel.S); }
  segment(s, a, b) { return segmentOf(s, a, b); }
  // measurements always use the shared stretch of road, whatever the screens draw
  private window() { return sharedOf(this.sel.SEGS); }
  /** The sections in use: the game's sectors when chosen and known, else fixed lengths. */
  sections(): [number, number][] {
    const cuts = this.gameSectors.cuts(this.window());
    return cuts
      ? cuts.slice(1).map((end, i): [number, number] => [cuts[i], end])
      : sectionsOf(this.window(), this.sel.S.section);
  }
  usesGameSectors(): boolean { return this.gameSectors.cuts(this.window()) !== null; }
  /** "the game's sectors" or "500 m sections", for headings. */
  sectionWords(): string { return this.usesGameSectors() ? "the game's sectors" : this.sel.S.section + ' m sections'; }
  /** The section a distance falls in, from 0. */
  sectionAt(metres: number): number {
    const later = this.sections().findIndex(([start]) => start > metres);
    return later < 0 ? this.sections().length - 1 : Math.max(0, later - 1);
  }
  gameTime(s: Segment, sector: number) { return this.gameSectors.timeOf(s, sector, this.window()); }
  sectorConsistency() {
    return this.gameSectors.consistency(this.sel.VALID, this.window());
  }
  shared(list) { return sharedOf(list); }
  detail(s, a, b) { return detailOf(s, a, b, this.sel.S.hard, this.sel.S); }
  reasons(me, best) { return reasonsOf(me, best, this.sel.S.units); }
  theoretical(list) { return this.bestPossible.theoretical(list, this.sel.S.bestMode, this.sel.S.bestJoin); }
  groupSegs(g) { return groupSegsOf(this.sel.SEGS, g); }
  average(segs, name, color) { return averageOf(segs, name, color, sharedOf(segs), this.sel.LEN); }
  balanceOf(s, lo?, hi?) { return balanceOfFn(s, this.sel.S, lo, hi); }
  allCorners() { return allCornersOf(this.corners(), this.sel.S.manual?.[this.sel.routeId ?? ''], this.sel.LEN); }
  tuneName(r) { return tuneNameOf(r, this.sel.ALL); }
  tuneKey(r) { return tuneKeyOf(r); }
  tuneChanges(a, b) { return tuneChangesOf(a, b); }
  activeInfo(x) { return activeInfoOf(x); }
  carFacts(r) { return carFactsOf(r); }
  evidence(r) { return evidenceOf(r); }
  labelsOf(r) { return labelsOfOf(r); }
  labelChanges(a, b) { return labelChangesOf(a, b); }
  typedFacts(r) { return typedFactsOf(r); }
  perfList(runs) { return perfListOf(runs, this.sel.S); }
  perfBest(list, name) { return perfBestOf(list, name); }
  perfNames() { return perfNamesOf(this.sel.S.units); }
  perfSpecs() { return perfSpecsOf(this.sel.S.units); }
  perfCell(x, best) { return perfCellOf(x, best, this.sel.S.units); }
  gearData(runs) { return gearDataOf(runs, this.sel.S); }
  bestShift(d, g) { return bestShiftOf(d, g); }

  private groupRoutes(): void {
  this.sel.ROUTES = groupRoutesOf(this.sel.ALL, this.sel.S.circuit);
  }

  /* Corner detection is the one result worth caching across renders. */
  corners() {
  const A = this.sel.REF,
    pedalOn = (this.sel.S.pedalOn ?? 5) / 100,
    key = A.key + this.sel.WIN.a + ':' + this.sel.WIN.b + ':' + pedalOn;
  if (this.sel.cornerCache && this.sel.cornerCache.key === key) return this.sel.cornerCache.list;
  const list = cornersOf(A, this.sel.LEN, pedalOn);
  this.sel.cornerCache = { key, list };
  return list;
  }

  /** The recordings of the batch just dropped; rebuild uses them to pick its route once. */
  preferRouteOfRuns(ids: readonly string[] | null): void {
    this.routeHint = ids;
  }

  /* rebuild everything derived from the recordings */
  rebuild(): void {
  this.sel.SEGS = [];
  this.sel.VALID = [];
  this.sel.REF = null;
  const hint = this.routeHint;
  this.routeHint = null;
  this.groupRoutes();
  if (!this.sel.ROUTES.length) return;
  const runs = this.sel.ALL.filter((r) => r.d[r.n - 1] >= 200);
  if (!runs.length) return;
  const route = this.sel.ROUTES.find((g) => g.id === this.sel.routeId) || defaultRouteOf(runs, this.sel.ROUTES, hint ? new Set(hint) : undefined);
  if (!route) return;
  this.sel.routeId = route.id;
  this.sel.ROUTES.forEach(
    (g, i) =>
      (g.name =
        g.runs.find((r) => r.routeName)?.routeName ||
        g.runs.map((r) => gameNameOf(r)).find((v) => v) ||
        (g.circuit ? 'Circuit ' : 'Route ') + (i + 1)),
  );
  this.sel.library = [];
  for (const g of this.sel.ROUTES) {
    const segs = g === route ? (g.cache = this.routeSegs(g)) : this.routeSegs(g);
    for (const car of [...new Set(segs.map((s) => s.car))]) {
      const ok = segs.filter((s) => s.car === car && s.complete && !s.excluded).sort((a, b) => a.time - b.time);
      this.sel.library.push({ g, car, n: segs.filter((s) => s.car === car).length, best: ok[0] || null });
    }
  }
  const segs = route.cache ?? [];
  this.sel.isCircuit = route.circuit;
  if (this.sel.carSel !== 'all' && !segs.some((s) => s.car === this.sel.carSel)) this.sel.carSel = 'all';
  this.sel.SEGS = segs.filter((s) => this.sel.carSel === 'all' || s.car === this.sel.carSel);
  const chosenRef = this.sel.S.refs?.[this.sel.routeId ?? ''];
  this.sel.refKey = typeof chosenRef === 'string' ? chosenRef : null;
  const r = this.chooseRef(route, this.sel.SEGS);
  this.sel.REF = r.A;
  this.sel.LEN = r.len;
  // after chooseRef: the alignment needs every segment's route distance, and
  // the clamp is what every calculation below is allowed to read
  this.syncStarts(this.sel.SEGS);
  this.sel.WIN = clampOf(this.sel.SEGS, this.sel.S.startMode, this.sel.LEN);
  this.sel.SEGS.forEach((s, i) => (s.color = this.PAL[i % this.PAL.length]));
  this.sel.VALID = this.sel.SEGS.filter((s) => s.complete && !s.excluded);
  }

  curRoute() {
    return this.sel.ROUTES.find((g) => g.id === this.sel.routeId);
  }


  aggregate(segs: Segment[]): AggregateResult {
    const st = segs.map((s) => this.stats(s)),
      best = this.fastest(segs),
      avg: Record<string, number | null> = {};
    for (const [key] of this.STATS) {
      const values = st
        .map((entry) => entry[key])
        .filter((value): value is number => typeof value === 'number');
      avg[key] = mean(values);
    }
    return {
      best,
      bestStats: best && this.stats(best),
      avg,
      theory: this.theoretical(segs),
      sd: this.spread(segs.map((s) => s.time)),
      n: segs.length,
    };
  }
}
