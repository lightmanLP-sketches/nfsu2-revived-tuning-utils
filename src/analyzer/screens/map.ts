// The track map card. It carries its own mode buttons, its own lap select and its
// own pin, so `mapModes` (per tab) and `pinned` live here; the current tab, the map
// mode, the map lap and the shared cursor travel in as `viewState` and the laps and
// reference lap as `sel`.
import type { CanvasFit, EscapeHtml, HtmlBuilder, LabelText, MapCard, Sel, SelectedSegments, TableModel, View } from '../contracts';
import type { NosBurst, ReplayMoment, Segment } from '../model';
import type { createDraw } from '../draw';
import { lineWidthSelect } from '../display/line-width';
import { openMomentPopup } from '../ui/moment-popup';
import { MapZoom, mapViewOf, zoomButtons } from '../ui/map-zoom';

type DrawApi = ReturnType<typeof createDraw>;

type CreateMapsDeps = {
  document: Document;
  add: HtmlBuilder;
  /** the laps and the reference lap */
  sel: Sel;
  /** the current tab, the map mode, the map lap, the cursor and the linked charts */
  viewState: View;
  esc: EscapeHtml;
  label: LabelText;
  htmlTable: (table: TableModel) => string;
  refPoints: DrawApi['refPoints'];
  drawMap: DrawApi['drawMap'];
  fit: CanvasFit;
  MODES: DrawApi['MODES'];
  /** the key moments among these laps, or none when their marks are switched off */
  momentMarks: (list: Segment[]) => ReplayMoment[] | null;
  nosBursts: (segment: Segment) => NosBurst[];
  nosTable: import('../ui/nitrous').NitrousTable;
  selected: SelectedSegments;
  circuit: () => boolean;
  repaint: () => void;
  MODE_NEEDS: DrawApi['MODE_NEEDS'];
  hasGameRoad: () => boolean;
  barriersTick: () => string;
  hasSectorLines: () => boolean;
  /** the game runs in the same window: a new map is drawn in a frame of its own */
  isBesideGame: boolean;
};

/** how close to a pin a press counts, and how far a press may move and still be one (px) */
const PIN_REACH = 12;
const DRAG_PX = 4;

export function createMaps(deps: CreateMapsDeps) {
  const { sel, viewState } = deps;
  const { document, add, esc, label, htmlTable, refPoints, drawMap, fit, MODES, momentMarks, nosBursts, nosTable, selected, circuit, repaint, MODE_NEEDS, hasGameRoad, hasSectorLines, barriersTick } = deps;

  /** What the map shows besides the lap. */
  const roadNote = (): string =>
    (hasGameRoad()
      ? "The grey band is the game's own road."
      : 'These recordings carry no road outline from the game (recordings from BLACKBOX 5 do), so only the driven line is drawn.') +
    (hasSectorLines() ? " The lines across the road are the game's sector lines." : '') +
    ' The arrow after the start shows which way the ' + (circuit() ? 'lap' : 'run') +
    ' goes. Zoom with + and −, Ctrl + wheel or a pinch; drag to move.';

  /* every map carries its own controls; a fixed one shows a single thing and points to Charts & map */
  function mapCard(o: import('../contracts').MapRequest, title?: string): () => void {
    const first = o(),
      isFixed = Boolean(first.fixed),
      shown = selected(),
      choices = sel.SEGS.filter((s) => shown.includes(s) || s === sel.REF);
    const d = add(
      '<div class="card mapcard' + (isFixed ? ' slim' : '') + '" style="margin-top:10px"><div class="maphead"><b>' +
        (title || 'Track map') +
        '</b><label class="pin"><input type="checkbox" class="pinmap"> Pin</label><select class="maplap" aria-label="Lap on the map">' +
        choices.map((s) => '<option value="' + esc(s.key) + '">' + esc(label(s)) + '</option>').join('') +
        '</select>' +
        lineWidthSelect(sel.S) +
        barriersTick() +
        '</div><div class="seg"></div><div class="stagewrap"><canvas></canvas>' +
        zoomButtons() +
        '</div><div class="dim mapkey"></div><div class="dim mapkey note">' +
        roadNote() +
        '</div><div class="mapextra"></div></div>',
    ).firstElementChild as HTMLElement;
    const cv = d.querySelector('canvas') as HTMLCanvasElement,
      seg = d.querySelector('.seg') as HTMLElement,
      pick = d.querySelector('.maplap') as HTMLSelectElement;
    let mode = first.mode || 'speed',
      chosen = viewState.tab === 'charts' ? viewState.mapMode : mode,
      m;
    if (mapModes[viewState.tab] && !isFixed) chosen = mapModes[viewState.tab];
    // each map keeps its zoom while you move between screens of the same route
    const view = mapViewOf([sel.routeId, viewState.tab, title || 'Track map'].join('|'));
    const lapOf = (base) => (!isFixed && choices.find((s) => s.key === viewState.mapLap)) || base.lap || (isFixed ? sel.REF : shown[0]) || sel.REF;
    const otherOf = (base, lap) =>
      base.other && base.other !== lap ? base.other : selected().find((s) => s !== lap) || sel.SEGS.find((s) => s !== lap);
    const height = () => {
      const pts = refPoints(),
        span = (i) => {
          const v = pts.map((p) => p[i]);
          return Math.max(...v) - Math.min(...v) || 1;
        },
        fitted = ((cv.clientWidth - 44) * span(1)) / span(0) + 56;
      const room = d.closest('.side')
        ? Math.min(
            560,
            innerHeight -
              (parseFloat(document.documentElement.style.getPropertyValue('--dockh')) || 60) -
              (innerWidth >= 1000 ? 170 : 380),
          )
        : 440;
      return Math.round(Math.max(230, Math.min(room, fitted)));
    };
    const paintMap = () => {
      const base = o(),
        lap = chosen === 'diff' ? base.lap || lapOf(base) : lapOf(base),
        other = otherOf(base, lap),
        H = height(),
        [g, w] = fit(cv, H);
      m = drawMap(g, 0, 0, w, H, { ...base, mode: chosen, lap, other, cursor: viewState.cursor, marks: momentMarks(selected()), view });
    };
    const chrome = () => {
      const base = o();
      seg.innerHTML = Object.entries(MODES)
        .filter(([k]) => (k !== 'diff' || sel.SEGS.length > 1) && (!MODE_NEEDS[k] || lapOf(base).c[MODE_NEEDS[k]]))
        .map(
          ([k, v]) =>
            '<button data-mm="' +
            k +
            '"' +
            (k === chosen ? ' class="on"' : '') +
            '>' +
            (k === 'diff' ? 'Faster' : k === 'slip' ? 'Slip' : k === 'pedal' ? 'Pedals' : k === 'nos' ? 'NOS' : v) +
            '</button>',
        )
        .join('');
      seg.hidden = isFixed;
      pick.hidden = isFixed || chosen === 'diff' || chosen === 'sect';
      if (!pick.hidden) pick.value = lapOf(base).key;
      const lap = chosen === 'diff' ? base.lap || lapOf(base) : lapOf(base),
        other = otherOf(base, lap);
      // the colours are explained in the picture; a fixed map says whose lap it is
      const nameOf = (s) => (s ? esc(s.group ? s.name : label(s)) : '');
      (d.querySelector('.mapkey') as HTMLElement).innerHTML =
        isFixed && chosen !== 'sect'
          ? (chosen === 'diff' ? nameOf(lap) + ' against ' + nameOf(other) : nameOf(lap)) + '. More map views on <button class="link" data-gotab="charts">Charts &amp; map</button>.'
          : '';
      (d.querySelector('.mapextra') as HTMLElement).innerHTML =
        chosen !== 'nos'
          ? ''
          : nosBursts(lap).length
            ? htmlTable(nosTable([lap], true, true))
            : '<p>No nitrous was used on this ' + (circuit() ? 'lap' : 'run') + '.</p>';
    };
    seg.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('[data-mm]');
      if (!b) return;
      e.stopPropagation();
      chosen = (b as HTMLElement).dataset.mm;
      mapModes[viewState.tab] = chosen;
      if (viewState.tab === 'charts') viewState.mapMode = chosen;
      chrome();
      paintMap();
    };
    pick.onchange = (e) => {
      e.stopPropagation();
      viewState.mapLap = pick.value;
      chrome();
      paintMap();
    };
    const pin = d.querySelector('.pinmap') as HTMLInputElement;
    pin.checked = !!d.closest('.side') && pinned;
    d.closest('.side')?.classList.toggle('pinned', pinned);
    pin.onchange = (e) => {
      e.stopPropagation();
      pinned = pin.checked;
      pin.closest('.side').classList.toggle('pinned', pinned);
      paintMap();
    };
    new MapZoom(d.querySelector('.stagewrap') as HTMLElement, cv, view, paintMap, () => m?.frame ?? null);
    chrome();
    if (deps.isBesideGame) {
      cv.style.height = height() + 'px';
      requestAnimationFrame(() => { if (cv.isConnected) paintMap(); });
    } else paintMap();
    const pinAt = (e: MouseEvent) => {
      const b = cv.getBoundingClientRect();
      return m?.pins.find((pin) => (pin.x - e.clientX + b.left) ** 2 + (pin.y - e.clientY + b.top) ** 2 < PIN_REACH ** 2);
    };
    let pressedAt: [number, number] = [0, 0];
    cv.addEventListener('pointerdown', (e) => (pressedAt = [e.clientX, e.clientY]));
    cv.onclick = (e) => {
      e.stopPropagation();
      const isDrag = Math.hypot(e.clientX - pressedAt[0], e.clientY - pressedAt[1]) > DRAG_PX;
      if (!isDrag) openMomentPopup(d, cv, pinAt(e));
    };
    cv.onpointermove = (e) => {
      cv.style.cursor = pinAt(e) ? 'pointer' : '';
      if (!m || cv.classList.contains('dragging')) return;
      const b = cv.getBoundingClientRect(),
        mx = e.clientX - b.left,
        my = e.clientY - b.top;
      let best = 900,
        bi = -1;
      for (const p of m.pts) {
        const q = m.P(p[0], p[1]),
          dd = (q[0] - mx) ** 2 + (q[1] - my) ** 2;
        if (dd < best) {
          best = dd;
          bi = p[2];
        }
      }
      if (bi >= 0) {
        viewState.cursor = sel.REF.d[bi];
        if (viewState.linked.length) repaint();
        else paintMap();
      }
    };
    return paintMap;
  }
  const mapModes = {};
  let pinned = false;

  return { mapCard };
}
