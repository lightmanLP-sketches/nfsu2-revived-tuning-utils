// The linked chart engine: every canvas on a tab shares one zoom window and one
// cursor, so `linked`, `zoom`, `cursor` and `onCursor` travel in as `viewState` and
// the settings, route length and lap list as `sel`. Only the repaint throttle
// (`pending`) lives here.
import type { Sel, View } from '../contracts';

type CreateChartsDeps = {
  document: any;
  /** the settings, the route length and the lap list */
  sel: Sel;
  /** the linked charts, the zoom window, the cursor and its hook */
  viewState: View;
  esc: (v: any) => string;
  fmtT: (v: any) => string;
  at: any;
  label: any;
  card: any;
  fit: any;
  drawLines: any;
  text: any;
  circuit: () => boolean;
  getTheme: () => any;
  onZoom: () => void;
};

export function createCharts(deps: CreateChartsDeps) {
  const { sel, viewState } = deps;
  const { document, esc, fmtT, at, label, card, fit, drawLines, text, circuit, getTheme, onZoom } = deps;

  /* linked charts: shared zoom and cursor */
  function chart(title, series, height, zero) {
    const cv = card(esc(title)),
      it: any = { cv, series, height, zero };
    viewState.linked.push(it);
    const span = () => viewState.zoom || [0, sel.LEN],
      toX = (e) => {
        const b = cv.getBoundingClientRect(),
          [a, c] = span();
        return a + (c - a) * Math.max(0, Math.min(1, (e.clientX - b.left - 46) / (b.width - 50)));
      };
    let start = null;
    cv.onpointerdown = (e) => {
      start = toX(e);
      cv.setPointerCapture(e.pointerId);
    };
    cv.onpointermove = (e) => {
      viewState.cursor = toX(e);
      if (start != null) it.drag = [start, viewState.cursor];
      repaint();
    };
    cv.onpointerup = (e) => {
      const end = toX(e);
      it.drag = null;
      if (start != null && Math.abs(end - start) > 15) {
        viewState.zoom = [Math.min(start, end), Math.max(start, end)];
        viewState.linked.forEach(paint);
        onZoom();
      }
      start = null;
      repaint();
    };
    cv.onpointercancel = () => {
      start = null;
      it.drag = null;
    };
    cv.ondblclick = () => {
      viewState.zoom = null;
      viewState.linked.forEach(paint);
      repaint();
      onZoom();
    };
    paint(it);
  }
  function paint(it) {
    const [g, w] = fit(it.cv, it.height),
      [x0, x1] = viewState.zoom || [0, sel.LEN];
    drawLines(g, 0, 0, w, it.height, it.series, x0, x1, it.zero);
    it.base = document.createElement('canvas');
    it.base.width = it.cv.width;
    it.base.height = it.cv.height;
    it.base.getContext('2d').drawImage(it.cv, 0, 0);
  }
  let pending = false;
  function repaint() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      const [x0, x1] = viewState.zoom || [0, sel.LEN],
        cursor = viewState.cursor;
      for (const it of viewState.linked) {
        const g = it.cv.getContext('2d');
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, it.cv.width, it.cv.height);
        g.drawImage(it.base, 0, 0);
        g.restore();
        const W = it.cv.clientWidth - 50,
          mark = (x, c) => {
            if (x < x0 || x > x1) return;
            const p = 46 + (W * (x - x0)) / (x1 - x0);
            g.fillStyle = c;
            g.fillRect(p, 0, 1, it.height - 16);
          };
        if (cursor != null) mark(cursor, getTheme().fg);
        if (it.drag) it.drag.forEach((x) => mark(x, sel.S.accent));
      }
      const onCursor = viewState.onCursor;
      onCursor && onCursor();
    });
  }

  const diffChannel = (A, s) => (x) => {
    const a = at(s, s.t, x),
      b = at(A, A.t, x);
    return a == null || b == null ? null : a - b;
  };
  const series = (list, get) =>
    list
      .filter((s) => get(s))
      .map((s) => ({ name: label(s), color: s.color, dash: s.avg ? [5, 4] : null, f: (x) => at(s, get(s), x) }));
  const legend = (list) =>
    '<div class="row">' +
    list
      .map((s) => '<span><span class="sw" style="background:' + s.color + '"></span>' + esc(label(s)) + '</span>')
      .join(' &nbsp; ') +
    '</div>';

  function barsChart(g, w, H, x = 0, y = 0) {
    const l = [...sel.VALID].sort((a, b) =>
      a.run.id + String(a.lap).padStart(3, '0') < b.run.id + String(b.lap).padStart(3, '0') ? -1 : 1,
    );
    if (!l.length) return;
    const lo = Math.min(...l.map((s) => s.time)),
      hi = Math.max(...l.map((s) => s.time)),
      bw = Math.min(70, (w - 20) / l.length);
    l.forEach((s, i) => {
      const k = hi > lo ? (hi - s.time) / (hi - lo) : 1,
        bh = (H - 55) * (0.25 + 0.75 * k),
        px = x + 10 + i * bw;
      g.fillStyle = s.color;
      g.fillRect(px + 2, y + H - 22 - bh, bw - 4, bh);
      if (bw > 40) {
        text(g, fmtT(s.time), px + bw / 2, y + H - 27 - bh, 11, getTheme().fg, 600, 'center');
        text(g, circuit() ? 'L' + s.lap : String(i + 1), px + bw / 2, y + H - 8, 11, getTheme().dim, 400, 'center');
      } else if (i % Math.ceil(l.length / 15) === 0)
        text(g, String(i + 1), px + bw / 2, y + H - 8, 10, getTheme().dim, 400, 'center');
    });
  }

  const getPending = () => pending;

  return { chart, paint, repaint, barsChart, series, legend, diffChannel, getPending };
}
