// The track map card. It carries its own mode buttons, its own lap select and its
// own pin, so `mapModes` (per tab) and `pinned` live here; the current tab, the map
// mode, the map lap and the shared cursor travel in as `viewState` and the laps and
// reference lap as `sel`.
import type { CanvasFit, EscapeHtml, HtmlBuilder, LabelText, MapCard, Sel, SelectedSegments, TableModel, View } from '../contracts';
import type { NosBurst, Segment } from '../model';
import type { createDraw } from '../draw';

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
  MAPKEY: DrawApi['MAPKEY'];
  nosBursts: (segment: Segment) => NosBurst[];
  nosTable: import('../ui/nitrous').NitrousTable;
  selected: SelectedSegments;
  circuit: () => boolean;
  repaint: () => void;
};

export function createMaps(deps: CreateMapsDeps) {
  const { sel, viewState } = deps;
  const { document, add, esc, label, htmlTable, refPoints, drawMap, fit, MODES, MAPKEY, nosBursts, nosTable, selected, circuit, repaint } = deps;

  /* every map carries its own controls */
  function mapCard(o: import('../contracts').MapRequest, title?: string): () => void {
    const d = add(
      '<div class="card mapcard" style="margin-top:10px"><div class="maphead"><b>' +
        (title || 'Track map') +
        '</b><label class="pin"><input type="checkbox" class="pinmap"> Pin</label><select class="maplap" aria-label="Lap on the map">' +
        sel.SEGS.map((s) => '<option value="' + esc(s.key) + '">' + esc(label(s)) + '</option>').join('') +
        '</select></div><div class="seg"></div><canvas></canvas><div class="dim mapkey"></div><div class="mapextra"></div></div>',
    ).firstElementChild as HTMLElement;
    const cv = d.querySelector('canvas') as HTMLCanvasElement,
      seg = d.querySelector('.seg') as HTMLElement,
      pick = d.querySelector('.maplap') as HTMLSelectElement,
      first = o();
    let mode = first.mode || 'speed',
      chosen = viewState.tab === 'charts' ? viewState.mapMode : mode,
      m;
    if (mapModes[viewState.tab]) chosen = mapModes[viewState.tab];
    const lapOf = (base) => sel.SEGS.find((s) => s.key === viewState.mapLap) || base.lap || sel.REF;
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
      m = drawMap(g, 0, 0, w, H, { ...base, mode: chosen, lap, other, cursor: viewState.cursor });
    };
    const chrome = () => {
      const base = o();
      seg.innerHTML = Object.entries(MODES)
        .filter(([k]) => k !== 'diff' || sel.SEGS.length > 1)
        .map(
          ([k, v]) =>
            '<button data-mm="' +
            k +
            '"' +
            (k === chosen ? ' class="on"' : '') +
            '>' +
            (k === 'diff' ? 'Faster' : k === 'slip' ? 'Grip' : k === 'pedal' ? 'Pedals' : k === 'nos' ? 'NOS' : v) +
            '</button>',
        )
        .join('');
      pick.hidden = chosen === 'diff' || chosen === 'sect';
      pick.value = lapOf(base).key;
      const lap = chosen === 'diff' ? base.lap || lapOf(base) : lapOf(base),
        other = otherOf(base, lap);
      (d.querySelector('.mapkey') as HTMLElement).innerHTML =
        chosen === 'diff'
          ? '<span class="sw" style="background:' +
            lap.color +
            '"></span>' +
            esc(label(lap)) +
            ' faster &nbsp; <span class="sw" style="background:' +
            other.color +
            '"></span>' +
            esc(label(other)) +
            ' faster'
          : MAPKEY[chosen] + (base.hits ? ' Crosses mark hard hits.' : '');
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
    chrome();
    paintMap();
    cv.onpointermove = (e) => {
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
