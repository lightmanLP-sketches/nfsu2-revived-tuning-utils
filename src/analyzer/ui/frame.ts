// The screen frame: recompute the laps and routes, switch tabs and paint the
// current one. The frame owns no state of its own — every binding app.ts
// reassigns comes in as an accessor (getX/setX) and every helper or `const`
// that is still declared later in app.ts comes in as a thunk, so nothing here
// is captured before it exists.
import { esc } from '../format';

export function createFrame(deps: {
  document: any;
  scroll: any;
  $: (id: string) => any;
  REPORT: any;
  V: any;
  getS: () => any;
  getTab: () => string;
  setTab: (v: string) => void;
  setPicked: (v: any) => void;
  setZoom: (v: any) => void;
  setCursor: (v: any) => void;
  setLinked: (v: any[]) => void;
  setTarget: (v: any) => void;
  setMapLap: (v: string) => void;
  setSEGS: (v: any[]) => void;
  setVALID: (v: any[]) => void;
  setROUTES: (v: any[]) => void;
  setLibrary: (v: any[]) => void;
  setCornerCache: (v: any) => void;
  setClip: (v: any) => void;
  setVA: (v: any) => void;
  setVB: (v: any) => void;
  setCornerSel: (v: number) => void;
  setClock: (v: number) => void;
  setRefKey: (v: any) => void;
  setLeader: (v: any) => void;
  setSuspKey: (v: any) => void;
  setLapsOpen: (v: boolean) => void;
  setOnCursor: (v: any) => void;
  getSEGS: () => any[];
  getROUTES: () => any[];
  getALL: () => any[];
  getRouteId: () => any;
  getCarSel: () => any;
  circuit: () => boolean;
  torn: () => boolean;
  presets: () => Record<string, any>;
  stop: () => void;
  rebuild: () => void;
  keep: () => void;
  msg: (t: string) => void;
  applyLook: () => void;
  view: () => any;
  measure: () => void;
  renderDock: () => void;
  renderVideo: () => void;
  visibleTabs: () => any[];
  navHtml: (list: any, tab: string) => string;
  curRoute: () => any;
}) {
  const { document, scroll, $, REPORT, V } = deps;
  const { getS, keep, msg, applyLook, view, measure, renderDock, renderVideo, visibleTabs, navHtml, curRoute } = deps;
  const { presets, circuit, torn, stop, rebuild } = deps;
  const { getTab, setTab, getSEGS, setSEGS, getROUTES, setROUTES, getALL, getRouteId, getCarSel } = deps;
  const { setPicked, setZoom, setCursor, setLinked, setTarget, setMapLap, setVALID, setLibrary } = deps;
  const { setCornerCache, setClip, setVA, setVB, setCornerSel, setClock, setRefKey, setLeader, setSuspKey } = deps;
  const { setLapsOpen, setOnCursor } = deps;

  /* ================= screen frame ================= */
  /* recompute laps and routes; reset selections that depend on them */
  function refresh(reset) {
    stop();
    setCornerCache(null);
    if (reset) {
      setClip(null);
      setMapLap('');
      setPicked(null);
      setZoom(null);
      setCursor(null);
      setVA(null);
      setVB(null);
      setCornerSel(0);
      setClock(0);
      setRefKey(null);
      setLeader(null);
      setSuspKey(null);
    }
    if (getALL().length) rebuild();
    else {
      setROUTES([]);
      setSEGS([]);
      setVALID([]);
      setLibrary([]);
    }
  }
  function showTab(t) {
    if (t !== 'replay') setClip(null);
    setLapsOpen(false);
    setTab(t);
    getS().tab = t;
    keep();
    render();
    scroll.to(0, 0);
  }
  function render() {
    if (torn()) return;
    stop();
    applyLook();
    const y = scroll.y,
      have = getSEGS().length > 0,
      focus = document.activeElement,
      fid = focus?.id,
      fkey = focus && Object.entries(focus.dataset || {})[0];
    if (have && !REPORT && (getS().tab !== getTab() || getS().route !== getRouteId())) {
      getS().tab = getTab();
      getS().route = getRouteId();
      keep();
    }
    $('loading').hidden = true;
    $('drop').hidden = have;
    $('layout').hidden = !have;
    $('clearall').hidden = !getALL().length;
    $('add').hidden = !have;
    $('preset').hidden = !have;
    $('preset').innerHTML =
      '<option value="">Preset: custom</option>' +
      Object.entries(presets())
        .map(([k, p]) => '<option value="' + k + '"' + (getS().preset === k ? ' selected' : '') + '>' + p.name + '</option>')
        .join('');
    if (!have) {
      if (getALL().length) msg('The loaded recordings are too short to analyze (under 200 m). Add a longer one.');
      return;
    }
    const list = visibleTabs();
    if (!list.some((t) => t[0] === getTab())) setTab('overview');
    $('nav').innerHTML = navHtml(list, getTab());
    const g = curRoute();
    $('route').innerHTML = getROUTES().map(
      (r) =>
        '<option value="' +
        r.id +
        '"' +
        (r.id === getRouteId() ? ' selected' : '') +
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
      cars.map((c) => '<option' + (c === getCarSel() ? ' selected' : '') + '>' + esc(c) + '</option>').join('');
    $('circuit').value = getS().circuit;
    $('crop').checked = getS().crop;
    $('finbox').hidden = circuit() || !getS().crop;
    if (!circuit()) $('finish').value = (g.finish / 1000).toFixed(2);
    setLinked([]);
    setOnCursor(null);
    setTarget(null);
    $('dock').innerHTML = '';
    view().innerHTML = '';
    measure();
    V[getTab()]();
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
