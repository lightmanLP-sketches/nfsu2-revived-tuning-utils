// Routes, laps and statistics: the adapters that bind routes.ts, stats.ts and
// groups.ts to the current settings and route, the corner cache, the rebuild that
// derives groups, segments and the reference lap from the recordings, and the
// aggregate/STATS pair the tables read. ALL, ROUTES, SEGS, VALID, REF, LEN,
// isCircuit, routeId, carSel, refKey, library and cornerCache stay owned by
// index.ts, so they come in as accessors.
import { fmtT, mean, num } from '../format';
import { average as averageOf, groupSegs as groupSegsOf } from '../groups';
import {
  align as alignOf,
  at as atOf,
  chooseRef as chooseRefOf,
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
  getS: any;
  spd: any;
  PAL: any;
  getALL: any;
  getROUTES: any;
  setROUTES: any;
  getSEGS: any;
  setSEGS: any;
  getVALID: any;
  setVALID: any;
  getREF: any;
  setREF: any;
  getLEN: any;
  setLEN: any;
  getIsCircuit: any;
  setIsCircuit: any;
  getRouteId: any;
  setRouteId: any;
  getCarSel: any;
  setCarSel: any;
  getRefKey: any;
  setRefKey: any;
  getLibrary: any;
  setLibrary: any;
  getCornerCache: any;
  setCornerCache: any;
};
export function createLibrary(deps: CreateLibraryDeps) {
  const {
    getS,
    spd,
    PAL,
    getALL,
    getROUTES,
    setROUTES,
    getSEGS,
    setSEGS,
    getVALID,
    setVALID,
    getREF,
    setREF,
    getLEN,
    setLEN,
    getIsCircuit,
    setIsCircuit,
    getRouteId,
    setRouteId,
    getCarSel,
    setCarSel,
    getRefKey,
    setRefKey,
    getLibrary,
    setLibrary,
    getCornerCache,
    setCornerCache,
  } = deps;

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
  const lapSegs = (run, line) => lapSegsOf(run, line, getS().crop),
    sprintSeg = (run, finish) => sprintSegOf(run, finish, getS().crop),
    routeSegs = (g) => routeSegsOf(g, getS().crop),
    chooseRef = (g, segs) => chooseRefOf(g, segs, getRefKey(), getS().crop),
    label = (s) => labelOf(s, getIsCircuit()),
    isHard = (s, e) => isHardOf(s, e, getS().hard),
    stats = (s) => statsOf(s, getS()),
    segment = (s, a, b) => segmentOf(s, a, b, getLEN()),
    sections = () => sectionsOf(getLEN(), getS().section),
    detail = (s, a, b) => detailOf(s, a, b, getLEN(), getS().hard),
    reasons = (me, best) => reasonsOf(me, best, getS().units),
    theoretical = (list) => theoreticalOf(list, sections(), getLEN()),
    groupSegs = (g) => groupSegsOf(getSEGS(), g),
    average = (segs, name, color) => averageOf(segs, name, color, getLEN());
  function groupRoutes() {
    setROUTES(groupRoutesOf(getALL(), getS().circuit));
  }
  /* Corner detection is the one result worth caching across renders. */
  function corners() {
    const A = getREF(),
      key = A.key + getLEN();
    if (getCornerCache() && getCornerCache().key === key) return getCornerCache().list;
    const list = cornersOf(A, getLEN());
    setCornerCache({ key, list });
    return list;
  }

  /* rebuild everything derived from the recordings */
  function rebuild() {
    setSEGS([]);
    setVALID([]);
    setREF(null);
    groupRoutes();
    if (!getROUTES().length) return;
    const newest = getALL().filter((r) => r.d[r.n - 1] >= 200).reduce((a, b) => (a.id > b.id ? a : b));
    const sel = getROUTES().find((g) => g.id === getRouteId()) || getROUTES().find((g) => g.runs.includes(newest));
    setRouteId(sel.id);
    getROUTES().forEach(
      (g, i) =>
        (g.name =
          g.runs.find((r) => r.routeName)?.routeName ||
          g.runs.map((r) => r.c['race_name']?.find((v) => v)).find((v) => v) ||
          (g.circuit ? 'Circuit ' : 'Route ') + (i + 1)),
    );
    setLibrary([]);
    for (const g of getROUTES()) {
      const segs = routeSegs(g);
      if (g === sel) {
        g.cache = segs;
        continue;
      }
      for (const car of [...new Set(segs.map((s) => s.car))]) {
        const ok = segs.filter((s) => s.car === car && s.complete && !s.excluded).sort((a, b) => a.time - b.time);
        getLibrary().push({ g, car, n: segs.filter((s) => s.car === car).length, best: ok[0] || null });
      }
    }
    const segs = sel.cache;
    setIsCircuit(sel.circuit);
    for (const car of [...new Set(segs.map((s) => s.car))]) {
      const ok = segs.filter((s) => s.car === car && s.complete && !s.excluded).sort((a, b) => a.time - b.time);
      getLibrary().push({ g: sel, car, n: segs.filter((s) => s.car === car).length, best: ok[0] || null });
    }
    if (getCarSel() !== 'all' && !segs.some((s) => s.car === getCarSel())) setCarSel('all');
    setSEGS(segs.filter((s) => getCarSel() === 'all' || s.car === getCarSel()));
    setRefKey(getS().refs?.[getRouteId()] || null);
    const r = chooseRef(sel, getSEGS());
    setREF(r.A);
    setLEN(r.len);
    getSEGS().forEach((s, i) => (s.color = PAL[i % PAL.length]));
    setVALID(getSEGS().filter((s) => s.complete && !s.excluded));
  }
  const curRoute = () => getROUTES().find((g) => g.id === getRouteId());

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
