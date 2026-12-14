// NFSU2 Blackbox Analyzer. One app, run by the extension page, the userscript
// shadow window and the widget dock. Everything it reaches through `document`
// comes from the scope, so the shadow host can give it its own root.
'use strict';
import { fromRuns } from '../../lib/compat-out';
import { esc, fmtT, km, med, num, spd as spdOf, unit as unitOf } from '../format';
import { makeRun, parse, readColumns, record } from '../parse';
import { createDraw } from '../draw';
import { createLayout } from '../report/layout';
import { createParts } from '../report/parts';
import { createImages } from '../report/images';
import { createDocs } from '../report/docs';
import { createEmit } from '../report/emit';
import * as tables from '../tables';
import { createStorage } from '../storage';
import { createSaveHost } from '../save/host';
import { makeZip, toBlob } from '../save/blob';
import { createThemeSwap } from '../report/theme';
import { createRouteLine } from '../report/route';
import { createCsv } from '../save/csv';
import { createReportPage } from '../save/report-page';
import { createVideo } from '../save/video';
import { createReplayPage } from '../save/replay-page';
import { createBackup } from '../save/backup';
import * as nav from '../screens/nav';
import { createScreens } from '../screens';
import { createClaude } from '../claude';
import { createBusy, createColumns } from '../ui/busy';
import { createFrame } from '../ui/frame';
import { createToolbar } from '../ui/toolbar';
import { createLoading } from '../ui/loading';
import { createNitrous } from '../ui/nitrous';
import { createReferenceLap } from '../ui/reference';
import { createPresets } from '../ui/presets';
import { createAskActions, createFileActions, createViewActions } from '../ui/actions';
import { createRuns } from '../ui/runs';
import { createListeners } from '../ui/listeners';
import { createStart } from '../ui/start';
import type { Clock, Notice, Scope, Sel, View } from '../contracts';
import { createLibrary } from './library';
import { createReplay } from './replay';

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
  // The settings object grows members the screens attach (`refs`, `pdf`, `tab`) and
  // is rebuilt from DEF on reset, which is deliberate, so it stays untyped.
  let S: any = { ...DEF };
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
  /* ================= the structs the modules take ================= */
  /* A module that needs a dozen related values takes one struct instead of a dozen
     keys. Every member here is an accessor property over the bindings above, so the
     state keeps exactly one owner (this function) and the modules still read and
     write plain fields: `sel.SEGS`, `view.tab`, `clock.rate`. */
  const sel: Sel = {
    get S() {
      return S;
    },
    set S(v) {
      S = v;
    },
    get ALL() {
      return ALL;
    },
    set ALL(v) {
      ALL = v;
    },
    get ROUTES() {
      return ROUTES;
    },
    set ROUTES(v) {
      ROUTES = v;
    },
    get SEGS() {
      return SEGS;
    },
    set SEGS(v) {
      SEGS = v;
    },
    get VALID() {
      return VALID;
    },
    set VALID(v) {
      VALID = v;
    },
    get REF() {
      return REF;
    },
    set REF(v) {
      REF = v;
    },
    get LEN() {
      return LEN;
    },
    set LEN(v) {
      LEN = v;
    },
    get isCircuit() {
      return isCircuit;
    },
    set isCircuit(v) {
      isCircuit = v;
    },
    get routeId() {
      return routeId;
    },
    set routeId(v) {
      routeId = v;
    },
    get carSel() {
      return carSel;
    },
    set carSel(v) {
      carSel = v;
    },
    get refKey() {
      return refKey;
    },
    set refKey(v) {
      refKey = v;
    },
    get library() {
      return library;
    },
    set library(v) {
      library = v;
    },
    get cornerCache() {
      return cornerCache;
    },
    set cornerCache(v) {
      cornerCache = v;
    },
  };
  const viewState: View = {
    get tab() {
      return tab;
    },
    set tab(v) {
      tab = v;
    },
    get sort() {
      return sort;
    },
    set sort(v) {
      sort = v;
    },
    get picked() {
      return picked;
    },
    set picked(v) {
      picked = v;
    },
    get extra() {
      return extra;
    },
    set extra(v) {
      extra = v;
    },
    get cornerSel() {
      return cornerSel;
    },
    set cornerSel(v) {
      cornerSel = v;
    },
    get suspKey() {
      return suspKey;
    },
    set suspKey(v) {
      suspKey = v;
    },
    get lapsOpen() {
      return lapsOpen;
    },
    set lapsOpen(v) {
      lapsOpen = v;
    },
    get jobStop() {
      return jobStop;
    },
    set jobStop(v) {
      jobStop = v;
    },
    get clip() {
      return clip;
    },
    set clip(v) {
      clip = v;
    },
    get zoom() {
      return zoom;
    },
    set zoom(v) {
      zoom = v;
    },
    get linked() {
      return linked;
    },
    set linked(v) {
      linked = v;
    },
    get cursor() {
      return cursor;
    },
    set cursor(v) {
      cursor = v;
    },
    get mapLap() {
      return mapLap;
    },
    set mapLap(v) {
      mapLap = v;
    },
    get mapMode() {
      return mapMode;
    },
    set mapMode(v) {
      mapMode = v;
    },
    get onCursor() {
      return onCursor;
    },
    set onCursor(v) {
      onCursor = v;
    },
    get target() {
      return target;
    },
    set target(v) {
      target = v;
    },
    get va() {
      return va;
    },
    set va(v) {
      va = v;
    },
    get vb() {
      return vb;
    },
    set vb(v) {
      vb = v;
    },
  };
  const clockState: Clock = {
    get clock() {
      return clock;
    },
    set clock(v) {
      clock = v;
    },
    get follow() {
      return follow;
    },
    set follow(v) {
      follow = v;
    },
    get leader() {
      return leader;
    },
    set leader(v) {
      leader = v;
    },
    get rate() {
      return rate;
    },
    set rate(v) {
      rate = v;
    },
  };
  /* ================= routes, laps and statistics ================= */
  /* The algorithms live in routes.ts, stats.ts and groups.ts; library.ts binds them
     to the current settings, route and reference lap. Everything it writes stays
     owned here and travels in as accessors. */
  let cornerCache = null;
  const laps = createLibrary({ sel, spd, PAL });
  const {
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
  } = laps;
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
    nosBursts: (...a: any[]) => (nosBursts as any)(...a),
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
    watchBtn: (...a: any[]) => (watchBtn as any)(...a),
    lead: (...a: any[]) => (lead as any)(...a),
    presets: () => PRESETS,
    shareCard: (s) => shareCard(s),
    split: (...a: any[]) => (splitImpl as any)(...a),
    keep,
    curRoute,
    nosBursts: (...a: any[]) => (nosBursts as any)(...a),
    nosTable: (...a: any[]) => (nosTable as any)(...a),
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
    render: (...a: any[]) => (render as any)(...a),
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
    lead: (...a: any[]) => (lead as any)(...a),
    watchBtn: (...a: any[]) => (watchBtn as any)(...a),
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
    render: (...a: any[]) => (render as any)(...a),
    refresh: (...a: any[]) => (refresh as any)(...a),
    showTab: (...a: any[]) => (showTab as any)(...a),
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
    stop: (...a: any[]) => (stop as any)(...a),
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
    unzipText: (...a: any[]) => (unzipText as any)(...a),
    fromBackup: (...a: any[]) => (fromBackup as any)(...a),
    refresh: (...a: any[]) => (refresh as any)(...a),
    render: (...a: any[]) => (render as any)(...a),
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
  /* The clock, the camera and the rate stay here because the video exporter, the
     scrubber and the keyboard all read them; replay.ts owns the playback loop,
     the HUD frame and the replay tab. */
  let clock = 0,
    follow = false,
    leader = null,
    rate = 1;
  const replay = createReplay({
    $,
    add,
    h,
    h3,
    opts,
    V,
    selected,
    scroll,
    fit,
    text,
    projector,
    refPoints,
    label,
    spd,
    unit,
    fastest,
    refState,
    moments: (...a: any[]) => (moments as any)(...a),
    isTorn: (...a: any[]) => (isTorn as any)(...a),
    getTH: () => TH,
    getClip: () => clip,
    getLEN: () => LEN,
    getREF: () => REF,
    getSEGS: () => SEGS,
    getVALID: () => VALID,
    getClock: () => clock,
    setClock: (v) => (clock = v),
    getFollow: () => follow,
    getLeader: () => leader,
    getRate: () => rate,
  });
  const { duration, indexAt, drawRace, drawHud, gearText, clipOff, span, gapText, replayFrame, stop, playPause } = replay;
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
    imageTables: () => imageTables,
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
    routeLine: (...a: any[]) => (routeLine as any)(...a),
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
    refresh: (...x: any[]) => (refresh as any)(...x),
    render: (...x: any[]) => (render as any)(...x),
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
    render: (...a: any[]) => (render as any)(...a),
    keep,
    refresh: (...a: any[]) => (refresh as any)(...a),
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
    $,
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
  });  (window as any).__nfsu2AnalyzerTeardown = teardown;

  /* ================= start ================= */
  /* The boot and the Blackbox iframe bridge live in ui/start.ts. It runs as soon
     as it is built, exactly where the old IIFE sat. */
  createStart({
    applyLook,
    readEmbedded,
    msg,
    getS: () => S,
    getRouteId: () => routeId,
    setRouteId: (v) => (routeId = v),
    $,
    document,
    EMBED,
    EMBED_MESSAGE,
    embedPost,
    setEmbedParentOrigin: (v) => (embedParentOrigin = v),
    store,
    getALL: () => ALL,
    setALL: (v) => (ALL = v),
    makeRun,
    refresh: (...a: any[]) => (refresh as any)(...a),
    render: (...a: any[]) => (render as any)(...a),
    getTab: () => tab,
    setTab: (v) => (tab = v),
    REPORT,
    load,
    toast,
    setCarSel: (v) => (carSel = v),
    getTorn: () => isTorn(),
  });
  return load;
}
