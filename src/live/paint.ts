// @ts-nocheck
// Drawing parts into a canvas: which parts show now (races-only parts leave free roam),
// how they stack in one or two columns, the backing plate, and the scale for the screen.

export const BASE_W = 280;

export function createPainter(ctx) {
  const { state } = ctx;

  const drawPart = (id, m, W) => { const alt = ctx.ALT[id] && ctx.ALT[id][ctx.styleOf(id)]; (alt || ctx.DRAW[id])(m, W); };

  // Parts that only mean something in a race (the delta, and add-ons that ask for it):
  // left out in free roam, back by themselves in a race. While you arrange the overlay
  // (its ⚙ menu open, or a part dragged or resized in the last few seconds) they show
  // anyway, so they can be placed in free roam too.
  const RACES_ONLY = new Set(['delta']);
  // ... and, in a race, only once they have something to show (a lap to race against):
  // until then they are left out too, instead of showing a "–".
  // (a sector split flashing on the delta counts: it shows even before there is a lap to race)
  const READY = { delta: (d) => Boolean(d.flash) || d.status === 'ok' || d.status === 'off' || Boolean(ctx.sectors?.flash()) };
  const arranged = (ms = 3000) => { ctx.arrangeUntil = Math.max(ctx.arrangeUntil, performance.now() + ms); };
  const shownIds = () => {
    if (ctx.menu && !ctx.menu.hidden) arranged(1500);
    const d = ctx.kit.best();
    const hide = (id) => RACES_ONLY.has(id) && performance.now() > ctx.arrangeUntil && (d.status === 'roam' || (READY[id] && !READY[id](d)));
    const ids = ctx.WIDGETS.map((w) => w[0]).filter((id) => state.show.includes(id) && !(state.noSpeedo && ctx.SPEEDO.includes(id)) && !hide(id));
    return state.reversed ? ids.reverse() : ids;
  };

  // Draws the given parts into one canvas, `cssW` pixels wide. True when it changed size.
  function paint(cv, ids, columns, cssW) {
    if (!ctx.message) return false;
    const g = ctx.g = cv.getContext('2d');
    const heights = new Array(columns).fill(0);
    const layout = ids.map((id) => {
      const col = heights.indexOf(Math.min(...heights));
      const item = { id, x: col * BASE_W, y: heights[col], h: ctx.heightOf(id) };
      heights[col] += item.h + 4;
      return item;
    });
    const logicalW = BASE_W * columns;
    const logicalH = Math.max(24, ...heights.map((h) => h - (ids.length ? 4 : 0)));
    const scale = cssW / logicalW;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pxW = Math.max(1, Math.round(cssW * ratio));
    const pxH = Math.max(1, Math.round(logicalH * scale * ratio));
    const resized = cv.width !== pxW || cv.height !== pxH;
    if (resized) {
      cv.width = pxW;
      cv.height = pxH;
      cv.style.height = logicalH * scale + 'px';
    }
    g.setTransform(scale * ratio, 0, 0, scale * ratio, 0, 0);
    g.clearRect(0, 0, logicalW, logicalH);
    layout.forEach(({ id, x, y, h }) => {
      g.save();
      g.translate(x, y);
      if (state.plate > 0) {
        g.fillStyle = `rgba(0,0,0,${state.plate})`;
        g.beginPath();
        if (g.roundRect) g.roundRect(1, -1, BASE_W - 2, h + 2, 7); else g.rect(1, -1, BASE_W - 2, h + 2);
        g.fill();
      }
      drawPart(id, ctx.message, BASE_W);
      g.restore();
    });
    ctx.g = ctx.mainG;
    return resized;
  }

  // Draws the overlay once, if it is open and something changed.
  function draw() {
    if (!state.open || document.hidden || !ctx.dirty) return;
    ctx.dirty = false;
    if (!ctx.message) return;
    const shown = shownIds();
    if (state.free) {
      ctx.drawPieces(shown);
      return;
    }
    const columns = state.columns === 2 && shown.length > 1 ? 2 : 1;
    if (paint(ctx.canvas, shown, columns, ctx.box.clientWidth)) ctx.place();
  }

  return { drawPart, paint, draw, shownIds, arranged, RACES_ONLY, READY };
}
