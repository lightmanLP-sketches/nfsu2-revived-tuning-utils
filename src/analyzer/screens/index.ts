// The screen half of the analyzer, assembled from its parts: the shell that owns
// the view and the toast, the chart engine and the map card, then one module per
// tab. Nothing here touches app state directly — the selection and the view state
// travel as the `sel` and `viewState` structs, and late `const`s come in as thunks.
import type { Sel, View } from '../contracts';
import { createShell } from './shell';
import { createCharts } from './charts';
import { createMaps } from './map';
import { createOverview } from './overview';
import { createLaps } from './laps';
import { createVersus } from './versus';
import { createTune } from './tune';
import { createCorners } from './corners';
import { createChartMap } from './chartmap';
import { createDriving } from './driving';
import { createCar } from './car';
import { createSetups } from './setups';
import { createShare } from './share';
import { createSettings } from './settings';
import { createScreenCache } from '../ui/screen-cache';

type CreateScreensDeps = {
  document: any;
  $: (id: string) => any;
  /** the settings, the loaded laps, the reference lap, the route length and the library */
  sel: Sel;
  /** the tab, the picks, the cursor, the map mode, the zoom and the suspension pick */
  viewState: View;
  esc: any;
  fmtT: any;
  km: any;
  num: any;
  med: any;
  label: any;
  at: any;
  segment: any;
  detail: any;
  reasons: any;
  cornerName: any;
  corners: any;
  fastest: any;
  newest: any;
  theoretical: any;
  startAffected: any;
  who: any;
  boardTable: any;
  sectionTable: any;
  lapTimeTable: any;
  libraryTable: any;
  cornerRows: any;
  shared: any;
  versusTable: any;
  lossRows: any;
  lossTable: any;
  consistencyTable: any;
  techTable: any;
  shiftTable: any;
  tips: any;
  handlingTable: any;
  suspensionTable: any;
  setupHistory: any;
  eventTable: any;
  groupPair: any;
  groupStatTable: any;
  groupSectionTable: any;
  groupSetupTable: any;
  groupVerdict: any;
  htmlTable: any;
  fit: any;
  text: any;
  drawLines: any;
  drawMap: any;
  projector: any;
  refPoints: any;
  MODES: any;
  MAPKEY: any;
  SETUP: string[];
  unit: any;
  spd: any;
  refState: () => string;
  watchBtn: any;
  lead: any;
  presets: () => Record<string, any>;
  /** the two default tune groups, so tune.ts does not repeat them */
  emptyGroups: () => any[];
  shareCard: (s: any) => any;
  split: any;
  keep: () => void;
  curRoute: () => any;
  nosBursts: any;
  nosTable: any;
  circuit: () => boolean;
  /** the current theme object */
  getTheme: () => any;
  onZoom: () => void;
};

export function createScreens(deps: CreateScreensDeps) {
  const { sel, viewState } = deps;
  const shell = createShell({
    document: deps.document,
    $: deps.$,
    sel,
    viewState,
    circuit: deps.circuit,
    refState: deps.refState,
    esc: deps.esc,
    label: deps.label,
    fmtT: deps.fmtT,
    med: deps.med,
    newest: deps.newest,
    fastest: deps.fastest,
    theoretical: deps.theoretical,
  });
  const { view, toast, msg, selected, h, h3, opts, add, tiles, summaryTiles, card } = shell;
  /** the built screen per tab, so a tab switch does not rebuild what it shows */
  const screenCache = createScreenCache();

  const charts = createCharts({
    document: deps.document,
    sel,
    viewState,
    esc: deps.esc,
    fmtT: deps.fmtT,
    at: deps.at,
    label: deps.label,
    card,
    fit: deps.fit,
    drawLines: deps.drawLines,
    text: deps.text,
    circuit: deps.circuit,
    getTheme: deps.getTheme,
    onZoom: deps.onZoom,
  });
  const { chart, paint, repaint, barsChart, series, legend, diffChannel } = charts;

  const { mapCard } = createMaps({
    document: deps.document,
    add,
    sel,
    viewState,
    esc: deps.esc,
    label: deps.label,
    htmlTable: deps.htmlTable,
    refPoints: deps.refPoints,
    drawMap: deps.drawMap,
    fit: deps.fit,
    MODES: deps.MODES,
    MAPKEY: deps.MAPKEY,
    nosBursts: deps.nosBursts,
    nosTable: deps.nosTable,
    selected,
    circuit: deps.circuit,
    repaint,
  });

  const overview = createOverview({
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    htmlTable: deps.htmlTable,
    boardTable: deps.boardTable,
    lossRows: deps.lossRows,
    lossTable: deps.lossTable,
    libraryTable: deps.libraryTable,
    tiles,
    summaryTiles,
    selected,
    card,
    barsChart,
    mapCard,
    fit: deps.fit,
    refState: deps.refState,
    curRoute: deps.curRoute,
    km: deps.km,
    circuit: deps.circuit,
  });

  const laps = createLaps({
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    htmlTable: deps.htmlTable,
    lapTimeTable: deps.lapTimeTable,
    sectionTable: deps.sectionTable,
    mapCard,
    label: deps.label,
    fmtT: deps.fmtT,
    circuit: deps.circuit,
  });

  const versus = createVersus({
    sel,
    viewState,
    add,
    h,
    h3,
    esc: deps.esc,
    circuit: deps.circuit,
    refState: deps.refState,
    newest: deps.newest,
    cornerRows: deps.cornerRows,
    shared: deps.shared,
    diffChannel,
    segment: deps.segment,
    cornerName: deps.cornerName,
    reasons: deps.reasons,
    watchBtn: deps.watchBtn,
    label: deps.label,
    split: deps.split,
    legend,
    chart,
    unit: deps.unit,
    series,
    spd: deps.spd,
    getTheme: deps.getTheme,
    versusTable: deps.versusTable,
    lead: deps.lead,
    htmlTable: deps.htmlTable,
    mapCard,
    km: deps.km,
  });

  const tune = createTune({
    sel,
    viewState,
    add,
    h,
    h3,
    esc: deps.esc,
    keep: deps.keep,
    emptyGroups: deps.emptyGroups,
    label: deps.label,
    fmtT: deps.fmtT,
    circuit: deps.circuit,
    groupPair: deps.groupPair,
    groupVerdict: deps.groupVerdict,
    groupStatTable: deps.groupStatTable,
    unit: deps.unit,
    chart,
    series,
    spd: deps.spd,
    getTheme: deps.getTheme,
    diffChannel,
    mapCard,
    versusTable: deps.versusTable,
    groupSectionTable: deps.groupSectionTable,
    groupSetupTable: deps.groupSetupTable,
    htmlTable: deps.htmlTable,
  });

  const cornersModule = createCorners({
    sel,
    viewState,
    corners: deps.corners,
    selected,
    add,
    h,
    h3,
    lossRows: deps.lossRows,
    lossTable: deps.lossTable,
    consistencyTable: deps.consistencyTable,
    htmlTable: deps.htmlTable,
    legend,
    card,
    fit: deps.fit,
    text: deps.text,
    split: deps.split,
    cornerName: deps.cornerName,
    detail: deps.detail,
    segment: deps.segment,
    startAffected: deps.startAffected,
    who: deps.who,
    num: deps.num,
    spd: deps.spd,
    km: deps.km,
    unit: deps.unit,
    at: deps.at,
    projector: deps.projector,
    watchBtn: deps.watchBtn,
    getTheme: deps.getTheme,
    circuit: deps.circuit,
  });

  const chartmap = createChartMap({
    sel,
    viewState,
    selected,
    refState: deps.refState,
    add,
    h,
    legend,
    chart,
    unit: deps.unit,
    series,
    spd: deps.spd,
    diffChannel,
    label: deps.label,
    mapCard,
    esc: deps.esc,
    km: deps.km,
    num: deps.num,
    fmtT: deps.fmtT,
    at: deps.at,
    split: deps.split,
  });

  const driving = createDriving({
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    htmlTable: deps.htmlTable,
    techTable: deps.techTable,
    shiftTable: deps.shiftTable,
    nosTable: deps.nosTable,
    selected,
    tips: deps.tips,
    circuit: deps.circuit,
  });

  const carModule = createCar({
    sel,
    viewState,
    selected,
    add,
    h,
    h3,
    esc: deps.esc,
    label: deps.label,
    fit: deps.fit,
    chart,
    at: deps.at,
    opts,
    htmlTable: deps.htmlTable,
    handlingTable: deps.handlingTable,
    suspensionTable: deps.suspensionTable,
    eventTable: deps.eventTable,
    text: deps.text,
    getTheme: deps.getTheme,
    circuit: deps.circuit,
  });

  const setups = createSetups({
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    fastest: deps.fastest,
    fmtT: deps.fmtT,
    SETUP: deps.SETUP,
    htmlTable: deps.htmlTable,
    setupHistory: deps.setupHistory,
  });

  const share = createShare({
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    fastest: deps.fastest,
    groupPair: deps.groupPair,
    label: deps.label,
    shareCard: deps.shareCard,
  });

  const settings = createSettings({
    sel,
    add,
    h,
    h3,
    presets: deps.presets,
  });

  /* the tab registry, in the order the tab bar lists them */
  const V: any = {
    overview: overview.view,
    laps: laps.view,
    versus: versus.view,
    groups: tune.view,
    corners: cornersModule.view,
    charts: chartmap.view,
    driving: driving.view,
    car: carModule.view,
    setups: setups.view,
    export: share.view,
    settings: settings.view,
  };

  return {
    view,
    screenCache,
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
    closeupDraw: cornersModule.closeupDraw,
    gripDraw: carModule.gripDraw,
    WHEELS: carModule.WHEELS,
    V,
  };
}
