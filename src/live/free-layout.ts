// @ts-nocheck
// The free layout: every part is its own floating piece in a full-screen layer
// (#nfsu2-blackbox-live-free), dragged to move, scrolled to resize, double-clicked for
// its default size. Each piece's box hugs what the part draws.
import { BASE_W } from './paint';

export function createFreeLayout(ctx) {
  const { state, free, pieces } = ctx;

  function piece(id) {
    if (pieces.has(id)) return pieces.get(id);
    const el = document.createElement('div');
    el.className = 'bxl-piece';
    el.dataset.id = id;
    el.title = ((ctx.WIDGETS.find((w) => w[0] === id) || [])[1] || id) + ' · drag to move, scroll to resize';
    const cv = document.createElement('canvas');
    el.appendChild(cv);
    free.appendChild(el);
    let origin = null;
    el.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || state.locked) return;
      const b = el.getBoundingClientRect();
      const c = pieces.get(id).crop || { x: 0, y: 0 };
      // the part's own corner (its box may be trimmed to what it draws)
      origin = { px: event.clientX, py: event.clientY, x: b.left - c.x, y: b.top - c.y };
      ctx.arranged();
      el.setPointerCapture(event.pointerId);
      el.classList.add('bxl-moving');
      event.preventDefault();
    });
    el.addEventListener('pointermove', (event) => {
      if (!origin) return;
      state.pos[id] = { x: origin.x + event.clientX - origin.px, y: origin.y + event.clientY - origin.py };
      ctx.arranged();
      placePiece(id, el);
    });
    const end = () => { if (origin) { origin = null; el.classList.remove('bxl-moving'); ctx.save(); } };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (event) => {
      if (state.locked) return;
      event.preventDefault();
      state.wscale[id] = Math.max(0.5, Math.min(3, (state.wscale[id] || 1) * (event.deltaY < 0 ? 1.08 : 1 / 1.08)));
      ctx.arranged();
      ctx.dirty = true;
      ctx.draw();
      ctx.save();
    }, { passive: false });
    el.addEventListener('dblclick', () => { if (!state.locked) { delete state.wscale[id]; ctx.dirty = true; ctx.draw(); ctx.save(); } });
    el.addEventListener('mousedown', (event) => event.preventDefault());
    const p = { el, cv, crop: null, key: '', looks: 0, lookedAt: 0 };
    pieces.set(id, p);
    return p;
  }

  // A part's box hugs what it draws: the see-through margins around a dial or a bar are
  // trimmed, so the part itself can go right up to the edge of the screen or another part.
  // What it draws is measured from the canvas now and then (often after a change of size
  // or look, then every few seconds), and only ever grows, so the box does not jump about.
  const TRIM_PAD = 5;
  let scratch = null, scratchG = null;
  function trim(p) {
    const now = performance.now();
    // often just after a change, then every few seconds: a part can draw more later
    // (the delta's bar once a race starts), and its box must grow to show it
    // (reading a canvas back costs; once settled it is looked at only every 10 s, and not
    // at all once the box already takes the whole part)
    if (now - p.lookedAt < (p.looks >= 8 ? 10000 : 700)) return false;
    const cv = p.cv;
    if (p.crop && p.looks >= 8) { const k0 = cv.width / (parseFloat(cv.style.width) || cv.clientWidth || cv.width); if (p.crop.x <= 0 && p.crop.y <= 0 && p.crop.w >= cv.width / k0 - 1 && p.crop.h >= cv.height / k0 - 1) return false; }
    p.looks++;
    p.lookedAt = now;
    // Read at half size through one small scratch canvas kept for reading: reading the part's
    // own canvas back would make the browser keep that canvas off the graphics card.
    const W = cv.width, H = cv.height;
    const sw = Math.max(1, Math.ceil(W / 2)), sh = Math.max(1, Math.ceil(H / 2));
    let data;
    try {
      if (!scratch) { scratch = document.createElement('canvas'); scratchG = scratch.getContext('2d', { willReadFrequently: true }); }
      if (scratch.width < sw || scratch.height < sh) { scratch.width = Math.max(scratch.width, sw); scratch.height = Math.max(scratch.height, sh); }
      scratchG.clearRect(0, 0, sw, sh);
      scratchG.drawImage(cv, 0, 0, W, H, 0, 0, sw, sh);
      data = scratchG.getImageData(0, 0, sw, sh).data;
    } catch (_) { return false; }
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < sh; y++) {
      const row = y * sw * 4;
      for (let x = 0; x < sw; x++) {
        if (data[row + x * 4 + 3] > 10) { const X = x * 2, Y = y * 2; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
      }
    }
    if (x1 < 0) return false;
    const k = cv.width / (parseFloat(cv.style.width) || cv.clientWidth || cv.width);
    const fullW = cv.width / k, fullH = cv.height / k;
    const box = {
      x: Math.max(0, x0 / k - TRIM_PAD), y: Math.max(0, y0 / k - TRIM_PAD),
      r: Math.min(fullW, (x1 + 2) / k + TRIM_PAD), b: Math.min(fullH, (y1 + 2) / k + TRIM_PAD),
    };
    const c = p.crop;
    const next = c ? { x: Math.min(c.x, box.x), y: Math.min(c.y, box.y), r: Math.max(c.x + c.w, box.r), b: Math.max(c.y + c.h, box.b) } : box;
    const crop = { x: Math.round(next.x), y: Math.round(next.y), w: Math.round(next.r - next.x), h: Math.round(next.b - next.y) };
    if (c && c.x === crop.x && c.y === crop.y && c.w === crop.w && c.h === crop.h) return false;
    p.crop = crop;
    return true;
  }

  // Written only when something changed (this runs every frame): the last values are kept.
  function placePiece(id, el) {
    const p = pieces.get(id);
    const c = (p && p.crop) || { x: 0, y: 0, w: el.offsetWidth, h: el.offsetHeight };
    const pos = state.pos[id] || { x: 12, y: 12 };
    // the trimmed box stays on the screen; the see-through margin may go past the edge
    const left = Math.max(0, Math.min(pos.x + c.x, window.innerWidth - c.w));
    const top = Math.max(0, Math.min(pos.y + c.y, window.innerHeight - c.h));
    const sig = `${c.x},${c.y},${c.w},${c.h},${left},${top}`;
    if (p && p.placed === sig) return;
    if (p) {
      p.placed = sig;
      el.style.setProperty('width', c.w + 'px', 'important');
      el.style.setProperty('height', c.h + 'px', 'important');
      p.cv.style.transform = `translate(${-c.x}px, ${-c.y}px)`;
    }
    el.style.setProperty('left', left + 'px', 'important');
    el.style.setProperty('top', top + 'px', 'important');
  }

  // Parts that have no place yet go where the stacked overlay was, one below the other.
  function seedPositions(ids) {
    // (only when a part has no place yet: not every frame)
    if (ids.every((id) => state.pos[id])) return;
    const box = ctx.box;
    const b = box.getBoundingClientRect();
    let y = (box.isConnected ? b.top : 12);
    // below the lowest part already in that column (its whole height, not just its top)
    Object.entries(state.pos).forEach(([qid, q]) => {
      if (Math.abs(q.x - b.left) >= 4) return;
      let h = 30;
      try { h = ctx.heightOf(qid) * (state.w * (state.wscale[qid] || 1) / BASE_W); } catch (_) { /* a part no longer there */ }
      y = Math.max(y, q.y + h + 6);
    });
    ids.forEach((id) => {
      if (state.pos[id]) return;
      state.pos[id] = { x: b.left, y };
      y += ctx.heightOf(id) * (state.w / BASE_W) + 6;
    });
  }

  // A part that grew (another look, a bigger size, Values only off, a theme, its box
  // growing once a race starts) or a new one must not end up over another: the lower of
  // two overlapping parts moves down, just below the other. Parts you drag are left alone
  // while you drag; overlaps you make on purpose stay until the layout changes again.
  const GAP = 6;
  function settle(ids) {
    if (document.querySelector('.bxl-moving')) return;
    let moved = false;
    for (let pass = 0; pass < 4; pass++) {
      // only parts measured already (their box is what they draw, not the whole see-through canvas)
      const boxes = ids.filter((id) => pieces.has(id) && pieces.get(id).crop && state.pos[id]).map((id) => {
        const el = pieces.get(id).el;
        return { id, el, x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0, w: el.offsetWidth, h: el.offsetHeight };
      }).sort((a, b) => a.y - b.y || a.x - b.x);
      let again = false;
      for (let k = 1; k < boxes.length; k++) {
        const b = boxes[k];
        for (let j = 0; j < k; j++) {
          const a = boxes[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 8 && oy > 2) {
            const dy = a.y + a.h + GAP - b.y;
            if (b.y + dy + b.h > window.innerHeight) continue; // no room below: left as it is
            b.y += dy; state.pos[b.id].y += dy;
            placePiece(b.id, b.el);
            again = moved = true;
          }
        }
      }
      if (!again) break;
    }
    if (moved) ctx.save();
  }

  function drawPieces(ids) {
    for (const [id, p] of pieces) if (!ids.includes(id)) { p.el.remove(); pieces.delete(id); }
    seedPositions(ids);
    let grew = false;
    ids.forEach((id) => {
      if (!pieces.has(id)) grew = true;
      const p = piece(id);
      const w = Math.round(state.w * (state.wscale[id] || 1));
      // a new size, look or edge: measure the part again from scratch
      const key = [w, ctx.styleOf(id), state.outline, state.plate, state.borderless, state.bare, ctx.theme()].join('|');
      if (p.key !== key) { p.key = key; p.crop = null; p.looks = 0; p.lookedAt = 0; grew = true; }
      p.cv.style.width = w + 'px';
      ctx.paint(p.cv, [id], 1, w);
      if (ctx.FULL.has(id)) p.crop = { x: 0, y: 0, w, h: Math.round(parseFloat(p.cv.style.height) || p.cv.clientHeight) };
      else if (trim(p)) grew = true;
      placePiece(id, p.el);
    });
    if (grew) settle(ids);
  }

  return { drawPieces };
}
