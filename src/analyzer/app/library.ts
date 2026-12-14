// Routes, laps and statistics: the adapters that bind routes.ts, stats.ts and
// groups.ts to the current settings and route, the corner cache, the rebuild that
// derives groups, segments and the reference lap from the recordings, and the
// aggregate/STATS pair the tables read. ALL, ROUTES, SEGS, VALID, REF, LEN,
// isCircuit, routeId, carSel, refKey, library and cornerCache stay owned by
// index.ts, so they come in as accessors.
import type { Sel } from '../contracts';
import { fmtT, mean, num } from '../format';
import { average as averageOf, groupSegs as groupSegsOf } from '../groups';
import {
  align as alignOf,
  shared as sharedOf,
  at as atOf,
  chooseRef as chooseRefOf,
  clamp as clampOf,
  crossings as crossingsOf,
  groupRoutes as groupRoutesOf,
  label as labelOf,
  lapSegs as lapSegsOf,
  makeSeg as makeSegOf,
  officialTimes as officialTimesOf,
  routeSegs as routeSegsOf,
  sameRoute as sameRouteOf,
  sprintFinish as sprintFinishOf,
  sprintSeg as sprintSegOf,
  startLine as startLineOf,
  syncStarts as syncStartsOf,
} from '../routes';
import {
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
  theoretical as theoreticalOf,
} from '../stats';
type CreateLibraryDeps = {
  /** the loaded routes, laps, reference lap and route length */
  sel: Sel;
  spd: (v: any) => string;
  PAL: any[];
};
export function createLibrary(deps: CreateLibraryDeps) {
  const { sel: selState, spd, PAL } = deps;

  /* ================= routes, laps and statistics ================= */
  /* The algorithms live in routes.ts, stats.ts and groups.ts. The adapters below
     read the current settings and route so the rest of the file stays terse. */
  const sameRoute = sameRouteOf,
    startLine = startLineOf,
    crossings = crossingsOf,
    makeSeg = makeSegOf,
    officialTimes = officialTimesOf,
    align = alignOf,
    at = atOf,
    sprintFinish = sprintFinishOf,
    cornerName = cornerNameOf,
    events = eventsOf,
    fastest = fastestOf,
    newest = newestOf,
    spread = spreadOf;
  const lapSegs = (run, line) => lapSegsOf(run, line, selState.S.crop),
    sprintSeg = (run, finish) => sprintSegOf(run, finish, selState.S.crop),
    routeSegs = (g) => routeSegsOf(g, selState.S.crop),
    chooseRef = (g, segs) => chooseRefOf(g, segs, selState.refKey, selState.S.crop),
    syncStarts = (segs) => syncStartsOf(segs, selState.S.startMode),
    label = (s) => labelOf(s, selState.isCircuit),
    isHard = (s, e) => isHardOf(s, e, selState.S.hard),
    stats = (s) => statsOf(s, selState.S),
    segment = (s, a, b) => segmentOf(s, a, b),
    // measurements always use the shared stretch of road, whatever the screens draw
    sections = () => sectionsOf(sharedOf(selState.SEGS), selState.S.section),
    detail = (s, a, b) => detailOf(s, a, b, selState.S.hard),
    reasons = (me, best) => reasonsOf(me, best, selState.S.units),
    theoretical = (list) => theoreticalOf(list, sections()),
    groupSegs = (g) => groupSegsOf(selState.SEGS, g),
    average = (segs, name, color) => averageOf(segs, name, color, sharedOf(segs), selState.LEN);
  function groupRoutes() {
    selState.ROUTES = groupRoutesOf(selState.ALL, selState.S.circuit);
  }
  /* Corner detection is the one result worth caching across renders. */
  function corners() {
    const A = selState.REF,
      key = A.key + selState.WIN.a + ':' + selState.WIN.b;
    if (selState.cornerCache && selState.cornerCache.key === key) return selState.cornerCache.list;
    const list = cornersOf(A, selState.LEN);
    selState.cornerCache = { key, list };
    return list;
  }

  /* rebuild everything derived from the recordings */
  function rebuild() {
    selState.SEGS = [];
    selState.VALID = [];
    selState.REF = null;
    groupRoutes();
    if (!selState.ROUTES.length) return;
    const runs = selState.ALL.filter((r) => r.d[r.n - 1] >= 200);
    if (!runs.length) return;
    const newest = runs.reduce((a, b) => (a.id > b.id ? a : b));
    const sel = selState.ROUTES.find((g) => g.id === selState.routeId) || selState.ROUTES.find((g) => g.runs.includes(newest));
    selState.routeId = sel.id;
    selState.ROUTES.forEach(
      (g, i) =>
        (g.name =
          g.runs.find((r) => r.routeName)?.routeName ||
          g.runs.map((r) => r.c['race_name']?.find((v) => v)).find((v) => v) ||
          (g.circuit ? 'Circuit ' : 'Route ') + (i + 1)),
    );
    selState.library = [];
    for (const g of selState.ROUTES) {
      const segs = g === sel ? (g.cache = routeSegs(g)) : routeSegs(g);
      for (const car of [...new Set(segs.map((s) => s.car))]) {
        const ok = segs.filter((s) => s.car === car && s.complete && !s.excluded).sort((a, b) => a.time - b.time);
        selState.library.push({ g, car, n: segs.filter((s) => s.car === car).length, best: ok[0] || null });
      }
    }
    const segs = sel.cache;
    selState.isCircuit = sel.circuit;
    if (selState.carSel !== 'all' && !segs.some((s) => s.car === selState.carSel)) selState.carSel = 'all';
    selState.SEGS = segs.filter((s) => selState.carSel === 'all' || s.car === selState.carSel);
    selState.refKey = selState.S.refs?.[selState.routeId] || null;
    const r = chooseRef(sel, selState.SEGS);
    selState.REF = r.A;
    selState.LEN = r.len;
    // after chooseRef: the alignment needs every segment's route distance, and
    // the clamp is what every calculation below is allowed to read
    syncStarts(selState.SEGS);
    selState.WIN = clampOf(selState.SEGS, selState.S.startMode, selState.LEN);
    selState.SEGS.forEach((s, i) => (s.color = PAL[i % PAL.length]));
    selState.VALID = selState.SEGS.filter((s) => s.complete && !s.excluded);
  }
  const curRoute = () => selState.ROUTES.find((g) => g.id === selState.routeId);

  /* ================= groups: best and average of many laps ================= */
  const STATS = [
    ['time', 'Lap time', (v) => fmtT(v), -1],
    ['top', 'Top speed', (v) => num(spd(v), 0), 1],
    ['avg', 'Average speed', (v) => num(spd(v), 0), 1],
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
    ['us', 'Front/rear slip', (v) => (v == null ? '–' : v.toFixed(1) + '×'), 0],
  ];
  function aggregate(segs) {
    const st = segs.map(stats),
      best = fastest(segs),
      avg = {};
    for (const [k] of STATS) {
      const v = st.map((x) => (x as any)[k as any]).filter((q) => q != null);
      avg[k as any] = mean(v);
    }
    return {
      best,
      bestStats: best && stats(best),
      avg,
      theory: theoretical(segs),
      sd: spread(segs.map((s) => s.time)),
      n: segs.length,
    };
  }

  return {
    sameRoute,
    startLine,
    crossings,
    makeSeg,
    officialTimes,
    align,
    at,
    sprintFinish,
    cornerName,
    events,
    fastest,
    newest,
    spread,
    lapSegs,
    sprintSeg,
    routeSegs,
    chooseRef,
    syncStarts,
    shared: (list) => sharedOf(list),
    label,
    isHard,
    stats,
    segment,
    sections,
    detail,
    reasons,
    theoretical,
    groupSegs,
    average,
    groupRoutes,
    corners,
    rebuild,
    curRoute,
    STATS,
    aggregate,
  };
}
