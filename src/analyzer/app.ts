// NFSU2 Blackbox Analyzer. One app, run by the extension page, the userscript
// shadow window and the widget dock. Everything it reaches through `document`
// comes from the scope, so the shadow host can give it its own root.
'use strict';
import { fromRuns } from '../lib/compat-out';
import { esc, fmtT, km, mean, med, num, pctl, spd as spdOf, unit as unitOf } from './format';
import { average as averageOf, groupSegs as groupSegsOf } from './groups';
import { makeRun, parse, readColumns, record } from './parse';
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
} from './routes';
import { PdfCtx, createPdf } from './pdf';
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
} from './stats';
import { createDraw } from './draw';
import { createReplayGraphics } from './replay';
import { createLayout } from './report/layout';
import { createParts } from './report/parts';
import { createImages } from './report/images';
import { createDocs } from './report/docs';
import { createEmit } from './report/emit';
import * as tables from './tables';
import { createStorage } from './storage';
import { createSaveHost } from './save/host';
import { makeZip, toBlob } from './save/blob';
import { createThemeSwap } from './report/theme';
import { createRouteLine } from './report/route';
import { createCsv } from './save/csv';
import { createReportPage } from './save/report-page';
import { createVideo } from './save/video';
import { createReplayPage } from './save/replay-page';
import { createBackup } from './save/backup';
import * as nav from './screens/nav';
import { createScreens } from './screens';
import { createClaude } from './claude';
import { createBusy, createColumns } from './ui/busy';
import { createFrame } from './ui/frame';
import { createToolbar } from './ui/toolbar';
import { createLoading } from './ui/loading';
import { createNitrous } from './ui/nitrous';
import { createReferenceLap } from './ui/reference';
import { createPresets } from './ui/presets';
import { createAskActions, createFileActions, createViewActions } from './ui/actions';
import { createRuns } from './ui/runs';
import { createListeners } from './ui/listeners';

export function createAnalyzer(scope: any = {}) {
  const document = scope.document || globalThis.document;
  const scroll = scope.scroll || {
    get y() {
      return globalThis.scrollY;
    },
    to: (...args: any[]) => (globalThis as any).scrollTo(...args),
  };
  const addEventListener =
    scope.addEventListener || ((...args: any[]) => (globalThis as any).addEventListener(...args));
  /* ================= basics ================= */
  const PAL = [
    '#6f8cf0',
    '#f0a04b',
    '#4cc38a',
    '#e5668a',
    '#b48cf0',
    '#d8c84a',
    '#4fc3d9',
    '#e5604d',
    '#8fc652',
    '#d98ad6',
    '#c9a27a',
    '#8b97ad',
  ];
  const SETUP = [
    'Front lowering',
    'Rear lowering',
    'Front spring',
    'Rear spring',
    'Front shock',
    'Rear shock',
    'Front sway',
    'Rear sway',
    'Steering ratio',
  ];
  const DEF = {
    units: 'kmh',
    theme: 'dark',
    accent: '#6f8cf0',
    section: 500,
    hard: 5,
    full: 95,
    under: 1.5,
    over: 0.75,
    charted: 5,
    crop: true,
    circuit: 'auto',
    simple: false,
    groups: [],
    ga: null,
    gb: null,
  };
  let S = { ...DEF };
  const REPORT = document.getElementById('embedded');
  const EMBED = new URLSearchParams(location.search).get('embed') === '1';
  const EMBED_MESSAGE = {
    TAKE: 'nfsu2-blackbox-csv',
    READY: 'nfsu2-blackbox-ready',
    CLOSE: 'nfsu2-blackbox-close',
    LOADING: 'nfsu2-blackbox-loading',
    LOADED: 'nfsu2-blackbox-loaded',
  };
  let embedParentOrigin = '*';
  function embedPost(message) {
    if (EMBED && window.parent !== window) window.parent.postMessage(message, embedParentOrigin);
  }
  const SHELL = ['header', '#toast', '#veil', '#job', '#topbtn', '#loading', '#drop', '#dragover', '#help', '#layout']
    .map((q) => document.querySelector(q).outerHTML)
    .join('\n');
  try {
    if (!REPORT && !EMBED) Object.assign(S, JSON.parse(localStorage.getItem('bbx-settings')) || {});
  } catch (e) {}
  const keep = () => {
    if (REPORT || EMBED) return;
    try {
      localStorage.setItem('bbx-settings', JSON.stringify(S));
    } catch (e) {}
  };
  const $ = (id) => document.getElementById(id);
  const spd = (v) => spdOf(v, S.units);
  const unit = () => unitOf(S.units);

  /* ================= parsing and storage ================= */
  const { store, saveRun } = createStorage({
    off: () => Boolean(REPORT) || EMBED || (typeof window !== 'undefined' && (window as any).NFSU2_NO_STORE),
    onError: (message) => toast(message),
  });

  /* ================= routes and laps ================= */
  let ALL = [],
    ROUTES = [],
    SEGS = [],
    VALID = [],
    REF = null,
    LEN = 0,
    isCircuit = false,
    routeId = null,
    carSel = 'all',
    refKey = null,
    library = [];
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
  const lapSegs = (run, line) => lapSegsOf(run, line, S.crop),
    sprintSeg = (run, finish) => sprintSegOf(run, finish, S.crop),
    routeSegs = (g) => routeSegsOf(g, S.crop),
    chooseRef = (g, segs) => chooseRefOf(g, segs, refKey, S.crop),
    label = (s) => labelOf(s, isCircuit),
    isHard = (s, e) => isHardOf(s, e, S.hard),
    stats = (s) => statsOf(s, S),
    segment = (s, a, b) => segmentOf(s, a, b, LEN),
    sections = () => sectionsOf(LEN, S.section),
    detail = (s, a, b) => detailOf(s, a, b, LEN, S.hard),
    reasons = (me, best) => reasonsOf(me, best, S.units),
    theoretical = (list) => theoreticalOf(list, sections(), LEN),
    groupSegs = (g) => groupSegsOf(SEGS, g),
    average = (segs, name, color) => averageOf(segs, name, color, LEN);
  function groupRoutes() {
    ROUTES = groupRoutesOf(ALL, S.circuit);
  }
  /* Corner detection is the one result worth caching across renders. */
  let cornerCache = null;
  function corners() {
    const A = REF,
      key = A.key + LEN;
    if (cornerCache && cornerCache.key === key) return cornerCache.list;
    const list = cornersOf(A, LEN);
    cornerCache = { key, list };
    return list;
  }

  /* rebuild everything derived from the recordings */
  function rebuild() {
    SEGS = [];
    VALID = [];
    REF = null;
    groupRoutes();
    if (!ROUTES.length) return;
    const newest = ALL.filter((r) => r.d[r.n - 1] >= 200).reduce((a, b) => (a.id > b.id ? a : b));
    const sel = ROUTES.find((g) => g.id === routeId) || ROUTES.find((g) => g.runs.includes(newest));
    routeId = sel.id;
    ROUTES.forEach(
      (g, i) =>
        (g.name =
          g.runs.find((r) => r.routeName)?.routeName ||
          g.runs.map((r) => r.c['race_name']?.find((v) => v)).find((v) => v) ||
          (g.circuit ? 'Circuit ' : 'Route ') + (i + 1)),
    );
    library = [];
    for (const g of ROUTES) {
      const segs = routeSegs(g);
      if (g === sel) {
        g.cache = segs;
        continue;
      }
      for (const car of [...new Set(segs.map((s) => s.car))]) {
        const ok = segs.filter((s) => s.car === car && s.complete && !s.excluded).sort((a, b) => a.time - b.time);
        library.push({ g, car, n: segs.filter((s) => s.car === car).length, best: ok[0] || null });
      }
    }
    const segs = sel.cache;
    isCircuit = sel.circuit;
    for (const car of [...new Set(segs.map((s) => s.car))]) {
      const ok = segs.filter((s) => s.car === car && s.complete && !s.excluded).sort((a, b) => a.time - b.time);
      library.push({ g: sel, car, n: segs.filter((s) => s.car === car).length, best: ok[0] || null });
    }
    if (carSel !== 'all' && !segs.some((s) => s.car === carSel)) carSel = 'all';
    SEGS = segs.filter((s) => carSel === 'all' || s.car === carSel);
    refKey = S.refs?.[routeId] || null;
    const r = chooseRef(sel, SEGS);
    REF = r.A;
    LEN = r.len;
    SEGS.forEach((s, i) => (s.color = PAL[i % PAL.length]));
    VALID = SEGS.filter((s) => s.complete && !s.excluded);
  }
  const curRoute = () => ROUTES.find((g) => g.id === routeId);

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
      const v = st.map((x) => x[k]).filter((q) => q != null);
      avg[k] = mean(v);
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
  /* ================= drawing ================= */
  let TH;
  /* The canvas primitives live in draw.ts; the palette, the reference lap and the
     route length stay here and are read through accessors. */
  const draw = createDraw({
    document,
    theme: () => TH,
    setTheme: (v) => (TH = v),
    accent: () => S.accent,
    ref: () => REF,
    len: () => LEN,
    circuit: () => isCircuit,
    section: () => S.section,
    at,
    segment,
    events,
    isHard,
    nosBursts: (...a) => nosBursts(...a),
    pal: () => PAL,
  });
  const {
    theme,
    fit,
    canvas,
    text,
    hue,
    drawLines,
    projector,
    refPoints,
    MODES,
    drawMap,
    MAPKEY,
    wrapText,
    tableLayout,
    drawTable,
  } = draw;
  function applyLook() {
    theme(S.theme);
    document.documentElement.dataset.theme = S.theme;
    document.documentElement.style.setProperty('--acc', S.accent);
  }
  const { cell, textCols, htmlTable } = tables;

  /* ================= the tables, one definition for screen, image, PDF and CSV ================= */
  /* The producers live in tables/data.ts; the adapters below keep every call site
     in this file unchanged. TD() is a function because S, sort and the segment
     lists are reassigned during a rebuild, not mutated in place. */
  let sort = { k: 'time', dir: 1 };
  const TD = () => ({
    SEGS,
    VALID,
    REF,
    LEN,
    isCircuit,
    library,
    STATS,
    SETUP,
    S,
    get sort() {
      return sort;
    },
    fastest,
    refState,
    stats,
    label,
    segment,
    sections,
    detail,
    reasons,
    events,
    isHard,
    newest,
    spread,
    cornerName,
    corners,
    unit,
    spd,
    km,
    lead,
    cornerWatch,
    groupSegs,
    aggregate,
    average,
  });
  const who = (s) => tables.who(TD(), s);
  const startAffected = (s, c) => tables.startAffected(TD(), s, c);
  const setupKey = (r) => tables.setupKey(TD(), r);
  const boardTable = (list = SEGS, keys, pick) => tables.boardTableOf(TD(), list, keys, pick);
  const sectionTable = (list = VALID) => tables.sectionTableOf(TD(), list);
  const lapTimeTable = () => tables.lapTimeTableOf(TD());
  const libraryTable = () => tables.libraryTableOf(TD());
  const cornerRows = (A, B) => tables.cornerRows(TD(), A, B);
  const versusTable = (A, B) => tables.versusTableOf(TD(), A, B);
  const lossRows = (list) => tables.lossRows(TD(), list);
  const lossTable = (list, n, jumps) => tables.lossTableOf(TD(), list, n, jumps);
  const consistencyTable = () => tables.consistencyTableOf(TD());
  const techTable = (list) => tables.techTableOf(TD(), list);
  const shiftTable = (list) => tables.shiftTableOf(TD(), list);
  const tips = () => tables.tipsOf(TD());
  const handlingTable = (list) => tables.handlingTableOf(TD(), list);
  const suspensionTable = (list) => tables.suspensionTableOf(TD(), list);
  const setupHistory = () => tables.setupHistoryOf(TD());
  const setupTable = () => tables.setupTableOf(TD());
  const eventTable = (list) => tables.eventTableOf(TD(), list);
  const groupPair = () => tables.groupPairOf(TD());
  const groupStatTable = (pair) => tables.groupStatTableOf(TD(), pair);
  const groupSectionTable = (pair) => tables.groupSectionTableOf(TD(), pair);
  const groupSetupTable = (pair) => tables.groupSetupTableOf(TD(), pair);
  const groupVerdict = (pair) => tables.groupVerdictOf(TD(), pair);
  /* ================= screen ================= */
  const { TABS, SIMPLE_HIDE, PICKS, visibleTabsOf, navHtml } = nav;
  const visibleTabs = () => visibleTabsOf(S.simple);
  let tab = 'overview',
    picked = null,
    zoom = null,
    cursor = null,
    linked = [],
    va = null,
    vb = null,
    cornerSel = 0,
    mapMode = 'speed',
    extra = '';
  /* The shell, the chart engine, the map card and one module per tab live in
     screens/. Everything they read from this closure is passed as a getter, because
     S, TH, SEGS, VALID, REF, LEN, tab, zoom, cursor and friends are reassigned
     rather than mutated; late consts (refState, watchBtn, lead, PRESETS, shareCard)
     are passed as thunks so they are not touched before their declaration. */
  let mapLap = '';
  let suspKey = null;
  let onCursor = null;
  const screens = createScreens({
    document,
    $,
    esc,
    fmtT,
    km,
    num,
    med,
    label,
    at,
    segment,
    detail,
    reasons,
    cornerName,
    corners,
    fastest,
    newest,
    theoretical,
    startAffected,
    who,
    boardTable,
    sectionTable,
    lapTimeTable,
    libraryTable,
    cornerRows,
    versusTable,
    lossRows,
    lossTable,
    consistencyTable,
    techTable,
    shiftTable,
    tips,
    handlingTable,
    suspensionTable,
    setupHistory,
    eventTable,
    groupPair,
    groupStatTable,
    groupSectionTable,
    groupSetupTable,
    groupVerdict,
    htmlTable,
    fit,
    text,
    drawLines,
    drawMap,
    projector,
    refPoints,
    MODES,
    MAPKEY,
    SETUP,
    unit,
    spd,
    refState: () => refState(),
    watchBtn: (...a) => watchBtn(...a),
    lead: (...a) => lead(...a),
    presets: () => PRESETS,
    shareCard: (s) => shareCard(s),
    split: (...a) => splitImpl(...a),
    keep,
    curRoute,
    nosBursts: (...a) => nosBursts(...a),
    nosTable: (...a) => nosTable(...a),
    circuit: () => isCircuit,
    getS: () => S,
    getTheme: () => TH,
    getTarget: () => target,
    getSEGS: () => SEGS,
    getVALID: () => VALID,
    getREF: () => REF,
    getLEN: () => LEN,
    getLibrary: () => library,
    getTab: () => tab,
    getPicked: () => picked,
    getCornerSel: () => cornerSel,
    getSuspKey: () => suspKey,
    getMapMode: () => mapMode,
    setMapMode: (v) => (mapMode = v),
    getExtra: () => extra,
    getVA: () => va,
    getVB: () => vb,
    setVA: (v) => (va = v),
    setVB: (v) => (vb = v),
    getMapLap: () => mapLap,
    setMapLap: (v) => (mapLap = v),
    getZoom: () => zoom,
    setZoom: (v) => (zoom = v),
    getCursor: () => cursor,
    setCursor: (v) => (cursor = v),
    getOnCursor: () => onCursor,
    setOnCursor: (v) => (onCursor = v),
    getLinked: () => linked,
    onZoom: () => zoomUI(),
  });
  const {
    view,
    toast,
    msg,
    selected,
    h,
    h3,
    opts,
    add,
    tiles,
    summaryTiles,
    card,
    chart,
    paint,
    repaint,
    barsChart,
    series,
    legend,
    diffChannel,
    mapCard,
    closeupDraw,
    gripDraw,
    WHEELS,
    V,
  } = screens;

  /* ================= wiring: what the modules own ================= */
  /* The work moved out of this file: claude.ts for the Ask Claude flow, ui/ for the
     busy line, the two columns, the pinned toolbar, the reference lap, nitrous, the
     presets, the screen frame and loading. The state they share stays here and goes
     in as an accessor, and every helper or late `const` they call goes in as a thunk
     so nothing is read before it exists. */
  let jobStop = null,
    target = null,
    lapsOpen = false;
  const { job, painted, busy } = createBusy({
    $,
    getJobStop: () => jobStop,
    setJobStop: (v) => (jobStop = v),
    msg,
  });
  const { split: splitImpl } = createColumns({ add, setTarget: (v) => (target = v) });
  const { refState, setRef, refSelect } = createReferenceLap({
    getS: () => S,
    getRouteId: () => routeId,
    getSEGS: () => SEGS,
    getREF: () => REF,
    getVALID: () => VALID,
    keep,
    setCornerCache: (v) => (cornerCache = v),
    setZoom: (v) => (zoom = v),
    setCursor: (v) => (cursor = v),
    setClip: (v) => (clip = v),
    rebuild,
    render: (...a) => render(...a),
    toast,
    label,
    fastest,
    esc,
    fmtT,
  });
  const { renderDock, zoomUI, measure, jumpTo } = createToolbar({
    document,
    $,
    scroll,
    view,
    selected,
    opts,
    esc,
    label,
    fmtT,
    km,
    groupPair,
    refSelect,
    PICKS,
    getS: () => S,
    getSEGS: () => SEGS,
    getTab: () => tab,
    getVA: () => va,
    getVB: () => vb,
    getZoom: () => zoom,
    getLinked: () => linked,
    getLapsOpen: () => lapsOpen,
  });
  const { nosBursts, nosTable } = createNitrous({
    circuit: () => isCircuit,
    who,
    lead: (...a) => lead(...a),
    watchBtn: (...a) => watchBtn(...a),
    km,
    num,
    spd,
  });
  const { PRESETS, PKEYS, snapshot, emptyGroups, custom, applyPreset, autoFill, handGroups } = createPresets({
    getS: () => S,
    getALL: () => ALL,
    getVALID: () => VALID,
    DEF,
    SETUP,
    setupKey,
    keep,
    render: (...a) => render(...a),
    refresh: (...a) => refresh(...a),
    showTab: (...a) => showTab(...a),
    toast,
    msg,
    getCarSel: () => carSel,
    setCarSel: (v) => (carSel = v),
    setMapMode: (v) => (mapMode = v),
    setFollow: (v) => (follow = v),
  });
  const { refresh, showTab, render } = createFrame({
    document,
    scroll,
    $,
    REPORT,
    V,
    getS: () => S,
    getTab: () => tab,
    setTab: (v) => (tab = v),
    setPicked: (v) => (picked = v),
    setZoom: (v) => (zoom = v),
    setCursor: (v) => (cursor = v),
    setLinked: (v) => (linked = v),
    setTarget: (v) => (target = v),
    setMapLap: (v) => (mapLap = v),
    setSEGS: (v) => (SEGS = v),
    setVALID: (v) => (VALID = v),
    setROUTES: (v) => (ROUTES = v),
    setLibrary: (v) => (library = v),
    setCornerCache: (v) => (cornerCache = v),
    setClip: (v) => (clip = v),
    setVA: (v) => (va = v),
    setVB: (v) => (vb = v),
    setCornerSel: (v) => (cornerSel = v),
    setClock: (v) => (clock = v),
    setRefKey: (v) => (refKey = v),
    setLeader: (v) => (leader = v),
    setSuspKey: (v) => (suspKey = v),
    setLapsOpen: (v) => (lapsOpen = v),
    setOnCursor: (v) => (onCursor = v),
    getSEGS: () => SEGS,
    getROUTES: () => ROUTES,
    getALL: () => ALL,
    getRouteId: () => routeId,
    getCarSel: () => carSel,
    circuit: () => isCircuit,
    torn: () => isTorn(),
    presets: () => PRESETS,
    stop: (...a) => stop(...a),
    rebuild,
    keep,
    msg,
    applyLook,
    view,
    measure,
    renderDock,
    renderVideo: () => renderVideo(),
    visibleTabs,
    navHtml,
    curRoute,
  });
  const { load, getPendingGroup, setPendingGroup } = createLoading({
    torn: () => isTorn(),
    getALL: () => ALL,
    getSEGS: () => SEGS,
    getS: () => S,
    setRouteId: (v) => (routeId = v),
    setCarSel: (v) => (carSel = v),
    makeRun,
    saveRun,
    job,
    painted,
    unzipText: (...a) => unzipText(...a),
    fromBackup: (...a) => fromBackup(...a),
    refresh: (...a) => refresh(...a),
    render: (...a) => render(...a),
    msg,
    keep,
  });
  const { QUESTIONS, buildPrompt, canAsk, ask, copyBrief, stopAsk, getAnswers, setAnswers, getDraft, setDraft } =
    createClaude({
      add,
      h,
      esc,
      $,
      msg,
      getS: () => S,
      getSEGS: () => SEGS,
      getVALID: () => VALID,
      getLEN: () => LEN,
      circuit: () => isCircuit,
      at,
      newest,
      label,
      unit,
      spd,
      num,
      km,
      cell,
      routeLine: () => routeLine(),
      groupPair,
      boardTable,
      sectionTable,
      lossTable,
      consistencyTable,
      shiftTable,
      handlingTable,
      suspensionTable,
      setupTable,
      eventTable,
      groupVerdict,
      groupStatTable,
      groupSectionTable,
      groupSetupTable,
      SETUP,
      V,
    });

  /* ================= replay ================= */
  let clock = 0,
    playing = false,
    last = 0,
    follow = false,
    leader = null,
    rate = 1;
  /* Drawing and geometry live in replay.ts; the clock stays here because the
     video exporter, the scrubber and the keyboard all read it. */
  const replayGraphics = createReplayGraphics({
    getTheme: () => TH,
    text,
    projector,
    refPoints,
    label,
    spd,
    unit,
    getClip: () => clip,
    getLen: () => LEN,
    getRef: () => REF,
    refState: () => refState(),
    fastest,
    getClock: () => clock,
  });
  const { duration, indexAt, drawRace, drawHud, gearText, clipOff, span, gapText } = replayGraphics;

  /* one frame of the race: used on screen, in the video and in the PDF snapshots */

  /* when a clip is on, every lap's clock starts where it reaches the clip */

  /* seconds each car is behind the car it is measured against, at the same spot */
  function replayFrame() {
    const cv = $('ghost');
    if (!cv) return;
    const list = selected(),
      H = Math.max(
        230,
        Math.min(
          620,
          innerHeight - (cv.getBoundingClientRect().top + scroll.y) - ($('playbar')?.offsetHeight || 100) - 10,
        ),
      ),
      [g, w] = fit(cv, H);
    const now = drawRace(g, 0, 0, w, H, list, clock, { follow, leader, off: clipOff(list) });
    const meter = (v, col) =>
      '<div class="meter"><i style="width:' +
      Math.round(100 * Math.max(0, Math.min(1, v || 0))) +
      '%;background:' +
      col +
      '"></i></div>';
    $('hud').innerHTML = list
      .map((s, n) => {
        const i = now[n],
          c = s.c,
          st = c.steer ? c.steer[i] : 0;
        return (
          '<div class="card"><span class="sw" style="background:' +
          s.color +
          '"></span>' +
          esc(label(s)) +
          (c.nitrous_on?.[i] > 0.5 ? ' <b style="color:#ff4fd8">NOS</b>' : '') +
          '<div style="font-size:24px"><b>' +
          num(spd(s.kmh[i]), 0) +
          '</b> <span class="dim" style="font-size:13px">' +
          unit() +
          ' · gear ' +
          gearText(s, i) +
          (c.rpm ? ' · ' + Math.round(c.rpm[i]) + ' rpm' : '') +
          gapText(list, s, i) +
          '</span></div><span class="dim">Throttle</span>' +
          meter(c.throttle?.[i], '#2fb574') +
          '<span class="dim">Brake</span>' +
          meter(c.brake?.[i], '#e5604d') +
          '<span class="dim">Steering: ' +
          (Math.abs(st) < 0.05 ? 'straight' : Math.round(Math.abs(st) * 100) + '% ' + (st < 0 ? 'left' : 'right')) +
          '</span></div>'
        );
      })
      .join('');
    $('scrub').max = span(list);
    $('scrub').value = clock;
    $('clock').textContent = fmtT(clock);
  }
  function stop() {
    playing = false;
    const b = $('play');
    if (b) b.textContent = 'Play';
  }
  function tick(now) {
    if (!playing || isTorn()) return;
    const d = span(selected());
    clock = Math.min(d, clock + (Math.max(0, now - last) / 1000) * rate);
    last = now;
    if (clock >= d) stop();
    replayFrame();
    if (playing) requestAnimationFrame(tick);
  }
  function playPause() {
    if (playing) return stop();
    if (clock >= span(selected())) clock = 0;
    playing = true;
    $('play').textContent = 'Pause';
    last = performance.now();
    requestAnimationFrame(tick);
  }
  V.replay = () => {
    const list = selected();
    clock = Math.min(clock, span(list));
    add(h('Replay', clip ? '' : 'The selected laps start together and race each other.'));
    if (clip)
      add(
        '<div class="card clipbar"><span>Showing <b>' +
          esc(clip.title) +
          '</b>: the cars enter it at the same moment.</span><button data-act="fullrace">Back to the full race</button></div>',
      );
    add('<div class="card" style="padding:6px"><canvas id="ghost"></canvas></div>');
    add(
      '<div id="playbar"><div class="row"><button id="play" class="primary" data-act="play" style="min-width:74px">Play</button><input type="range" id="scrub" min="0" step="0.02" style="flex:1;min-width:120px" aria-label="Replay time"><b id="clock"></b></div>' +
        '<div class="row"><label>Speed <select id="rate">' +
        [0.25, 0.5, 1, 2, 4, 8]
          .map((v) => '<option value="' + v + '"' + (v === rate ? ' selected' : '') + '>' + v + '×</option>')
          .join('') +
        '</select></label><label><input type="checkbox" id="follow"' +
        (follow ? ' checked' : '') +
        '> Follow camera</label><label>on <select id="leader">' +
        opts(list, leader) +
        '</select></label><button data-act="video">Make video</button><button data-act="replay-html">Replay page</button></div></div>',
    ).style.display = 'contents';
    add('<div id="videoout"></div>');
    add('<div class="grid" id="hud" style="margin-top:10px"></div>');
    const m = moments(SEGS.length > 6 ? list : VALID.length ? VALID.slice(0, 6) : list);
    if (m.length)
      add(
        h3('Key moments', 'Where time was lost or something happened. Press Watch to see it.') +
          '<div class="moments">' +
          m
            .map(
              (x) =>
                '<div class="card"><span><b>' +
                esc(x.title) +
                '</b><br><span class="dim">' +
                esc(x.text) +
                '</span></span>' +
                x.btn +
                '</div>',
            )
            .join('') +
          '</div>',
      );
    replayFrame();
  };
  /* ================= saving files ================= */
  const { askFileName, saveFile, stampName } = createSaveHost({ document, msg });
  /* the runs on screen written in another logger's columns (compat-out.js) */
  const { saveCsv, cornerCsvTable, saveCompatCsv } = createCsv({
    selected,
    valid: () => VALID,
    corners,
    detail,
    cornerName,
    label,
    spd,
    unit,
    circuit: () => isCircuit,
    num,
    km,
    imageTables,
    msg,
    askFileName,
    saveFile,
    stampName,
  });
  /* run fn with the export theme, then put the screen theme back */
  const withTheme = createThemeSwap({
    theme: () => TH,
    look: theme,
    setTheme: (v) => (TH = v),
    pdf: () => S.pdf,
  });

  /* ---------- images of tables and charts ---------- */
  const { tableImage, imageTables, shareCard, savePng } = createImages({
    withTheme,
    canvas,
    text,
    tableLayout,
    drawTable,
    drawLines,
    drawMap,
    at,
    stats,
    fastest,
    theme: () => TH,
    accent: () => S.accent,
    section: () => S.section,
    valid: () => VALID,
    segs: () => SEGS,
    circuit: () => isCircuit,
    len: () => LEN,
    curRoute,
    label,
    num,
    spd,
    unit,
    fmtT,
    routeLine,
    tables: { boardTable, sectionTable, lapTimeTable, groupPair, groupStatTable },
    saveFile,
    stampName,
    toBlob,
  });
  const { routeLine } = createRouteLine({
    route: curRoute,
    len: () => LEN,
    circuit: () => isCircuit,
    car: () => carSel,
  });
  /* ---------- CSV ---------- */

  /* ---------- reports: one layout, written as a vector PDF or as PNG pictures ---------- */
  const layout = createLayout({
    canvas,
    text,
    wrapText,
    drawTable,
    drawLines,
    theme: () => TH,
    accent: () => S.accent,
    routeLine,
    label,
    len: () => LEN,
  });
  const { PW, PH, M, document_ } = layout;
  const { cover, lapBars, snapshots } = createParts({
    PW,
    PH,
    M,
    text,
    wrapText,
    drawMap,
    drawRace,
    barsChart,
    fmtT,
    duration,
    theme: () => TH,
    fastest,
    valid: () => VALID,
    ref: () => REF,
    label,
    summaryTiles,
    routeLine,
    circuit: () => isCircuit,
  });
  const { summaryDoc, fullDoc, cornerDoc, DOCS, DOCNAME } = createDocs({
    document_,
    withTheme,
    PW,
    PH,
    M,
    theme: () => TH,
    section: () => S.section,
    circuit: () => isCircuit,
    len: () => LEN,
    ref: () => REF,
    refState,
    valid: () => VALID,
    segs: () => SEGS,
    selected,
    corners,
    answers: () => getAnswers(),
    library: () => library,
    fastest,
    at,
    detail,
    reasons,
    label,
    cornerName,
    unit,
    spd,
    num,
    km,
    series,
    diffChannel,
    startAffected,
    who,
    WHEELS,
    text,
    routeLine,
    tips,
    drawMap,
    drawLines,
    closeupDraw,
    gripDraw,
    cover,
    lapBars,
    snapshots,
    tips,
    tables: {
      boardTable,
      lapTimeTable,
      sectionTable,
      libraryTable,
      lossTable,
      consistencyTable,
      techTable,
      shiftTable,
      handlingTable,
      suspensionTable,
      setupTable,
      setupHistory,
      eventTable,
      groupPair,
      groupStatTable,
      groupSectionTable,
      groupSetupTable,
      groupVerdict,
      versusTable,
    },
  });
  const { saveCornerPicture, savePdf, saveReportPng } = createEmit({
    docs: DOCS,
    names: DOCNAME,
    document,
    toBlob,
    makeZip,
    saveFile,
    stampName,
    theme: () => TH,
    look: theme,
    setTheme: (v) => (TH = v),
    pdf: () => S.pdf,
    route: curRoute,
    corners,
    cornerSel: () => cornerSel,
    cornerDoc,
  });
  /* ---------- the whole app with your data inside, as one web page ---------- */
  const { reportPage, saveReport, readEmbedded } = createReportPage({
    $,
    REPORT,
    SHELL,
    record,
    all: () => ALL,
    routeId: () => routeId,
    settings: () => S,
    saveFile,
    stampName,
  });

  /* ---------- ghost replay as video and as a web page ---------- */
  const vid = createVideo({
    $,
    esc,
    canvas,
    text,
    drawRace,
    drawHud,
    selected,
    span,
    clipOff,
    refPoints,
    route: curRoute,
    clip: () => clip,
    getFollow: () => follow,
    getLeader: () => leader,
    stop,
    job,
    msg,
    toast,
    theme: () => TH,
    setTheme: (v) => (TH = v),
    fmtT,
    document,
  });
  const { renderVideo, dropVideo, makeVideo } = vid;
  const { replayPage, saveReplayPage } = createReplayPage({
    selected,
    refPoints,
    indexAt,
    spd,
    label,
    route: curRoute,
    unit,
    saveFile,
    stampName,
  });

  /* ---------- backup ---------- */
  const { saveBackup, unzipText, fromBackup } = createBackup({
    groups: () => S.groups,
    all: () => ALL,
    keep,
    saveFile,
    stampName,
    makeZip,
    record,
  });

  /* ================= jumping into the replay ================= */
  let clip = null;
  /* show the stretch from a to b metres, both cars entering it at the same moment */
  function watch(key, other, a, b, title) {
    const me = SEGS.find((s) => s.key === key);
    if (!me) return;
    let ref =
      SEGS.find((s) => s.key === other && s !== me) ||
      (refState() === 'lap' && REF !== me ? REF : [...VALID].sort((x, y) => x.time - y.time).find((s) => s !== me)) ||
      null;
    picked = new Set([key, ref?.key].filter(Boolean));
    leader = key;
    follow = true;
    clip = { a: Math.max(0, a), b: Math.min(LEN, b), title, ref: ref?.key };
    clock = 0;
    showTab('replay');
    playPause();
  }
  const watchBtn = (key, other, a, b, title, text) =>
    '<button class="play" data-watch="' +
    esc([key, other || '', Math.round(a), Math.round(b), title].join('|')) +
    '" title="Watch in the replay">▶' +
    (text ? ' ' + esc(text) : '') +
    '</button>';
  const lead = (text, btn) => ({ t: text, html: btn + ' ' + esc(text) });
  const cornerWatch = (x, other, text) => watchBtn(x.s.key, other, x.c.a - 80, x.c.b + 80, cornerName(x.c), text);
  /* the moments worth watching among the laps shown */
  function moments(list) {
    const out = [];
    for (const x of lossRows(list).slice(0, 6))
      out.push({
        title: cornerName(x.c),
        text: who(x.s).t + ' loses ' + x.loss.toFixed(2) + ' s',
        btn: cornerWatch(x, x.top.key, 'Watch'),
      });
    const cs = corners(),
      best = fastest(VALID);
    if (best) {
      const gaps = [];
      let from = 0;
      for (const c of [...cs, { a: LEN, b: LEN }]) {
        if (c.a - from > 200) gaps.push([from, c.a]);
        from = c.b;
      }
      const worst = [];
      for (const s of list) {
        if (s === best || !s.complete) continue;
        for (const [a, b] of gaps) {
          if (a < 10 && s.standing) continue;
          const m = segment(s, a, b),
            r = segment(best, a, b);
          if (m && r && m.time - r.time > 0.1) worst.push({ s, a, b, loss: m.time - r.time });
        }
      }
      for (const w of worst.sort((a, b) => b.loss - a.loss).slice(0, 3))
        out.push({
          title: 'Straight from ' + km(w.a) + ' to ' + km(w.b) + ' km',
          text: who(w.s).t + ' loses ' + w.loss.toFixed(2) + ' s',
          btn: watchBtn(w.s.key, best.key, w.a, w.b, 'Straight at ' + km(w.a) + ' km', 'Watch'),
        });
    }
    const seen = [];
    for (const s of list) {
      for (const e of events(s)
        .filter(
          (e) =>
            isHard(s, e) || e.label === 'Reset' || (e.label === 'Landing' && s.c['events_landing_air']?.[e.i] > 0.6),
        )
        .slice(0, 3)) {
        const d = s.x[e.i];
        if (seen.some((q) => q[0] === e.label && Math.abs(q[1] - d) < 150)) continue;
        seen.push([e.label, d]);
        out.push({
          title: (e.label === 'Impact' ? 'Hard hit' : e.label) + ' at ' + km(d) + ' km',
          text: who(s).t,
          btn: watchBtn(
            s.key,
            '',
            d - 90,
            d + 90,
            (e.label === 'Impact' ? 'Hard hit' : e.label) + ' at ' + km(d) + ' km',
            'Watch',
          ),
        });
      }
    }
    return out.slice(0, 14);
  }

  /* ================= events ================= */
  /* Run/record bookkeeping. The two delete/undo handlers and the arm helper live
     in ui/runs.ts; the state they rewrite stays here behind accessors. */
  const { armed, run, removeRecording, restoreRecordings } = createRuns({
    getALL: () => ALL,
    setALL: (v) => (ALL = v),
    getS: () => S,
    getRouteId: () => routeId,
    setRouteId: (v) => (routeId = v),
    curRoute,
    store,
    keep,
    refresh: (...x) => refresh(...x),
    render: (...x) => render(...x),
    toast,
    getAnswers: () => getAnswers(),
    setAnswers: (v) => setAnswers(v),
    saveRun,
  });
  /* The handlers live in ui/actions.ts, grouped by what they touch, and are
     spread back into one table so every data-act name stays the same. */
  const actFile = createFileActions({
    $,
    busy,
    saveFile,
    stampName,
    vid,
    makeVideo,
    getRate: () => rate,
    dropVideo,
    saveReplayPage,
    savePdf,
    saveReportPng,
    saveCornerPicture,
    savePng,
    saveCsv,
    saveCompatCsv,
    saveBackup,
    saveReport,
  });
  const actView = createViewActions({
    $,
    render: (...a) => render(...a),
    keep,
    refresh: (...a) => refresh(...a),
    playPause,
    paint,
    repaint,
    zoomUI,
    corners,
    handGroups,
    getVA: () => va,
    setVA: (v) => (va = v),
    getVB: () => vb,
    setVB: (v) => (vb = v),
    setZoom: (v) => (zoom = v),
    getLinked: () => linked,
    getLapsOpen: () => lapsOpen,
    setLapsOpen: (v) => (lapsOpen = v),
    setClip: (v) => (clip = v),
    setPicked: (v) => (picked = v),
    setFollow: (v) => (follow = v),
    setClock: (v) => (clock = v),
    getCornerSel: () => cornerSel,
    setCornerSel: (v) => (cornerSel = v),
    getS: () => S,
    setS: (v) => (S = v),
    DEF,
  });
  const actAsk = createAskActions({
    $,
    QUESTIONS,
    ask,
    copyBrief,
    stopAsk,
    buildPrompt,
    saveFile,
    stampName,
  });
  const ACT = { ...actFile, ...actView, ...actAsk };
  /* Every listener, timer and the teardown hook live in ui/listeners.ts. app.ts
     keeps the state they drive and hands it over as accessors. */
  const { teardown, isTorn } = createListeners({
    ACT,
    PKEYS,
    QUESTIONS,
    SETUP,
    addEventListener,
    applyLook,
    applyPreset,
    armed,
    ask,
    autoFill,
    canAsk,
    copyBrief,
    corners,
    curRoute,
    custom,
    document,
    getAnswers,
    handGroups,
    jumpTo,
    keep,
    load,
    msg,
    playPause,
    refresh,
    removeRecording,
    render,
    replayFrame,
    restoreRecordings,
    run,
    saveRun,
    screens,
    scroll,
    selected,
    setAnswers,
    setDraft,
    setPendingGroup,
    setRef,
    showTab,
    span,
    stop,
    store,
    toast,
    view,
    visibleTabs,
    watch,
    getALL: () => ALL,
    getREPORT: () => REPORT,
    getS: () => S,
    getSEGS: () => SEGS,
    getVALID: () => VALID,
    getClock: () => clock,
    getIsCircuit: () => isCircuit,
    getJobStop: () => jobStop,
    getLapsOpen: () => lapsOpen,
    getLibrary: () => library,
    getRouteId: () => routeId,
    getSort: () => sort,
    getTab: () => tab,
    setALL: (v) => (ALL = v),
    setCarSel: (v) => (carSel = v),
    setClip: (v) => (clip = v),
    setClock: (v) => (clock = v),
    setCornerSel: (v) => (cornerSel = v),
    setExtra: (v) => (extra = v),
    setFollow: (v) => (follow = v),
    setJobStop: (v) => (jobStop = v),
    setLapsOpen: (v) => (lapsOpen = v),
    setLeader: (v) => (leader = v),
    setPicked: (v) => (picked = v),
    setRate: (v) => (rate = v),
    setRouteId: (v) => (routeId = v),
    setSort: (v) => (sort = v),
    setSuspKey: (v) => (suspKey = v),
    setTab: (v) => (tab = v),
    setVa: (v) => (va = v),
    setVb: (v) => (vb = v),
  });  window.__nfsu2AnalyzerTeardown = teardown;

  /* ================= start ================= */
  (async () => {
    applyLook();
    let recs;
    if (REPORT) {
      try {
        const data = await readEmbedded();
        if (isTorn()) return;
        Object.assign(S, data.settings);
        recs = data.runs;
        routeId = data.route;
      } catch (e) {
        if (isTorn()) return;
        msg('This report could not be opened in this browser.');
        return;
      }
      applyLook();
      for (const id of ['add', 'clearall', 'preset']) $(id).style.display = 'none';
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>[data-del],[data-gfiles],[data-act=restore]{display:none}</style>',
      );
      document
        .querySelector('header h1')
        .insertAdjacentHTML('beforeend', ' <span style="font-size:12px">shared report</span>');
    } else if (EMBED) {
      recs = [];
      tab = 'overview';
    } else {
      recs = (await store('readonly', (s) => s.getAll())) || [];
      if (isTorn()) return;
      tab = S.tab || 'overview';
    }
    for (const rec of recs.sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (isTorn()) return;
      try {
        ALL.push(makeRun(rec));
      } catch (e) {
        msg('One saved recording could not be read and was skipped.');
      }
      await new Promise((r) => setTimeout(r));
    }
    if (isTorn()) return;
    if (!REPORT) routeId = S.route || null;
    refresh();
    render();
    if (EMBED) embedPost({ type: EMBED_MESSAGE.READY });
  })();

  /* ---------- Blackbox iframe bridge ---------- */
  if (EMBED) {
    window.addEventListener('message', async (event) => {
      if (event.source !== window.parent) return;
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*nfsu2\.xyz(?::\d+)?$/i.test(event.origin)) return;
      const message = event.data;
      if (!message || typeof message !== 'object' || message.type !== EMBED_MESSAGE.TAKE) return;
      if (typeof message.csv !== 'string' || !message.csv.trim()) return;
      embedParentOrigin = event.origin;
      const name = String(message.name || 'blackbox.csv').slice(0, 180);
      if (ALL.some((run) => run.text === message.csv)) {
        embedPost({ type: EMBED_MESSAGE.LOADED, name });
        return;
      }
      embedPost({ type: EMBED_MESSAGE.LOADING, name });
      ALL = [];
      routeId = null;
      carSel = 'all';
      try {
        await load([{ name, text: async () => message.csv }]);
        if (ALL.some((run) => run.text === message.csv)) embedPost({ type: EMBED_MESSAGE.LOADED, name });
        else toast('The supplied CSV could not be loaded. Check that it is a Blackbox recording.');
      } catch (error) {
        toast(error && error.message ? error.message : 'Could not load the recording.');
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') embedPost({ type: EMBED_MESSAGE.CLOSE });
    });
  }

  return load;
}
