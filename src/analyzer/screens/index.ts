// The screen half of the analyzer, assembled from its parts: the shell that owns
// the view and the toast, the chart engine and the map card, then one module per
// tab. Nothing here touches app state directly — the selection and the view state
// travel as the `sel` and `viewState` structs, and late `const`s come in as thunks.
import type { Action, AtQuery, CanvasFit, CanvasText, Corner, CornerRow, DetailQuery, ElementLookup, EscapeHtml, FoldList, KmText, LabelText, LossRow, MatrixData, NumberText, PerfCell, Seg, SegmentNumber, SegmentPick, SegmentQuery, Sel, SplitLayout, StateFlag, TableBuilder, TableModel, TextBuilder, TimeText, TunePair, View, WatchButton, SegmentDetail } from '../contracts';
import type { PerfResult, PerfSpecs, RouteGroup, Run, Segment, ThemePalette, TuneGroup } from '../model';
import type { createDraw } from '../draw';
import type { createReplayGraphics } from '../replay';
import type { createRoad } from '../replay/road';
import type { ThemeEditor } from '../theme/editor';
import type { createHistory } from '../features/history';
import type { GearData, ShiftSuggestion } from '../features/gears';

type DrawApi = ReturnType<typeof createDraw>;
type ReplayApi = ReturnType<typeof createReplayGraphics>;
type RoadApi = ReturnType<typeof createRoad>;
type HistoryApi = ReturnType<typeof createHistory>;

type TuneChanges = typeof import('../analysis/tuning').tuneChanges;
type Evidence = typeof import('../analysis/tuning').evidence;
type LabelsOf = typeof import('../analysis/tuning').labelsOf;
type LabelChanges = typeof import('../analysis/tuning').labelChanges;
type TypedFacts = typeof import('../analysis/tuning').typedFacts;
import { createShell } from './shell';
import { createCharts } from './charts';
import { createMaps } from './map';
import { createOverview } from './overview';
import { createLaps } from './laps';
import { ResultsScreen } from './results';
import type { SessionLibrary } from '../app/library';
import type { IdealLine } from '../replay/ideal-line';
import type { CornerGeometry } from '../analysis/corner-geometry';
import type { DynoCards } from '../features/dyno-cards';
import type { TuneEffects } from '../features/tune-effects';
import type { SetupAdvice } from '../features/setup-advice';
import type { RaceSheetLibrary } from '../features/race-sheet-library';
import { createVersus } from './versus';
import { createTune } from './tune';
import { createCorners } from './corners';
import { createChartMap } from './chartmap';
import { createDriving } from './driving';
import { RaceStarts } from './race-starts';
import { createCar } from './car';
import { WheelCharts } from './wheels';
import { createTuning } from './tuning';
import { createShare } from './share';
import { createSettings } from './settings';
import { ScreenCache } from '../ui/screen-cache';
import { createGuide } from '../help/guide';
import { TABS } from './nav';

type CreateScreensDeps = {
  document: Document;
  $: ElementLookup;
  /** the settings, the loaded laps, the reference lap, the route length and the library */
  sel: Sel;
  /** the tab, the picks, the cursor, the map mode, the zoom and the suspension pick */
  viewState: View;
  esc: EscapeHtml;
  fmtT: TimeText;
  km: KmText;
  num: NumberText;
  med: (values: number[]) => number | null;
  label: LabelText;
  at: AtQuery;
  segment: SegmentQuery;
  detail: DetailQuery;
  reasons: (me: SegmentDetail, best: SegmentDetail) => string;
  cornerName: (corner: Corner) => string;
  fastest: SegmentPick;
  newest: SegmentPick;
  theoretical: SegmentNumber;
  startAffected: (segment: Seg, corner: Corner) => boolean;
  who: (segment: Seg) => { t: string; sw: string };
  boardTable: TableBuilder;
  matrixData: () => MatrixData;
  lapTimeTable: TableBuilder;
  libraryTable: TableBuilder;
  cornerRows: (A: Seg, B: Seg) => CornerRow[];
  shared: (segments: Seg[]) => { a: number; b: number };
  versusTable: TableBuilder;
  lossRows: (list: Seg[]) => LossRow[];
  lossTable: TableBuilder;
  consistencyTable: TableBuilder;
  techTable: TableBuilder;
  handlingTable: TableBuilder;
  suspensionTable: TableBuilder;
  brakeTable: TableBuilder;
  setupHistory: TableBuilder;
  eventTable: TableBuilder;
  groupPair: () => TunePair | null;
  groupStatTable: TableBuilder;
  groupSectionTable: TableBuilder;
  groupSetupTable: TableBuilder;
  groupVerdict: (pair: TunePair) => string[];
  htmlTable: (table: TableModel) => string;
  fit: CanvasFit;
  text: CanvasText;
  drawLines: DrawApi['drawLines'];
  drawMap: DrawApi['drawMap'];
  projector: DrawApi['projector'];
  refPoints: DrawApi['refPoints'];
  MODES: DrawApi['MODES'];
  MODE_NEEDS: DrawApi['MODE_NEEDS'];
  /** the key moments among these laps, or none when their marks are switched off */
  momentMarks: (list: Segment[]) => import('../model').ReplayMoment[] | null;
  isBesideGame: boolean;
  SETUP: string[];
  sections: () => [number, number][];
  evidence: Evidence;
  labelsOf: LabelsOf;
  labelChanges: LabelChanges;
  phaseTable: TableBuilder;
  allCorners: () => Corner[];
  bestLine: ReturnType<typeof import('../analysis/best-possible').createBestPossible>['bestLine'];
  cornerWatch: (row: LossRow, other: string | null | undefined, text?: string) => string;
  tuneKey: (segment: Seg) => string;
  tuneName: (segment: Seg) => string;
  tuneChanges: TuneChanges;
  typedFacts: TypedFacts;
  perfList: (runs: Run[]) => PerfResult[];
  perfBest: (list: PerfResult[], name: string) => PerfResult | null;
  perfNames: () => [string, string][];
  perfCell: (result: PerfResult | null, best: number | null | undefined) => { t: string; dim?: boolean; best?: boolean };
  gearData: (runs: Run[]) => GearData;
  bestShift: (data: GearData, gear: number) => ShiftSuggestion | null;
  unit: import('../contracts').UnitText;
  spd: import('../contracts').SpeedText;
  refState: () => string;
  watchBtn: WatchButton;
  lead: (text: unknown, watch: string) => import('../model').TableCell;
  /** the two default tune groups, so tune.ts does not repeat them */
  emptyGroups: () => TuneGroup[];
  shareCard: (segment: Segment) => HTMLCanvasElement;
  split: SplitLayout;
  keep: Action;
  render: Action;
  curRoute: () => RouteGroup;
  nosBursts: ReturnType<typeof import('../ui/nitrous').createNitrous>['nosBursts'];
  nosTable: ReturnType<typeof import('../ui/nitrous').createNitrous>['nosTable'];
  circuit: StateFlag;
  /** the current theme object */
  getTheme: () => ThemePalette;
  fold: FoldList;
  autoFill: (by: string, quiet?: boolean) => boolean;
  /** opened from the recorder, which can take over the theme */
  isInRecorder: boolean;
  onZoom: () => void;
  themeEditor: ThemeEditor;
  road: () => RoadApi;
  idealLine: IdealLine;
  cornerGeometry: CornerGeometry;
  roadEdges: import('../analysis/road-edges').RoadEdges;
  starts: import('../features/race-starts').StartTable;
  sectorCuts: () => number[] | null;
  /** the replay's drawing, for the corner player */
  replay: () => Pick<ReplayApi, 'carTags' | 'offRoadLabels' | 'dashboard' | 'tireLegend'>;
  pedalCol: () => ReplayApi['pedalCol'];
  drawCar: () => ReplayApi['drawCar'];
  drawNos: () => ReplayApi['drawNos'];
  brakeGlow: () => ReplayApi['brakeGlow'];
  pedalBars: () => ReplayApi['pedalBars'];
  PEDAL: () => ReplayApi['PEDAL'];
  getTorn: () => boolean;
  history: HistoryApi;
  /** the routes, laps and sections of the moment */
  laps: SessionLibrary;
  sheets: RaceSheetLibrary;
  dynoCards: DynoCards;
  planner: import('./tune-planner').TunePlanner;
  shelf: import('../features/save-shelf').SaveShelf;
  tuneEffects: TuneEffects;
  setupAdvice: (car: string) => SetupAdvice | null;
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
  const { view, toast, msg, selected, h, h3, part, opts, add, tiles, summaryTiles, card, clearTimer, getUndo } = shell;
  /** the built screen per tab, so a tab switch does not rebuild what it shows */
  const screenCache = new ScreenCache();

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
    momentMarks: deps.momentMarks,
    isBesideGame: deps.isBesideGame,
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
    MODE_NEEDS: deps.MODE_NEEDS,
    hasGameRoad: () => deps.road().gameRoad() !== null,
    barriersTick: () => deps.road().barriersTick(),
    hasSectorLines: () => deps.sectorCuts() !== null,
    nosBursts: deps.nosBursts,
    nosTable: deps.nosTable,
    selected,
    circuit: deps.circuit,
    repaint,
  });

  const results = new ResultsScreen({
    sel,
    sheets: deps.sheets,
    add,
    h,
    h3,
    esc: deps.esc,
    card,
    fit: deps.fit,
    text: deps.text,
    getTheme: deps.getTheme,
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
    mapCard,
    fit: deps.fit,
    refState: deps.refState,
    curRoute: deps.curRoute,
    km: deps.km,
    circuit: deps.circuit,
    newest: deps.newest,
    fastest: deps.fastest,
    label: deps.label,
    cornerName: deps.cornerName,
    bestLine: deps.bestLine,
    who: deps.who,
    fmtT: deps.fmtT,
    sectorReport: () => deps.laps.sectorConsistency(),
    raceLines: (runs) => results.addOverviewLines(runs),
  });

  const laps = createLaps({
    fold: deps.fold,
    sel,
    viewState,
    add,
    h,
    h3,
    esc: deps.esc,
    htmlTable: deps.htmlTable,
    lapTimeTable: deps.lapTimeTable,
    mapCard,
    label: deps.label,
    fmtT: deps.fmtT,
    circuit: deps.circuit,
    sections: deps.sections,
    gameSectorsKnown: () => deps.laps.gameSectors.known(),
    usesGameSectors: () => deps.laps.usesGameSectors(),
    sectorReport: () => deps.laps.sectorConsistency(),
    segment: deps.segment,
    at: deps.at,
    startAffected: deps.startAffected,
    matrixData: deps.matrixData,
    refState: deps.refState,
    tuneName: deps.tuneName,
    who: deps.who,
    fit: deps.fit,
    card,
    text: deps.text,
    getTheme: deps.getTheme,
    nosBursts: deps.nosBursts,
    spd: deps.spd,
    unit: deps.unit,
    watchBtn: deps.watchBtn,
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
    fold: deps.fold,
    autoFill: deps.autoFill,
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
    selected,
    add,
    h,
    h3,
    lossRows: deps.lossRows,
    lossTable: deps.lossTable,
    consistencyTable: deps.consistencyTable,
    htmlTable: deps.htmlTable,
    card,
    fit: deps.fit,
    text: deps.text,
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
    allCorners: deps.allCorners,
    label: deps.label,
    keep: deps.keep,
    render: deps.render,
    drawMap: deps.drawMap,
    series,
    drawLines: deps.drawLines,
    refPoints: deps.refPoints,
    road: deps.road,
    idealLine: deps.idealLine,
    cornerGeometry: deps.cornerGeometry,
    roadEdges: deps.roadEdges,
    sectorCuts: deps.sectorCuts,
    tireLegend: () => deps.replay().tireLegend(),
    replay: deps.replay,
    pedalCol: deps.pedalCol,
    drawCar: deps.drawCar,
    drawNos: deps.drawNos,
    brakeGlow: deps.brakeGlow,
    pedalBars: deps.pedalBars,
    PEDAL: deps.PEDAL,
    getTorn: deps.getTorn,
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
    part,
    carView: () => carModule.view(),
    techTable: deps.techTable,
    nosTable: deps.nosTable,
    selected,
    circuit: deps.circuit,
    nosBursts: deps.nosBursts,
    gearData: deps.gearData,
    bestShift: deps.bestShift,
    who: deps.who,
    label: deps.label,
    fastest: deps.fastest,
    newest: deps.newest,
    spd: deps.spd,
    unit: deps.unit,
    num: deps.num,
    fit: deps.fit,
    card,
    text: deps.text,
    getTheme: deps.getTheme,
    curRoute: deps.curRoute,
    raceStarts: new RaceStarts({
      add, part, htmlTable: deps.htmlTable, starts: deps.starts,
      spd: deps.spd, unit: deps.unit, fit: deps.fit, card, text: deps.text, getTheme: deps.getTheme,
    }),
  });

  const wheels = new WheelCharts({
    sel,
    viewState,
    add,
    h3,
    esc: deps.esc,
    opts,
    htmlTable: deps.htmlTable,
    suspensionTable: deps.suspensionTable,
    brakeTable: deps.brakeTable,
    chart,
    card,
    view,
    fit: deps.fit,
    text: deps.text,
    at: deps.at,
    getTheme: deps.getTheme,
    circuit: deps.circuit,
  });

  const carModule = createCar({
    selected,
    add,
    part,
    h3,
    esc: deps.esc,
    label: deps.label,
    fit: deps.fit,
    htmlTable: deps.htmlTable,
    handlingTable: deps.handlingTable,
    phaseTable: deps.phaseTable,
    eventTable: deps.eventTable,
    text: deps.text,
    getTheme: deps.getTheme,
    wheels,
  });

  const tuning = createTuning({
    tiles,
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    htmlTable: deps.htmlTable,
    fmtT: deps.fmtT,
    tuneChanges: deps.tuneChanges,
    evidence: deps.evidence,
    labelsOf: deps.labelsOf,
    labelChanges: deps.labelChanges,
    typedFacts: deps.typedFacts,
    tuneName: deps.tuneName,
    tuneKey: deps.tuneKey,
    setupHistory: deps.setupHistory,
    perfList: deps.perfList,
    perfBest: deps.perfBest,
    perfNames: deps.perfNames,
    perfCell: deps.perfCell,
    SETUP: deps.SETUP,
    circuit: deps.circuit,
    fit: deps.fit,
    card,
    text: deps.text,
    getTheme: deps.getTheme,
    fold: deps.fold,
    history: deps.history,
    dynoCardHtml: (run, before) => deps.dynoCards.html(run, before),
    effectsTable: (car) => deps.tuneEffects.table(car),
    sectionWords: () => deps.laps.sectionWords(),
    setupAdvice: deps.setupAdvice,
    planner: deps.planner,
    shelf: deps.shelf,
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
    circuit: deps.circuit,
    shareCard: deps.shareCard,
    dynoCards: deps.dynoCards,
    allCorners: deps.allCorners,
    selected,
  });

  const guide = createGuide({ sel, add, h, h3, esc: deps.esc, tabs: TABS });

  const settings = createSettings({
    sel,
    add,
    h,
    h3,
    esc: deps.esc,
    themeEditor: deps.themeEditor,
    isInRecorder: deps.isInRecorder,
  });

  /* the tab registry, in the order the tab bar lists them */
  const V: Record<string, () => void> = {
    overview: overview.view,
    results: results.view,
    laps: laps.view,
    versus: versus.view,
    groups: tune.view,
    corners: cornersModule.view,
    charts: chartmap.view,
    driving: driving.view,
    tuning: tuning.view,
    export: share.view,
    settings: settings.view,
    guide: guide.view,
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
    summaryTiles,
    paint,
    repaint,
    barsChart,
    series,
    diffChannel,
    gripDraw: carModule.gripDraw,
    WHEELS: carModule.WHEELS,
    V,
    clearTimer,
    getUndo,
    pause: cornersModule.pause,
    results,
  };
}
