// The screen frame: recompute the laps and routes, switch tabs and paint the
// current one. The frame owns no state of its own — the selection, view and clock
// state it resets and reads arrive as the `sel`, `viewState` and `clock` structs,
// and every helper or `const` that is still declared later in app.ts comes in as a
// thunk, so nothing here is captured before it exists.
import type { Clock, Sel, View } from '../contracts';
import { esc } from '../format';
import type { ScreenCache } from './screen-cache';

type CreateFrameDeps = {
  document: any;
  scroll: any;
  $: (id: string) => any;
  REPORT: any;
  V: any;
  /** the loaded routes, laps, reference lap, route length and current run/car */
  sel: Sel;
  /** the tab, the selections a reset clears, and the column target */
  viewState: View;
  /** the replay position and camera a reset clears */
  clock: Clock;
  circuit: () => boolean;
  torn: () => boolean;
  presets: () => Record<string, any>;
  stop: () => void;
  rebuild: () => void;
  keep: () => void;
  msg: (t: string) => void;
  applyLook: () => void;
  view: () => any;
  /** the built screen of each tab, kept across a switch */
  screens: ScreenCache;
  measure: () => void;
  renderDock: () => void;
  renderVideo: () => void;
  visibleTabs: () => any[];
  navHtml: (list: any, tab: string) => string;
  curRoute: () => any;
};

export function createFrame(deps: CreateFrameDeps) {
  /** true only while a tab switch is rendering: the one render that may reuse */
  let switching = false;
  const { sel, viewState, clock: clockState } = deps;
  const { document, scroll, $, REPORT, V, screens } = deps;
  const { keep, msg, applyLook, view, measure, renderDock, renderVideo, visibleTabs, navHtml, curRoute } = deps;
  const { presets, circuit, torn, stop, rebuild } = deps;

  /* ================= screen frame ================= */
  /* recompute laps and routes; reset selections that depend on them */
  function refresh(reset) {
    stop();
    screens.forget();
    sel.cornerCache = null;
    if (reset) {
      viewState.clip = null;
      viewState.mapLap = '';
      viewState.picked = null;
      viewState.zoom = null;
      viewState.cursor = null;
      viewState.va = null;
      viewState.vb = null;
      viewState.cornerSel = 0;
      clockState.clock = 0;
      sel.refKey = null;
      clockState.leader = null;
      viewState.suspKey = null;
    }
    if (sel.ALL.length) rebuild();
    else {
      sel.ROUTES = [];
      sel.SEGS = [];
      sel.VALID = [];
      sel.library = [];
    }
  }
  function showTab(t) {
    if (t !== 'replay') viewState.clip = null;
    viewState.lapsOpen = false;
    viewState.tab = t;
    sel.S.tab = t;
    keep();
    // the only switch that keeps what the other tabs built: nothing a screen
    // shows has changed, so the one we are leaving is still good
    switching = true;
    try {
      render();
    } finally {
      switching = false;
    }
    scroll.to(0, 0);
  }
  function render() {
    if (torn()) return;
    stop();
    if (!switching) screens.forget();
    applyLook();
    const y = scroll.y,
      have = sel.SEGS.length > 0,
      focus = document.activeElement,
      fid = focus?.id,
      fkey = focus && Object.entries(focus.dataset || {})[0];
    if (have && !REPORT && (sel.S.tab !== viewState.tab || sel.S.route !== sel.routeId)) {
      sel.S.tab = viewState.tab;
      sel.S.route = sel.routeId;
      keep();
    }
    $('loading').hidden = true;
    $('drop').hidden = have;
    $('layout').hidden = !have;
    $('clearall').hidden = !sel.ALL.length;
    $('add').hidden = !have;
    $('preset').hidden = !have;
    $('preset').innerHTML =
      '<option value="">Preset: custom</option>' +
      Object.entries(presets())
        .map(([k, p]) => '<option value="' + k + '"' + (sel.S.preset === k ? ' selected' : '') + '>' + p.name + '</option>')
        .join('');
    if (!have) {
      if (sel.ALL.length) msg('The loaded recordings are too short to analyze (under 200 m). Add a longer one.');
      return;
    }
    const list = visibleTabs();
    if (!list.some((t) => t[0] === viewState.tab)) viewState.tab = 'overview';
    $('nav').innerHTML = navHtml(list, viewState.tab);
    const g = curRoute();
    $('route').innerHTML = sel.ROUTES.map(
      (r) =>
        '<option value="' +
        r.id +
        '"' +
        (r.id === sel.routeId ? ' selected' : '') +
        '>' +
        esc(r.name) +
        ' (' +
        r.runs.length +
        ' file' +
        (r.runs.length > 1 ? 's' : '') +
        ')</option>',
    ).join('');
    const cars = [...new Set((g.cache || []).map((s) => s.car))];
    $('car').innerHTML =
      '<option value="all">All cars</option>' +
      cars.map((c) => '<option' + (c === sel.carSel ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
    $('circuit').value = sel.S.circuit;
    $('crop').checked = sel.S.crop;
    $('startmode').value = sel.S.startMode === 'outer' ? 'outer' : 'inner';
    $('finbox').hidden = circuit() || !sel.S.crop;
    if (!circuit()) $('finish').value = (g.finish / 1000).toFixed(2);
    viewState.linked = [];
    viewState.onCursor = null;
    viewState.target = null;
    $('dock').innerHTML = '';
    // a switch puts back what that tab built; anything else draws it again
    if (switching && screens.reuse(viewState.tab, view(), viewState)) {
      measure();
    } else {
      view().innerHTML = '';
      measure();
      V[viewState.tab]();
      screens.keep(viewState.tab, view(), viewState);
    }
    renderDock();
    measure();
    renderVideo();
    scroll.to(0, y);
    /* keep keyboard focus where it was, and the current tab in sight on narrow screens */
    if (fid && $(fid) && document.activeElement !== $(fid)) $(fid).focus({ preventScroll: true });
    else if (fkey && !focus.isConnected) {
      const el = [...document.querySelectorAll('#layout button,#layout input,#layout select')].find(
        (e) => Object.entries(e.dataset)[0]?.join() === fkey.join() && e.value === focus.value,
      );
      el?.focus({ preventScroll: true });
    }
    const nav = $('nav'),
      on = nav.querySelector('.on');
    if (on && nav.scrollWidth > nav.clientWidth)
      nav.scrollLeft = on.offsetLeft - nav.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  }

  return { refresh, showTab, render };
}
