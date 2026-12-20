// @ts-nocheck
// The "Race and lap" part of the live overlay.
// The race, your place, the lap and its time (the district in free roam).
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const racePart = {
  id: 'race',
  name: 'Race and lap',
  height: 30,
  // its looks: [look, name, height]; the first is the default
  styles: [['full', 'Full', 32], ['compact', 'One line', 22]],
  draw(k, m, W) {
    const { C, text, lapClock } = k;
    const r = m.race;
    if (!r || !r.kind || r.kind === 'none') {
      text((m.district || (m.state && m.state.roam ? 'Free roam' : 'No race')), 8, 20, 11, C.soft);
      return;
    }
    text(`${String(r.name || r.kind).slice(0, 26)}`, 8, 11, 9, C.soft);
    text(`${r.position ? `P${r.position}/${r.racers || '?'}` : ''}${r.laps > 1 ? `  L${r.lap || 1}/${r.laps}` : ''}`.trim() || '–', 8, 28, 12);
    text(lapClock(r.lapTime || r.raceTime), W - 8, 28, 12, '#fff', 'right', 800);
  },
  // the other looks (the default look is draw)
  alt: {
    compact(k, m, W) {
      const { C, text, lapClock } = k;
      const r = m.race;
      if (!r || !r.kind || r.kind === 'none') { text(m.district || 'Free roam', 8, 16, 10, C.soft); return; }
      text(`${r.position ? `P${r.position}/${r.racers || '?'}` : ''}${r.laps > 1 ? `  L${r.lap || 1}/${r.laps}` : ''}`.trim() || String(r.name || r.kind).slice(0, 20), 8, 16, 11, C.fg, 'left', 800);
      text(lapClock(r.lapTime || r.raceTime), W - 8, 16, 11, '#fff', 'right', 800);
    },
  },
};
