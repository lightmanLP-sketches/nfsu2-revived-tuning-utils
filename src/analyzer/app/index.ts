// NFSU2 Blackbox Analyzer. One app, run by the extension page, the userscript
// shadow window and the widget dock. Everything it reaches through `document`
// comes from the scope, so the shadow host can give it its own root.
'use strict';
import { esc, fmtT, km, med, num, spd as spdOf, unit as unitOf } from '../format';
import { DEF, PAL, SETUP } from '../settings/defaults';
import { migrateSavedSettings } from '../settings/migrate';
import { makeRunFromTakeInSlices, makeRunInSlices, record } from '../parse';
import { createDraw } from '../draw';
import { createLayout } from '../report/layout';
import { createParts } from '../report/parts';
import { createImages } from '../report/images';
import { createDocs } from '../report/docs';
import { createEmit } from '../report/emit';
import * as tables from '../tables';
import { AnalyzerStorage } from '../storage';
import { createSaveHost } from '../export/host';
import { makeZip, toBlob } from '../export/blob';
import { createThemeSwap } from '../report/theme';
import { createRouteLine } from '../report/route';
import { createCornerCloseup } from '../report/corner-closeup';
import { createCsv } from '../export/csv';
import { createReportPage } from '../export/report-page';
import { ReplayVideo } from '../export/video';
import { createReplayPage } from '../export/replay-page';
import { createBackup } from '../export/backup';
import * as nav from '../screens/nav';
import { createScreens } from '../screens';
import { ClaudeAsk } from '../claude';
import { createHistory } from '../features/history';
import { createBusy, createColumns } from '../ui/busy';
import { ScreenFrame } from '../ui/frame';
import { DisplayOptions } from '../display/options';
import { TablesDisplay } from '../display/tables';
import { LapsPanel } from '../display/laps';
import { applyLook as applyThemeLook, paletteFor } from '../theme/apply';
import { cleanTheme } from '../theme/themes';
import { createHelp } from '../help/tips';
import { balanceText } from '../analysis/balance';
import { createToolbar } from '../ui/toolbar';
import { RecordingLoader } from '../ui/loading';
import { createNitrous } from '../ui/nitrous';
import { ReferenceLap } from '../ui/reference';
import { createPresets } from '../ui/presets';
import { createAskActions, createFileActions, createViewActions } from '../ui/actions';
import { createSettingsActions } from '../ui/settings-actions';
import { ThemeEditor } from '../theme/editor';
import { Cropper } from '../ui/cropper';
import { resetMapViews } from '../ui/map-zoom';
import { RecordingRuns } from '../ui/runs';
import { AppListeners } from '../ui/listeners';
import { AnalyzerLanguage } from '../ui/language';
import { createStart } from '../ui/start';
import { GuidedTour } from '../ui/tour';
import { tellWhatsNew } from '../ui/whats-new';
import type { Action, AnalyzerElement, Clock, ElementLookup, LinkedChart, LossRow, Run, Scope, Segment, SegmentPick, SelectedSegments, Sel, Settings, Themeish, View } from '../contracts';
import type { Corner, ReplayFrameOptions, ReplayMoment, RouteGroup, StoredRun, ThemeFile, ThemePalette } from '../model';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { FoldOptions } from '../display/tables';
import { RaceSheetLibrary } from '../features/race-sheet-library';
import { ShareText } from '../features/share-text';
import { ClearPanel } from '../ui/clear-panel';
import { FeatureActions } from '../ui/feature-actions';
import { copyOrSave } from '../ui/copy-text';
import { prepareFirstScreen } from '../ui/first-screen';
import { createRoad } from '../replay/road';
import { TrackCentre } from '../replay/track-centre';
import { IdealLine } from '../replay/ideal-line';
import { StartTable } from '../features/race-starts';
import { RoadEdges } from '../analysis/road-edges';
import { CornerGeometry } from '../analysis/corner-geometry';
import { lineScale } from '../display/line-width';
import { TunePlanner } from '../screens/tune-planner';
import { SaveShelf } from '../features/save-shelf';
import { SAVED_ID } from '../features/saved-car';
import { DynoCards } from '../features/dyno-cards';
import { DynoPicture } from '../report/dyno-picture';
import { TuneEffects } from '../features/tune-effects';
import { setupAdvice } from '../features/setup-advice';
import { SessionLibrary } from './library';
import { ReplayController } from './replay';
import { ReplayMoments } from './replay-moments';

import { AnalyzerEnvironment, type AnalyzerScope } from './environment';

interface HostWindow extends Window {
  __nfsu2AnalyzerTeardown?: Action;
}

export function createAnalyzer(scope: AnalyzerScope = {}) {
  const env = new AnalyzerEnvironment(scope);
  const { document, scroll, addEventListener } = env;
  const REPORT = env.report;
  const EMBED = env.embed;
  const EMBED_MESSAGE = env.messages;
  const SHELL = env.shell;
  const HOST = scope.host;
  const embedPost = env.embedPost.bind(env);
  const setEmbedParentOrigin = env.setEmbedParentOrigin.bind(env);
  /* ================= basics ================= */
  let S: Settings = { ...DEF };
  const saved = migrateSavedSettings(env.readSettings(), DEF);
  if (saved) {
    Object.assign(S, saved.settings);
    if (saved.changed) env.keepSettings(S);
  }
  if (HOST?.theme) {
    const wanted = String(HOST.theme);
    S.theme = wanted === 'map' ? 'menu' : wanted;
    if (wanted === 'custom' && HOST.custom) {
      try { S.custom = cleanTheme(HOST.custom); } catch (_) { /* keep saved custom */ }
    }
  }
  const keep = () => env.keepSettings(S);
  const postHost = (message: any) => {
    if (HOST?.post) HOST.post(message);
    else if (EMBED) embedPost(message);
  };
  function announceTheme(all = false) {
    if (S.theme === 'custom' && S.custom) postHost({ type: 'nfsu2-blackbox-theme-add', theme: S.custom });
    postHost({ type: 'nfsu2-blackbox-theme', theme: S.theme, all });
  }
  function requestReload() {
    if (HOST?.post || EMBED) postHost({ type: 'nfsu2-blackbox-reload' });
    else location.reload();
  }
  const $ = ((id: string) => document.getElementById(id) as AnalyzerElement) as ElementLookup;
  const spd: import('../contracts').SpeedText = (v) => spdOf(v, S.units);
  const unit = () => unitOf(S.units);

  /* ================= parsing and storage ================= */
  const storage = new AnalyzerStorage(
    () => env.storageBlocked,
    (message) => toast(message),
    scope.sharedStorage ?? null,
  );
  const records = storage;
  const saveRun = storage.saveRun.bind(storage);

  /* ================= routes and laps ================= */
  let ALL = [],
    ROUTES = [],
    SEGS = [],
    VALID = [],
    REF = null,
    LEN = 0,
    WIN = { a: 0, b: 0 },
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
    get WIN() {
      return WIN;
    },
    set WIN(v) {
      WIN = v;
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
  let clip: { a: number; b: number; title: string; ref?: string } | null = null;
  const viewState: View = {
    loadingRecords: false,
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
    get stretch() {
      return stretch;
    },
    set stretch(v) {
      stretch = v;
    },
    get cornerAuto() {
      return cornerAuto;
    },
    set cornerAuto(v) {
      cornerAuto = v;
    },
    get suspKey() {
      return suspKey;
    },
    set suspKey(v) {
      suspKey = v;
    },
    get brakeKey() {
      return brakeKey;
    },
    set brakeKey(v) {
      brakeKey = v;
    },
    get wheelsShown() {
      return wheelsShown;
    },
    set wheelsShown(v) {
      wheelsShown = v;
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
  const laps = new SessionLibrary({ sel, spd, PAL });
  const sheets = new RaceSheetLibrary(sel, keep);
  const at = laps.at.bind(laps);
  const cornerName = laps.cornerName.bind(laps);
  const events = laps.events.bind(laps);
  const fastest = laps.fastest.bind(laps);
  const newest = laps.newest.bind(laps);
  const spread = laps.spread.bind(laps);
  const routeSegs = laps.routeSegs.bind(laps);
  const label = laps.label.bind(laps);
  const isHard = laps.isHard.bind(laps);
  const stats = laps.stats.bind(laps);
  const segment = laps.segment.bind(laps);
  const shared = laps.shared.bind(laps);
  const sections = laps.sections.bind(laps);
  const detail = laps.detail.bind(laps);
  const reasons = laps.reasons.bind(laps);
  const theoretical = laps.theoretical.bind(laps);
  const groupSegs = laps.groupSegs.bind(laps);
  const average = laps.average.bind(laps);
  const corners = laps.corners.bind(laps);
  const rebuild = laps.rebuild.bind(laps);
  const curRoute = laps.curRoute.bind(laps);
  const STATS = laps.STATS;
  const aggregate = laps.aggregate.bind(laps);
  const allCorners = laps.allCorners.bind(laps);
  const balanceOf = laps.balanceOf.bind(laps);
  const bestPossible = laps.bestPossible;
  const activeInfo = laps.activeInfo.bind(laps);
  const tuneName = laps.tuneName.bind(laps);
  const tuneKey = laps.tuneKey.bind(laps);
  const tuneChanges = laps.tuneChanges.bind(laps);
  const carFacts = laps.carFacts.bind(laps);
  const evidence = laps.evidence.bind(laps);
  const labelsOf = laps.labelsOf.bind(laps);
  const labelChanges = laps.labelChanges.bind(laps);
  const typedFacts = laps.typedFacts.bind(laps);
  const perfList = laps.perfList.bind(laps);
  const perfBest = laps.perfBest.bind(laps);
  const perfNames = laps.perfNames.bind(laps);
  const perfSpecs = laps.perfSpecs.bind(laps);
  const perfCell = laps.perfCell.bind(laps);
  const gearData = laps.gearData.bind(laps);
  const bestShift = laps.bestShift.bind(laps);
  /* ================= drawing ================= */
  let TH: ThemePalette;
  /* The canvas primitives live in draw.ts; the palette, the reference lap and the
     route length stay here and are read through accessors. */
  const curRouteRuns = () => curRoute()?.runs ?? [];
  const trackCentre = new TrackCentre({ ref: () => REF, runs: curRouteRuns });
  const road = createRoad({
    ref: () => REF, len: () => LEN, at, S: () => S, theme: () => TH,
    centre: trackCentre,
    laps: () => VALID,
  });
  const sectorCuts = () => (laps.usesGameSectors() ? laps.sections().map(([from]) => from).concat(LEN) : null);
  const idealLine = new IdealLine({
    ref: () => REF, len: () => LEN, laps: () => VALID, circuit: () => isCircuit, at, road,
    isWanted: () => S.idealLine, lineScale: () => lineScale(S),
  });
  const cornerGeometry = new CornerGeometry({ ref: () => REF, len: () => LEN, road, at, detail });
  const starts = new StartTable({ runs: curRouteRuns, tuneName, spd, unit });
  const roadEdges = new RoadEdges({ ref: () => REF, at, road, tightest: (corner) => cornerGeometry.tightest(corner) });
  const draw = createDraw({
    document,
    theme: () => TH,
    setTheme: (v) => (TH = v),
    accent: () => S.accent,
    ref: () => REF,
    len: () => LEN,
    circuit: () => isCircuit,
    sectionAt: laps.sectionAt.bind(laps),
    at,
    segment,
    events,
    isHard,
    nosBursts: (segment: Segment) => nosBursts(segment),
    road,
    sectorCuts,
    lineScale: () => lineScale(S),
    pedalOn: () => S.pedalOn / 100,
    fullAt: () => S.fullAt / 100,
    spd,
    unit,
    label: (segment: Segment) => label(segment),
    sectionCount: () => laps.sections().length,
    pal: () => PAL,
    palette: (name: string) => paletteFor(name, S),
  });
  const {
    theme,
    fit,
    canvas,
    text,
    drawLines,
    projector,
    refPoints,
    MODES,
    drawMap,
    hue,
    wrapText,
    tableLayout,
    drawTable,
  } = draw;
  const language = new AnalyzerLanguage({
    document,
    settings: () => S,
    keep: () => keep(),
    redraw: () => { if (SEGS.length) render(); },
    isTorn: () => isTorn(),
    host: HOST ?? (EMBED ? { post: embedPost } : undefined),
    load: scope.loadMessages,
  });
  function applyLook() {
    language.follow();
    applyThemeLook(document, S, DEF);
    theme(S.theme);
  }
  function setThemeFromHost(themeName: unknown, custom?: unknown, languageSetting?: unknown) {
    if (typeof languageSetting === 'string') S.language = languageSetting;
    let name = String(themeName || 'ug');
    if (name === 'map') name = 'menu';
    if (name === 'custom') {
      if (custom) {
        try { S.custom = cleanTheme(custom); } catch (_) { /* malformed theme: keep the current one */ }
      }
      if (!S.custom) name = 'ug';
    }
    S.theme = name;
    keep();
    applyLook();
    if (SEGS.length) render();
  }
  const { cell, htmlTable } = tables;

  /* ================= the tables, one definition for screen, image, PDF and CSV ================= */
  /* The producers live in tables/data.ts; the adapters below keep every call site
     in this file unchanged. TD() is a function because S, sort and the segment
     lists are reassigned during a rebuild, not mutated in place. */
  let sort = { k: 'time', dir: 1 };
  const TD = (): import('../contracts').TableDeps => ({
    SEGS,
    VALID,
    REF,
    LEN,
    WIN,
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
    shared,
    sections,
    gameTime: laps.gameTime.bind(laps),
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
    allCorners,
    startAffected,
    balanceOf,
    balanceText,
    tuneKey,
    tuneName,
    carFacts,
    typedFacts,
    groupSegs,
    aggregate,
    average,
    at,
    pastEdge: (lap) => roadEdges.past(lap),
  });
  const who = (s) => tables.who(TD(), s);
  const startAffected = (s, c) => tables.startAffected(TD(), s, c);
  const boardTable = (list = SEGS, keys, pick) => tables.boardTableOf(TD(), list, keys, pick);
  const sectionTable = (list = VALID, view?) => tables.sectionTableOf(TD(), list, view);
  const matrixData = () => tables.matrixDataOf(TD());
  const lapTimeTable = (view?) => tables.lapTimeTableOf(TD(), view);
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
  const phaseTable = (list) => tables.phaseTableOf(TD(), list);
  const suspensionTable = (list) => tables.suspensionTableOf(TD(), list);
  const brakeTable = (list) => tables.brakeTableOf(TD(), list);
  const setupHistory = (car?) => tables.setupHistoryOf(TD(), car);
  const setupTable = () => tables.setupTableOf(TD());
  const eventTable = (list) => tables.eventTableOf(TD(), list);
  const groupPair = () => tables.groupPairOf(TD());
  const groupStatTable = (pair) => tables.groupStatTableOf(TD(), pair);
  const groupSectionTable = (pair) => tables.groupSectionTableOf(TD(), pair);
  const groupSetupTable = (pair) => tables.groupSetupTableOf(TD(), pair);
  const groupVerdict = (pair) => tables.groupVerdictOf(TD(), pair);
  /* ================= jumping into the replay ================= */
  const replayMoments = new ReplayMoments({
    sel, view: viewState, clock: clockState, $, esc, km, at, who, cornerName, segment, fastest, lossRows, corners, events, isHard,
    isCircuit: () => isCircuit, refState: () => refState(), showTab: (tab) => showTab(tab), render: () => render(),
    stop: () => stop(), playPause: () => playPause(), setCam: (cam) => setCam(cam), jumpTo: (element) => jumpTo(element),
  });
  const watch = replayMoments.watch.bind(replayMoments);
  const watchBtn = replayMoments.watchBtn.bind(replayMoments);
  const momentBtn = replayMoments.momentBtn.bind(replayMoments);
  const openMoment = replayMoments.openMoment.bind(replayMoments);
  const lead = replayMoments.lead.bind(replayMoments);
  const cornerWatch = replayMoments.cornerWatch.bind(replayMoments);
  const momentsOf = replayMoments.momentsOf.bind(replayMoments);

  /* ================= screen ================= */
  const { TABS, PICKS, visibleTabsOf, navHtml } = nav;
  const visibleTabs = () => {
    const chosen = visibleTabsOf(S, TABS);
    // a loaded save is shown on Tuning, also in a view that hides that screen
    return TABS.filter((spec) => (chosen.includes(spec) && (spec[0] !== 'results' || sheets.hasResults())) || (spec[0] === 'tuning' && shelf.saves.length > 0));
  };
  let tab = 'overview',
    picked = null,
    zoom = null,
    cursor = null,
    linked = [],
    va = null,
    vb = null,
    cornerSel = 0,
    stretch = null,
    cornerAuto = false,
    mapMode = 'speed',
    extra = '';
  /* The shell, the chart engine, the map card and one module per tab live in
     screens/. Everything they read from this closure is passed as a getter, because
     S, TH, SEGS, VALID, REF, LEN, tab, zoom, cursor and friends are reassigned
     rather than mutated; late consts (refState, watchBtn, lead, PRESETS, shareCard)
     are passed as thunks so they are not touched before their declaration. */
  let mapLap = '';
  let suspKey = null;
  let brakeKey = null;
  let wheelsShown = [true, true, true, true];
  let onCursor = null;
  const themeEditor = new ThemeEditor({
    sel,
    esc,
    keep,
    render: () => render(),
    msg: (text: string) => msg(text),
    applyLook,
    saved: () => announceTheme(false),
  });
  const closeupDraw = createCornerCloseup({ at, projector, text, theme: () => TH, detail });
  let tornNow = () => false;
  const history = createHistory({
    sel,
    corners,
    segment,
    startAffected,
    perfList,
    perfBest,
    perfSpecs,
    stats,
    balanceOf,
    activeInfo,
    tuneName,
    tuneKey,
    tuneChanges,
    fmtT,
    unit,
    spd,
    num,
    med,
    fastest,
  });
  const shelf = new SaveShelf();
  const planner = new TunePlanner({
    saved: () => shelf.shown, saveFile: (name, blob) => saveFile(name, blob),
    runHistory: history.runHistory, tuneName, dated: history.dated, unit,
    // (speeds are shown from km/h)
    speed: (metresPerSecond) => spd(3.6 * metresPerSecond), copyText: (title, content) => copyText(title, content),
  });
  const dynoCards = new DynoCards({
    sel, gearData, history, tuneName, curRoute, fastest, spd, unit, fmtT,
    picture: new DynoPicture({ canvas, text, theme: () => TH, speed: (metresPerSecond) => spd(metresPerSecond * 3.6) }),
  });
  const tuneEffects = new TuneEffects({
    runHistory: history.runHistory, tuneKey, tuneName, tuneChanges, fastest, sections, corners, startAffected, segment, stats, balanceOf, spd, unit, num,
  });
  const adviceFor = (car: string) =>
    setupAdvice(car, { runHistory: history.runHistory, balanceOf, stats, frontBrakeShare: (run) => dynoCards.frontBrakeShare(run) });
  const screens = createScreens({
    document,
    autoFill: (by: string, quiet?: boolean) => autoFill(by, quiet),
    isInRecorder: Boolean(HOST?.post) || EMBED,
    $,
    esc,
    fmtT,
    km,
    num,
    med,
    label,
    at,
    segment,
    shared,
    detail,
    reasons,
    cornerName,
    fastest,
    newest,
    theoretical,
    startAffected,
    who,
    boardTable,
    matrixData,
    lapTimeTable,
    libraryTable,
    cornerRows,
    versusTable,
    lossRows,
    lossTable,
    consistencyTable,
    techTable,
    handlingTable,
    suspensionTable,
    brakeTable,
    momentMarks: (list: Segment[]) => (S.marks ? momentsOf(list) : null),
    isBesideGame: EMBED || Boolean(HOST),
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
    SETUP,
    unit,
    spd,
    refState: () => refState(),
    watchBtn: (
      key: string,
      other: string | null | undefined,
      a: number,
      b: number,
      title: string,
      text?: string,
    ) => watchBtn(key, other, a, b, title, text),
    lead: (text: unknown, watch: string) => lead(text, watch),
    emptyGroups: () => emptyGroups(),
    shareCard: (s) => shareCard(s),
    split: (main: () => void, side: () => void) => splitImpl(main, side),
    keep,
    curRoute,
    nosBursts: (segment: Segment) => nosBursts(segment),
    nosTable: (list: Segment[], jumps?: boolean, slim?: boolean) => nosTable(list, jumps, slim),
    sections,
    evidence,
    labelsOf,
    labelChanges,
    render: () => render(),
    cornerWatch: (row: LossRow, other: string | null | undefined, text?: string) => cornerWatch(row, other, text),
    bestLine: (list, mode, join) => bestPossible.bestLine(list, mode, join),
    allCorners,
    phaseTable,
    tuneKey,
    tuneName,
    tuneChanges,
    typedFacts,
    perfList,
    perfBest,
    perfNames,
    perfCell,
    gearData,
    bestShift,
    circuit: () => isCircuit,
    sel,
    viewState,
    getTheme: () => TH,
    fold: (id: string, title: string, items: string[], opt?: FoldOptions) => tableUI.fold(id, title, items, opt),
    onZoom: () => zoomUI(),
    themeEditor,
    road: () => road,
    idealLine,
    cornerGeometry,
    roadEdges,
    starts,
    MODE_NEEDS: draw.MODE_NEEDS,
    sectorCuts,
    replay: () => replay,
    pedalCol: () => pedalCol,
    drawCar: () => drawCar,
    drawNos: () => drawNos,
    brakeGlow: () => brakeGlow,
    pedalBars: () => pedalBars,
    PEDAL: () => PEDAL,
    getTorn: () => tornNow(),
    history,
    laps,
    sheets,
    dynoCards,
    planner,
    shelf,
    tuneEffects,
    setupAdvice: adviceFor,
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
    summaryTiles,
    paint,
    repaint,
    barsChart,
    series,
    diffChannel,
    gripDraw,
    screenCache,
    WHEELS,
    V,
  } = screens;
  const help = createHelp({
    document,
    esc,
    view: () => view(),
    getTab: () => viewState.tab,
    tabs: TABS,
    isDecluttered: () => S.declutter,
  });
  const tour = new GuidedTour({
    document, $, sel, keep, visibleTabs,
    showTab: (tab) => showTab(tab),
    currentTab: () => viewState.tab,
    jumpTo: (element) => jumpTo(element),
    routeRuns: () => curRoute()?.runs ?? [],
    hasSave: () => shelf.saves.length > 0,
  });
  const screenOptions = new DisplayOptions({
    view,
    sel,
    viewState,
    add,
    esc,
    keep,
    render: () => render(),
  });
  const tableUI = new TablesDisplay({ view, sel, viewState, esc, keep, label });
  const lapsPanel = new LapsPanel({
    sel,
    viewState,
    fastest,
    selected,
    events,
    isHard,
    label,
    saveRun,
    keep,
    refresh: (reset?: boolean) => refresh(reset),
    render: () => render(),
    msg,
    PICKS,
    routeId: () => routeId,
  });
  /* the host surface the modules reach through */
  const host: Scope = { document, $, h, add, h3, opts, scroll, addEventListener };
  /* the current theme, and the swap the PDF exporter needs */
  const themeish: Themeish = { look: () => TH, accent: () => S.accent };

  /* ================= wiring: what the modules own ================= */
  /* The work moved out of this file: claude.ts for the Ask Claude flow, ui/ for the
     busy line, the two columns, the pinned toolbar, the reference lap, nitrous, the
     presets, the screen frame and loading. The state they share stays here and goes
     in as an accessor, and every helper or late `const` they call goes in as a thunk
     so nothing is read before it exists. */
  let jobStop = null,
    target = null,
    lapsOpen = false;
  const { job, painted, breathe, busy } = createBusy({ $, view: viewState, msg, besideGame: EMBED || Boolean(HOST) });
  const { split: splitImpl } = createColumns({ add, view: viewState });
  const referenceLap = new ReferenceLap({
    sel,
    viewState,
    keep,
    rebuild,
    render: () => render(),
    toast,
    label,
    fastest,
    esc,
    fmtT,
  });
  const { refState, setRef, refSelect } = referenceLap;
  const { renderDock, zoomUI, measure, jumpTo, jumpHeads } = createToolbar({
    document,
    $,
    scroll,
    view,
    selected,
    opts,
    esc,
    km,
    groupPair,
    refSelect,
    countMenu: () => lapsPanel.countMenu(),
    dispMenu: () => screenOptions.menuHtml(),
    sel,
    viewState,
  });
  const { nosBursts, nosTable } = createNitrous({
    circuit: () => isCircuit,
    who,
    lead: (text: string, watch: string) => lead(text, watch),
    watchBtn: (
      key: string,
      other: string | null | undefined,
      a: number,
      b: number,
      title: string,
      text?: string,
    ) => watchBtn(key, other, a, b, title, text),
    km,
    num,
    spd,
  });
  const { PRESETS, emptyGroups, applyPreset, autoFill, handGroups } = createPresets({
    tabs: TABS,
    tuneKey,
    tuneName,
    keep,
    render: () => render(),
    refresh: (reset?: boolean) => refresh(reset),
    showTab: (tabName: string) => showTab(tabName),
    toast,
    msg,
    sel,
    viewState,
  });
  const frame = new ScreenFrame({
    document,
    scroll,
    $,
    REPORT,
    V,
    sel,
    viewState,
    clock: clockState,
    circuit: () => isCircuit,
    torn: () => isTorn(),
    presets: () => PRESETS,
    stop: () => stop(),
    rebuild,
    keep,
    msg,
    applyLook,
    view,
    screens: screenCache,
    measure,
    renderDock,
    renderVideo: () => renderVideo(),
    visibleTabs,
    navHtml,
    curRoute,
    hasSave: () => shelf.saves.length > 0,
    looseSheets: () => (sheets.sheets.length ? '<h2 class="sheetshead">Race results</h2>' + screens.results.sheetsHtml() : ''),
    afterRender: () => {
      screenOptions.apply();
      tableUI.apply();
      tableUI.cap();
      tableUI.keepDetails();
      help.addHelp();
      tour.syncPageButton();
    },
    afterDock: () => {
      tour.consider();
      tour.placeSoon();
    },
  });
  const refresh = frame.refresh.bind(frame);
  const showTab = frame.showTab.bind(frame);
  const renderFrame = frame.render.bind(frame);
  const render = (): void => {
    if (__PROFILE__) profiler.time('view.render', renderFrame);
    else renderFrame();
  };
  const prepareScreen = (): Promise<void> => prepareFirstScreen({
    breathe,
    isTorn: () => isTorn(),
    tracks: () => trackCentre.tracks(),
    parts: () => (!REF ? [] : [
      ...SEGS.map((segment) => () => stats(segment)),
      () => corners(),
      () => trackCentre.points(),
      () => road.barriersTick(),
    ]),
    road: () => road.wholeTrackInSteps(),
  });
  const loader = new RecordingLoader({
    prepareScreen,
    torn: () => isTorn(),
    sel,
    makeRun: (rec: StoredRun, pause: () => Promise<void>, take?: TelemetryTake) =>
      take ? makeRunFromTakeInSlices(rec, take, S, pause) : makeRunInSlices(rec, pause, S),
    breathe,
    saveRun,
    job,
    painted,
    unzipText: (file: File) => unzipText(file),
    fromBackup: (txt: string) => fromBackup(txt),
    refresh: (reset?: boolean) => refresh(reset),
    render: () => render(),
    msg,
    keep,
    sheets,
    shelf,
    openTuning: () => (viewState.tab = 'tuning'),
    openResults: () => (viewState.tab = 'results'),
    preferRouteOfRuns: (ids) => laps.preferRouteOfRuns(ids),
  });
  const load = loader.load.bind(loader);
  const setPendingGroup = loader.setPendingGroup.bind(loader);
  const claude = new ClaudeAsk({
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
      history,
      bestLine: (list, mode, join) => bestPossible.bestLine(list, mode, join),
      allCorners,
      detail,
      cornerName,
      phaseTable,
      fmtT,
      getALL: () => ALL,
      getCarRuns: () => ALL.filter((r) => carSel === 'all' || r.car === carSel),
      lossRows,
      perfNames,
      med,
      carFacts,
      tuneName,
      perfList,
      perfBest,
      gearData,
      bestShift,
      notebookTable: history.notebookTable,
      brakeTable,
      startTable: () => starts.compared(),
      sectorReport: () => laps.sectorConsistency(),
      adviceFor,
      sheets,
      toast,
      render: () => render(),
    });
  const QUESTIONS = claude.QUESTIONS;
  const buildPrompt = claude.buildPrompt.bind(claude);
  const canAsk = claude.canAsk.bind(claude);
  const ask = claude.ask.bind(claude);
  const copyBrief = claude.copyBrief.bind(claude);
  const stopAsk = claude.stopAsk.bind(claude);
  const getAnswers = claude.getAnswers.bind(claude);
  const setAnswers = claude.setAnswers.bind(claude);
  const setDraft = claude.setDraft.bind(claude);

  /* ================= replay ================= */
  /* The clock, the camera and the rate stay here because the video exporter, the
     scrubber and the keyboard all read them; replay.ts owns the playback loop,
     the HUD frame and the replay tab. */
  let clock = 0,
    follow = false,
    leader = null,
    rate = 1;
  const replay = new ReplayController({
    scope: host,
    themeish,
    V,
    selected,
    fit,
    text,
    label,
    spd,
    unit,
    fastest,
    refState,
    moments: (list: Segment[]) => momentsOf(list),
    isTorn: () => isTorn(),
    msg,
    view: viewState,
    sel,
    clock: clockState,
    at,
    drawLines,
    diffChannel,
    palette: () => PAL,
    isCircuit: () => isCircuit,
    road,
    idealLine,
    sectorCuts,
  });
  const { duration, indexAt, drawRace, clipOff, span, pedalCol, drawCar, drawNos, brakeGlow, pedalBars, PEDAL } = replay;
  const replayFrame = replay.replayFrame.bind(replay);
  const stop = replay.stop.bind(replay);
  const playPause = replay.playPause.bind(replay);
  const setCam = replay.setCam.bind(replay);
  const replaySeek = replay.seek.bind(replay);
  const replayCycleCam = replay.cycleCam.bind(replay);
  const replayZoom = replay.camZoom.bind(replay);
  const resetMaps = (): void => {
    resetMapViews(curRoute()?.id);
    replay.resetView();
  };
  /* ================= saving files ================= */
  const { askFileName, saveFile, stampName } = createSaveHost({ document, msg });
  /* the runs on screen written in another logger's columns (compat-out.js) */
  const { saveCsv, saveCompatCsv } = createCsv({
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
    picked: () => S.theme,
  });

  /* ---------- images of tables and charts ---------- */
  const { imageTables, shareCard, savePng } = createImages({
    withTheme,
    canvas,
    text,
    tableLayout,
    drawTable,
    stats,
    fastest,
    cardLap: () => sel.SEGS.find((s) => s.key === sel.S.cardKey) || fastest(sel.VALID) || sel.SEGS[0],
    theme: () => TH,
    theoretical,
    hue,
    projector,
    km,
    sectionWords: laps.sectionWords.bind(laps),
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
    routeLine: () => routeLine(),
    tables: { boardTable, sectionTable, lapTimeTable, groupPair, groupStatTable },
    matrixTable: () => tables.matrixTableOf(TD()),
    saveFile,
    stampName,
    toBlob,
    notebookTable: history.notebookTable,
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
    accent: () => TH.accent,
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
    lapOrder: () => S.lapOrder,
    lapView: () => S.lapView,
  });
  const { cornerDoc, DOCS, DOCNAME } = createDocs({
    document_,
    withTheme,
    PW,
    PH,
    M,
    theme: () => TH,
    sectionWords: laps.sectionWords.bind(laps),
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
    picked: () => S.theme,
    route: curRoute,
    corners,
    allCorners,
    cornerSel: () => cornerSel,
    cornerDoc,
  });
  /* ---------- the whole app with your data inside, as one web page ---------- */
  const { saveReport, readEmbedded } = createReportPage({
    $,
    SHELL,
    record,
    all: () => ALL,
    routeId: () => routeId,
    settings: () => S,
    saveFile,
    stampName,
  });

  /* ---------- ghost replay as video and as a web page ---------- */
  const vid = new ReplayVideo({
    $,
    document,
    esc,
    settings: () => S,
    canvas,
    text,
    drawRace,
    momentOpts: replay.momentOpts,
    momentNow: replay.momentNow,
    momentsOf,
    camera: (list) => replay.cameraOpts(list),
    selected,
    span,
    refPoints,
    route: curRoute,
    clip: () => clip,
    stop,
    job,
    msg,
    toast,
    theme: () => TH,
    setTheme: (v) => (TH = v),
    fmtT,
  });
  const { render: renderVideo, drop: dropVideo, make: makeVideo } = vid;
  const { saveReplayPage } = createReplayPage({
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
  /** which reading of all recordings is the latest: an older one still under way is dropped */
  let reading = 0;
  /** Reads every recording anew, as the pedal settings are applied while reading, and then goes on. */
  const reparseAll = (then: Action): void => {
    const mine = ++reading;
    void (async () => {
      const fresh = new Map<string, Run>();
      if (ALL.length) job('Reading the recordings again…');
      for (const run of [...ALL]) {
        const again = run.sourceTake
          ? await makeRunFromTakeInSlices(record(run), run.sourceTake, S, breathe)
          : await makeRunInSlices(record(run), breathe, S);
        if (mine !== reading || isTorn()) return;
        fresh.set(run.id, again);
      }
      // names, notes and crops may have changed while it was reading
      ALL = ALL.map((run) => {
        const again = fresh.get(run.id);
        return again ? Object.assign(again, record(run)) : run;
      });
      job('');
      then();
    })();
  };
  const { saveBackup, unzipText, fromBackup } = createBackup({
    groups: () => S.groups,
    all: () => ALL,
    keep,
    saveFile,
    stampName,
    makeZip,
    record,
    settings: () => S,
    DEF,
    onSettings: () => {
      reparseAll(() => {
        refresh(true);
        render();
        toast('Settings loaded from the file.');
      });
    },
  });

  /* ================= events ================= */
  /* Run/record bookkeeping. The two delete/undo handlers and the arm helper live
     in ui/runs.ts; the state they rewrite stays here behind accessors. */
  const runs = new RecordingRuns({
    sel,
    curRoute,
    records,
    keep,
    refresh: (reset?: boolean) => refresh(reset),
    render: () => render(),
    toast,
    getAnswers: () => getAnswers(),
    setAnswers: (v) => setAnswers(v),
    saveRun,
  });
  const armed = runs.armed.bind(runs);
  const run = runs.run.bind(runs);
  const removeRecording = runs.removeRecording.bind(runs);
  const restoreRecordings = runs.restoreRecordings.bind(runs);
  /* The handlers live in ui/actions.ts, grouped by what they touch, and are
     spread back into one table so every data-act name stays the same. */
  const actFile = createFileActions({
    $,
    busy,
    shareCard,
    cardLap: () => sel.SEGS.find((s) => s.key === sel.S.cardKey) || fastest(sel.VALID) || sel.SEGS[0],
    toBlob,
    msg,
    saveFile,
    stampName,
    vid,
    makeVideo,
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
    clockState,
  });
  const actView = createViewActions({
    $,
    render: () => render(),
    keep,
    refresh: (reset?: boolean) => refresh(reset),
    playPause,
    forgetScreen: () => screenCache.forget(),
    paint,
    repaint,
    zoomUI,
    corners,
    allCorners,
    handGroups,
    DEF,
    options: screenOptions,
    lapsPanel,
    clockState,
    sel,
    viewState,
  });
  const settingsUI = createSettingsActions({
    $,
    document,
    sel,
    DEF,
    keep,
    render: () => render(),
    refresh: (reset?: boolean) => refresh(reset),
    applyLook,
    announceTheme,
    requestReload,
    toast,
    msg,
    saveFile,
    stampName,
    reparseAll,
    themeEditor,
  });
  const actAsk = createAskActions({
    $,
    QUESTIONS,
    ask,
    copyBrief,
    stopAsk,
    clearAnswers: () => claude.clearAnswers(),
    buildPrompt,
    saveFile,
    stampName,
  });
  const shareText = new ShareText({ sel, sheets, curRoute, fastest, newest, theoretical, lossRows, cornerName, label, spd, unit });
  const copyText = (what: string, content: string) => copyOrSave(content, what, { toast, saveFile, stampName });
  const copyDynoText = (run: Run) => copyText('Dyno card', dynoCards.text(run));
  const saveDynoPicture = (run: Run) => busy('Drawing the Dyno card…', async () => {
    const picture = withTheme(() => dynoCards.canvas(run));
    if (!picture) return toast('This recording has no car data for a Dyno card.');
    await saveFile(dynoCards.fileName(run), await toBlob(picture));
  });
  const offeredDyno = () => dynoCards.offered(sel.SEGS.find((s) => s.key === sel.S.cardKey)?.run ?? fastest(sel.VALID)?.run);
  const withOfferedDyno = (action: (run: Run) => unknown) => () => {
    const run = offeredDyno();
    if (run) action(run);
  };
  const actTour = {
    tour: () => {
      ($('help') as unknown as HTMLDialogElement).close();
      tour.start();
    },
    'guide-local': () => {
      const help = $('help') as unknown as HTMLDialogElement;
      if (help.open) help.close();
      tour.startCurrent();
    },
    'guide-start-finish': () => tour.startGuide('start-finish'),
    'reset-guides': () => {
      sel.S.guides = {};
      sel.S.tour = 'new';
      keep();
      refresh();
      render();
    },
    'tour-next': () => tour.next(),
    'tour-back': () => tour.back(),
    'tour-end': () => tour.end(),
  };
  const actText = {
    'png-dyno': withOfferedDyno(saveDynoPicture),
    'copy-dyno': withOfferedDyno(copyDynoText),
    'copy-summary': () => copyText('session summary', shareText.session()),
    'copy-board': () => copyText('leaderboard', shareText.leaderboard()),
  };
  const features = new FeatureActions({
    sel,
    viewState,
    sheets,
    showTab,
    refresh: (reset?: boolean) => refresh(reset),
    render: () => render(),
    run: (id: string) => (id.startsWith(SAVED_ID) ? shelf.shown?.run : run(id)),
    saveDynoPicture,
    copyDynoText,
    copyAnswer: (index: number) => copyText('answer', getAnswers()[index]?.a ?? ''),
  });
  const clearPanel = new ClearPanel({
    $,
    sel,
    shelf,
    viewState,
    DEF,
    getAnswers,
    setAnswers,
    emptyStore: () => records.clear(),
    saveRun,
    applyLook,
    keep,
    refresh: (reset?: boolean) => refresh(reset),
    render: () => render(),
    toast,
  });
  const ACT = { ...actTour, ...actText, ...actFile, ...actView, ...actAsk, ...settingsUI.actions };
  const cropper = new Cropper({
    sel,
    $,
    esc,
    routeSegs,
    curRoute,
    saveRun,
    refresh: () => refresh(),
    render: () => render(),
    resetMaps,
    toast,
    label,
    circuit: () => isCircuit,
    km,
    spd,
    unit,
    num,
    fit,
    text,
    projector,
    theme: () => TH,
    viewHeight: () => window.innerHeight,
  });
  /* Every listener, timer and the teardown hook live in ui/listeners.ts. app.ts
     keeps the state they drive and hands it over as accessors. */
  const listeners = new AppListeners({
    shelf,
    $,
    ACT,
    QUESTIONS,
    SETUP,
    addEventListener,
    applyLook,
    pickLanguage: (code: string) => language.pick(code),
    announceTheme: () => announceTheme(false),
    applyPreset,
    armed,
    ask,
    redrawDynoCards: (id) => dynoCards.redraw(document, id),
    autoFill,
    canAsk,
    copyBrief,
    corners,
    curRoute,
    document,
    getAnswers,
    handGroups,
    jumpTo,
    jumpHeads,
    keep,
    load,
    msg,
    playPause,
    refresh,
    resetMaps,
    removeRecording,
    render,
    replayFrame,
    replaySeek,
    replayCycleCam,
    replayZoom,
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
    toast,
    view: viewState,
    sel,
    clock: clockState,
    visibleTabs,
    watch,
    openMoment,
    settingsUI,
    features,
    clearPanel,
    reparseAll,
    options: screenOptions,
    tables: tableUI,
    lapsPanel,
    cropper,
    getREPORT: () => REPORT,
  });
  const teardown = listeners.teardown.bind(listeners);
  const isTorn = listeners.isTorn.bind(listeners);
  tornNow = () => isTorn();
  (window as HostWindow).__nfsu2AnalyzerTeardown = teardown;
  // A host that hides the analyzer without destroying it (the widget dock) uses this
  // to stop replay and corner playback while the recorder is shown again.
  (load as any).pause = () => { stop(); screens.pause(); };

  /* ================= start ================= */
  /* The boot and the Blackbox iframe bridge live in ui/start.ts. It runs as soon
     as it is built, exactly where the old IIFE sat. */
  createStart({
    prepareScreen,
    applyLook,
    readEmbedded,
    msg,
    $,
    document,
    EMBED,
    EMBED_MESSAGE,
    embedPost,
    setThemeFromHost,
    setEmbedParentOrigin,
    records,
    makeRun: (rec: StoredRun, pause: () => Promise<void>, take?: TelemetryTake) =>
      take ? makeRunFromTakeInSlices(rec, take, S, pause) : makeRunInSlices(rec, pause, S),
    breathe,
    refresh: (reset?: boolean) => refresh(reset),
    render: () => render(),
    REPORT,
    load,
    toast,
    job,
    tellWhatsNew: () => tellWhatsNew(sel, keep, toast),
    getTorn: () => isTorn(),
    sel,
    viewState,
  });
  return load;
}
