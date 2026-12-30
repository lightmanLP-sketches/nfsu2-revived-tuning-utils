// The screen frame: recompute the laps and routes, switch tabs and paint the
// current one. The frame owns no state of its own — the selection, view and clock
// state it resets and reads arrive as the `sel`, `viewState` and `clock` structs,
// and every helper or `const` that is still declared later in app.ts comes in as a
// thunk, so nothing here is captured before it exists.
import type { Action, AnalyzerElement, Clock, CurrentRoute, ElementLookup, RouteGroup, Scope, Sel, StateFlag, View } from '../contracts';
import type { Preset } from './presets';
import { esc } from '../format';
import { TABS } from '../screens/nav';
import type { ScreenCache } from './screen-cache';

type CreateFrameDeps = {
  document: Document;
  scroll: Scope['scroll'];
  $: ElementLookup;
  REPORT: boolean;
  V: Record<string, Action>;
  /** the loaded routes, laps, reference lap, route length and current run/car */
  sel: Sel;
  /** the tab, the selections a reset clears, and the column target */
  viewState: View;
  /** the replay position and camera a reset clears */
  clock: Clock;
  circuit: StateFlag;
  torn: StateFlag;
  presets: () => Record<string, Preset>;
  stop: Action;
  rebuild: Action;
  keep: Action;
  msg: (t: string) => void;
  applyLook: Action;
  view: () => HTMLElement;
  /** the built screen of each tab, kept across a switch */
  screens: ScreenCache;
  measure: Action;
  renderDock: Action;
  renderVideo: Action;
  visibleTabs: () => import('../screens/nav').TabSpec[];
  navHtml: (list: import('../screens/nav').TabSpec[], tab: string) => string;
  curRoute: CurrentRoute;
  afterRender: Action;
  /** called after the dock is drawn too, for guides that point into it */
  afterDock: Action;
  /** race sheets as HTML when no recording is loaded, else nothing */
  looseSheets: () => string;
  /** a game save is loaded, which some screens can show without a recording */
  hasSave: StateFlag;
};

/** The screens that have something to show for a game save alone. */
const SAVE_TABS = ['tuning', 'settings', 'guide'];

/** Drives refresh, tab switching and full renders over the application state. */
export class ScreenFrame {
  private switching = false;
  private readonly sel: Sel;
  private readonly viewState: View;
  private readonly clockState: Clock;
  private readonly document: Document;
  private readonly scroll: Scope['scroll'];
  private readonly $: ElementLookup;
  private readonly REPORT: boolean;
  private readonly V: Record<string, Action>;
  private readonly screens: ScreenCache;
  private readonly keep: Action;
  private readonly msg: (t: string) => void;
  private readonly applyLook: Action;
  private readonly view: () => HTMLElement;
  private readonly measure: Action;
  private readonly renderDock: Action;
  private readonly renderVideo: Action;
  private readonly visibleTabs: () => import('../screens/nav').TabSpec[];
  private readonly navHtml: (list: import('../screens/nav').TabSpec[], tab: string) => string;
  private readonly curRoute: CurrentRoute;
  private readonly presets: () => Record<string, Preset>;
  private readonly circuit: StateFlag;
  private readonly torn: StateFlag;
  private readonly stop: Action;
  private readonly rebuild: Action;
  private readonly afterRender: Action;
  private readonly afterDock: Action;
  private readonly looseSheets: () => string;
  private readonly hasSave: StateFlag;

  constructor(deps: CreateFrameDeps) {
    this.sel = deps.sel;
    this.viewState = deps.viewState;
    this.clockState = deps.clock;
    this.document = deps.document;
    this.scroll = deps.scroll;
    this.$ = deps.$;
    this.REPORT = deps.REPORT;
    this.V = deps.V;
    this.screens = deps.screens;
    this.keep = deps.keep;
    this.msg = deps.msg;
    this.applyLook = deps.applyLook;
    this.view = deps.view;
    this.measure = deps.measure;
    this.renderDock = deps.renderDock;
    this.renderVideo = deps.renderVideo;
    this.visibleTabs = deps.visibleTabs;
    this.navHtml = deps.navHtml;
    this.curRoute = deps.curRoute;
    this.presets = deps.presets;
    this.circuit = deps.circuit;
    this.torn = deps.torn;
    this.stop = deps.stop;
    this.rebuild = deps.rebuild;
    this.afterRender = deps.afterRender;
    this.afterDock = deps.afterDock;
    this.looseSheets = deps.looseSheets;
    this.hasSave = deps.hasSave;
  }

  /* ================= screen frame ================= */
  /** Recompute laps and routes; reset selections that depend on them. */
  refresh(reset?: boolean): void {
  this.stop();
  this.screens.forget();
  this.sel.cornerCache = null;
  if (reset) {
    this.viewState.clip = null;
    this.viewState.mapLap = '';
    this.viewState.picked = null;
    this.viewState.zoom = null;
    this.viewState.cursor = null;
    this.viewState.va = null;
    this.viewState.vb = null;
    this.viewState.cornerSel = 0;
    this.viewState.stretch = null;
    this.viewState.cornerAuto = false;
    this.clockState.clock = 0;
    this.sel.refKey = null;
    this.clockState.leader = null;
    this.viewState.suspKey = null;
    this.viewState.brakeKey = null;
  }
  if (this.sel.ALL.length) this.rebuild();
  else {
    this.sel.ROUTES = [];
    this.sel.SEGS = [];
    this.sel.VALID = [];
    this.sel.library = [];
  }
  }

  showTab(t: string) {
  if (t !== 'replay') this.viewState.clip = null;
  this.viewState.lapsOpen = false;
  this.viewState.tab = t;
  this.sel.S.tab = t;
  this.keep();
  // the only switch that keeps what the other tabs built: nothing a screen
  // shows has changed, so the one we are leaving is still good
  this.switching = true;
  try {
    this.render();
  } finally {
    this.switching = false;
  }
  this.scroll.to(0, 0);
  }

  /** The few screens a save can fill by itself. */
  private drawSaveOnly(): void {
    const list = TABS.filter(([id]) => SAVE_TABS.includes(id));
    if (!list.some(([id]) => id === this.viewState.tab)) this.viewState.tab = 'tuning';
    this.$('nav').innerHTML = this.navHtml(list, this.viewState.tab);
    this.$('dock').innerHTML = '';
    this.view().innerHTML = '';
    this.V[this.viewState.tab]();
    this.afterRender();
    this.afterDock();
  }

  render() {
  if (this.torn()) return;
  this.stop();
  if (!this.switching) this.screens.forget();
  this.applyLook();
  const y = this.scroll.y,
    have = this.sel.SEGS.length > 0,
    focus = this.document.activeElement as HTMLElement | null,
    fid = focus?.id,
    fkey = focus && Object.entries(focus.dataset || {})[0];
  if (have && !this.REPORT && (this.sel.S.tab !== this.viewState.tab || this.sel.S.route !== this.sel.routeId)) {
    this.sel.S.tab = this.viewState.tab;
    this.sel.S.route = this.sel.routeId;
    this.keep();
  }
  this.$('loading').hidden = true;
  const isSaveOnly = !have && !this.sel.ALL.length && this.hasSave();
  this.$('drop').hidden = have || isSaveOnly;
  this.$('layout').hidden = !have && !isSaveOnly;
  // the route, the car and the crop belong to recordings
  this.$('layout').classList.toggle('saveonly', isSaveOnly);
  this.$('clearall').hidden = !this.sel.ALL.length && !this.sel.S.raceSheets.length && !this.hasSave();
  // race sheets with no recording loaded: shown under the drop zone
  const loose = have ? '' : this.looseSheets();
  this.$('sheetsonly').hidden = !loose;
  this.$('sheetsonly').innerHTML = loose;
  this.$('add').hidden = !have && !isSaveOnly;
  this.$('preset').hidden = !have;
  this.$('preset').innerHTML = Object.entries(this.presets())
      .map(([k, p]) => '<option value="' + k + '"' + (this.sel.S.level === k ? ' selected' : '') + '>' + 'View: ' + p.name + '</option>')
      .join('');
  if (isSaveOnly) {
    this.drawSaveOnly();
    this.scroll.to(0, y);
    return;
  }
  if (!have) {
    if (this.sel.ALL.length) this.msg('The loaded recordings are too short to analyze (under 200 m). Add a longer one.');
    return;
  }
  const list = this.visibleTabs();
  if (!list.some((t) => t[0] === this.viewState.tab)) this.viewState.tab = 'overview';
  this.$('nav').innerHTML = this.navHtml(list, this.viewState.tab);
  const g = this.curRoute() as RouteGroup;
  this.$('route').innerHTML = this.sel.ROUTES.map(
    (r) =>
      '<option value="' +
      r.id +
      '"' +
      (r.id === this.sel.routeId ? ' selected' : '') +
      '>' +
      esc(r.name) +
      ' (' +
      r.runs.length +
      ' file' +
      (r.runs.length > 1 ? 's' : '') +
      ')</option>',
  ).join('');
  const cars = [...new Set((g.cache || []).map((s) => s.car))];
  this.$('car').innerHTML =
    '<option value="all">All cars</option>' +
    cars.map((c) => '<option' + (c === this.sel.carSel ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
  this.$('circuit').value = this.sel.S.circuit;
  this.$('crop').checked = this.sel.S.crop;
  this.$('startmode').value = this.sel.S.startMode === 'outer' ? 'outer' : 'inner';
  this.$('finbox').hidden = this.circuit() || !this.sel.S.crop;
  if (!this.circuit()) this.$('finish').value = (g.finish / 1000).toFixed(2);
  const tr = g.runs.find((r) => r.trim)?.trim;
  if (this.$('cropsum')) this.$('cropsum').textContent = tr ? 'set by hand: ' + (tr.from || 0).toFixed(1) + ' m to ' + (tr.to ? tr.to.toFixed(1) + ' m' : 'the end') : 'automatic';
  this.viewState.linked = [];
  this.viewState.onCursor = null;
  this.viewState.target = null;
  this.$('dock').innerHTML = '';
  // a switch puts back what that tab built; anything else draws it again
  if (this.switching && this.screens.reuse(this.viewState.tab, this.view(), this.viewState)) {
    this.afterRender();
    this.measure();
  } else {
    this.view().innerHTML = '';
    this.measure();
    this.V[this.viewState.tab]();
    this.afterRender();
    this.screens.keep(this.viewState.tab, this.view(), this.viewState);
  }
  this.renderDock();
  this.measure();
  this.afterDock();
  this.renderVideo();
  this.scroll.to(0, y);
  /* keep keyboard focus where it was, and the current tab in sight on narrow screens */
  if (fid && this.$(fid) && this.document.activeElement !== this.$(fid)) this.$(fid).focus({ preventScroll: true });
  else if (fkey && !focus.isConnected) {
    const el = [...this.document.querySelectorAll<AnalyzerElement>('#layout button,#layout input,#layout select')].find(
      (e) => Object.entries(e.dataset)[0]?.join() === fkey.join() && e.value === (focus as AnalyzerElement).value,
    );
    el?.focus({ preventScroll: true });
  }
  const nav = this.$('nav'),
    on = nav.querySelector('.on');
  if (on && nav.scrollWidth > nav.clientWidth)
    nav.scrollLeft = (on as HTMLElement).offsetLeft - nav.offsetLeft - (nav.clientWidth - (on as HTMLElement).offsetWidth) / 2;
  }
}
