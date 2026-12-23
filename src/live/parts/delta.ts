// @ts-nocheck
// The "Delta to your best (or chosen) lap" part of the live overlay.
// How far ahead (−) or behind (+) of the lap you race against you are, with a centre-out bar.
// Races only: blank until there is a lap to race against (see live/paint.ts, READY).
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const deltaPart = {
  id: 'delta',
  name: 'Delta to your best (or chosen) lap',
  height: 40,
  // its looks: [look, name, height]; the first is the default
  styles: [['full', 'Full', 40], ['compact', 'Compact', 24]],
  draw(k, m, W) {
    const { g, C, text, label, clamp, lapClock, best, arrangeUntil } = k;
    const d = best();
    if (d.flash && d.flash.note) { label('DELTA', 8, 13, 9, C.soft); text(d.flash.note, 8, 30, 10, C.stop); return; }
    if (d.status === 'roam') { label('DELTA', 8, 13, 9, C.soft); label('free roam', W - 8, 13, 8, C.soft, 'right'); text('races only: not timed in free roam', 8, 30, 10, C.soft); return; }
    if (d.flash) {
      const f = d.flash;
      text(`LAP ${lapClock(f.time)}`, 8, 17, 15, '#fff', 'left', 800);
      if (f.best !== null) text(`${f.best <= 0 ? '−' : '+'}${Math.abs(f.best).toFixed(2)}`, W - 8, 19, 18, f.best <= 0 ? C.go : C.stop, 'right', 800);
      text(f.replaced ? 'new best saved (the old one was not a full lap)' : f.saved ? (f.standing ? 'new standing-start best saved' : 'new best saved') : f.tag === 'newest' || f.tag === 'picked' || f.tag === 'ideal' ? 'against your ' + f.tag + ' lap' : 'best unchanged', 8, 33, 9, C.soft);
      return;
    }
    if (d.status !== 'ok') {
      // off the reference lap's line: blank (the notes show only while the overlay is being arranged)
      if (performance.now() > arrangeUntil) return;
      const note = d.status === 'learning' ? (d.mode === 'newest' ? 'learning this lap, no earlier lap yet' : 'learning this lap, no best yet') : d.status === 'off' ? 'off the best lap’s route' : (m && m.speed > 1 ? 'starts at the next lap line' : 'starts when you move off');
      label('DELTA', 8, 13, 9, C.soft);
      text(note, 8, 30, 10, C.soft);
      return;
    }
    const ahead = d.delta <= 0;
    label('DELTA', 8, 13, 9, C.soft);
    if (d.best !== null) text(`${d.tag === 'newest' ? 'newest' : d.tag === 'picked' ? 'picked' : d.tag === 'ideal' ? 'ideal' : d.tag === 'standing best' ? 'standing best' : 'best'} ${lapClock(d.best)}`, 8, 27, 9, C.soft);
    text(`${ahead ? '−' : '+'}${Math.abs(d.delta).toFixed(2)}`, W - 8, 27, 26, ahead ? C.go : C.stop, 'right', 800);
    // Centre-out bar, full at two seconds either way.
    const mid = W / 2;
    const w = clamp(Math.abs(d.delta) / 2) * (mid - 8);
    g.fillStyle = C.track;
    g.fillRect(8, 33, W - 16, 5);
    g.fillStyle = ahead ? C.go : C.stop;
    g.fillRect(ahead ? mid : mid - w, 33, w, 5);
    g.fillStyle = C.fg;
    g.fillRect(mid - 1, 32, 2, 7);
  },
  // the other looks (the default look is draw)
  alt: {
    compact(k, m, W) {
      const { C, text, label, lapClock, best, state, arrangeUntil } = k;
      const d = best();
      if (d.flash && d.flash.note) { text(d.flash.note.slice(0, 34), 8, 16, 9, C.stop); return; }
      if (d.status === 'roam') { text(state.bare ? 'races only' : 'DELTA  races only', 8, 16, 10, C.soft); return; }
      if (d.flash) {
        const f = d.flash;
        text(`LAP ${lapClock(f.time)}`, 8, 17, 13, '#fff', 'left', 800);
        if (f.best !== null) text(`${f.best <= 0 ? '−' : '+'}${Math.abs(f.best).toFixed(2)}`, W - 8, 18, 16, f.best <= 0 ? C.go : C.stop, 'right', 800);
        return;
      }
      // nothing to show: blank (a name only while the overlay is being arranged)
      if (d.status !== 'ok') { if (performance.now() <= arrangeUntil) label('DELTA', 8, 16, 10, C.soft); return; }
      const ahead = d.delta <= 0;
      label('DELTA', 8, 16, 9, C.soft);
      text(`${ahead ? '−' : '+'}${Math.abs(d.delta).toFixed(2)}`, W - 8, 19, 18, ahead ? C.go : C.stop, 'right', 800);
    },
  },
};
