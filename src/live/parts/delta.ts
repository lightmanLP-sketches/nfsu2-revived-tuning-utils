// @ts-nocheck
// The "Delta to your best (or chosen) lap" part of the live overlay.
// How far ahead (−) or behind (+) of the lap you race against you are, with a centre-out bar.
// Races only: blank until there is a lap to race against (see live/paint.ts, READY).
// The game's sector times show here too: at each sector line the split flashes for a few
// seconds, and pips after the label show how this lap's sectors went so far.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

import { splitColour, splitGap, splitTime } from '../sector-splits';

// The last sector ends at the finish line, so its split arrives together with the lap
// time. The full look shows it on the lap's bottom line; the compact look shows the split
// first and then the lap.
const SPLIT_WITH_LAP_MS = 2500, SPLIT_BEFORE_LAP_MS = 2000;
const LONG_SECTOR_MS = 60000, NARROW_WIDTH = 230;

/** This lap's sectors as pips along the top edge, from `labelEnd` on. */
function pips(k, W, labelEnd) {
  const { g, C, state, sectors } = k;
  const lap = sectors ? sectors.lapSoFar() : [];
  const width = Math.max(6, Math.min(12, (W * 0.3) / lap.length - 3));
  // ('Values only' takes the label away, so the pips start at the edge)
  const left = state.bare ? 8 : labelEnd;
  lap.forEach((split, index) => {
    g.fillStyle = split && split.timeMs !== null ? splitColour(split, C) : C.track;
    g.fillRect(left + index * (width + 3), 3, width, 3);
  });
}

/** A split that takes the part over, or null: never in free roam, and not over a fresh lap time. */
function splitToFlash(k, d) {
  if (!k.sectors || d.status === 'roam' || d.flash) return null;
  return k.sectors.flash();
}

/** The finish line's split while the lap time beside it is fresh. */
function splitWithLap(k, d, withinMs) {
  return k.sectors && d.flash && performance.now() - d.flash.at < withinMs ? k.sectors.flash(withinMs) : null;
}

// Narrow parts and sectors of a minute and more get smaller text, so the time and the gap never meet.
const isTight = (split, W) => W < NARROW_WIDTH || split.timeMs >= LONG_SECTOR_MS;
const hasGap = (split) => split.isClean && split.deltaMs !== null;

export const deltaPart = {
  id: 'delta',
  name: 'Delta to your best (or chosen) lap',
  height: 40,
  // its looks: [look, name, height]; the first is the default
  styles: [['full', 'Full', 40], ['compact', 'Compact', 24]],
  draw(k, m, W) {
    const { g, C, text, label, clamp, lapClock, best, arrangeUntil } = k;
    const d = best();
    const split = splitToFlash(k, d);
    if (split) {
      label('SECTOR', 8, 13, 9, C.soft);
      pips(k, W, 64);
      const tight = isTight(split, W);
      text(`S${split.number}  ${splitTime(split.timeMs)}`, 8, 30, tight ? 13 : 15, '#fff', 'left', 800);
      text(splitGap(split), W - 8, 31, hasGap(split) ? (tight ? 17 : 22) : 12, splitColour(split, C), 'right', 800);
      return;
    }
    const finishSplit = splitWithLap(k, d, SPLIT_WITH_LAP_MS);
    if (d.flash && d.flash.note) {
      label('DELTA', 8, 13, 9, C.soft);
      text(d.flash.note, 8, 30, 10, C.stop);
      if (finishSplit) text(`S${finishSplit.number} ${splitTime(finishSplit.timeMs)} ${splitGap(finishSplit)}`.trim(), W - 8, 13, 9, splitColour(finishSplit, C), 'right', 800);
      return;
    }
    if (d.status === 'roam') { label('DELTA', 8, 13, 9, C.soft); label('free roam', W - 8, 13, 8, C.soft, 'right'); text('races only: not timed in free roam', 8, 30, 10, C.soft); return; }
    if (d.flash) {
      const f = d.flash;
      text(`LAP ${lapClock(f.time)}`, 8, 17, 15, '#fff', 'left', 800);
      if (f.best !== null) text(`${f.best <= 0 ? '−' : '+'}${Math.abs(f.best).toFixed(2)}`, W - 8, 19, 18, f.best <= 0 ? C.go : C.stop, 'right', 800);
      if (finishSplit) {
        text(`S${finishSplit.number}  ${splitTime(finishSplit.timeMs)}`, 8, 34, 10, '#fff', 'left', 800);
        text(splitGap(finishSplit), W - 8, 34, 10, splitColour(finishSplit, C), 'right', 800);
        return;
      }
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
    pips(k, W, 54);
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
      const split = splitToFlash(k, d) || (d.flash && !d.flash.note ? splitWithLap(k, d, SPLIT_BEFORE_LAP_MS) : null);
      if (split) {
        const tight = isTight(split, W);
        text(`S${split.number} ${splitTime(split.timeMs)}`, 8, 17, tight ? 11 : 12, '#fff', 'left', 800);
        text(splitGap(split), W - 8, 18, hasGap(split) ? (tight ? 13 : 16) : 10, splitColour(split, C), 'right', 800);
        return;
      }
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
