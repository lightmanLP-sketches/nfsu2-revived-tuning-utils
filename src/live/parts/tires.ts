// @ts-nocheck
// The "Tire slip" part of the live overlay.
// What each tire is doing (spin, lock, slide, slip or grip), in words, so there is no colour key to look up.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const tiresPart = {
  id: 'tyres', // stored name, kept as it was so saved layouts carry over
  name: 'Tire slip',
  height: 86,
  // its looks: [look, name, height]; the first is the default
  styles: [['car', 'Car with labels', 86], ['bars', 'Slip bars', 54], ['words', 'Warnings only', 26]],
  draw(k, m, W) { tiresPart.alt.car(k, m, W); },
  // the other looks (the default look is draw)
  alt: {
    // A car from above: a tire is grey while it grips; when it lets go it fills with the
    // colour of what it is doing, and the word is written next to it.
    car(k, m, W) {
      const { g, C, text, label, tireState } = k;
      const cx = W / 2;
      label('TIRES', 8, 13, 9, C.soft);
      g.strokeStyle = C.ring; g.lineWidth = 1.5;
      g.beginPath();
      if (g.roundRect) g.roundRect(cx - 20, 8, 40, 72, 12); else g.rect(cx - 20, 8, 40, 72);
      g.stroke();
      g.fillStyle = C.track;
      g.beginPath(); g.moveTo(cx - 9, 16); g.lineTo(cx + 9, 16); g.lineTo(cx, 10); g.closePath(); g.fill();
      [[0, -1, 0], [1, 1, 0], [2, -1, 1], [3, 1, 1]].forEach(([wheel, side, row]) => {
        const t = tireState(m, wheel);
        const x = cx + side * 28 - 7;
        const y = 13 + row * 40;
        g.fillStyle = t.color || C.track;
        g.beginPath();
        if (g.roundRect) g.roundRect(x, y, 14, 24, 3); else g.rect(x, y, 14, 24);
        g.fill();
        g.strokeStyle = t.color ? t.color : C.ring; g.lineWidth = 1;
        g.stroke();
        const tx = side < 0 ? x - 6 : x + 20;
        text(t.word || 'grip', tx, y + 16, 9, t.color || C.soft, side < 0 ? 'right' : 'left', t.word ? 800 : 500);
      });
    },
    bars(k, m, W) {
      const { C, text, label, bar, tireState } = k;
      ['FL', 'FR', 'RL', 'RR'].forEach((name, wheel) => {
        const t = tireState(m, wheel);
        const y = 3 + wheel * 13;
        label(name, 8, y + 9, 8, C.soft);
        // How much the tire slips, full at 15 m/s sideways or 6 m/s spin or lock.
        bar(34, y, W - 100, 9, t.amount, t.color || C.soft);
        text(t.word || 'grip', W - 8, y + 9, 8, t.color || C.soft, 'right', t.word ? 800 : 500);
      });
    },
    // Nothing until a tire lets go, then one line: REAR SPIN, FRONT LOCK, FL SLIDE.
    words(k, m, W) {
      const { g, C, text, label, tireState } = k;
      // slip is a tire working well, not a warning: only slide, spin and lock are named here
      const list = [0, 1, 2, 3].map((w) => { const t = tireState(m, w); return t.word === 'slip' ? { word: '', color: '', amount: t.amount } : t; });
      const axle = (a, b) => (list[a].word && list[a].word === list[b].word ? list[a] : null);
      const parts = [];
      const front = axle(0, 1); const rear = axle(2, 3);
      if (front) parts.push(['FRONT ' + front.word, front.color]); else [0, 1].forEach((w) => list[w].word && parts.push([['FL', 'FR'][w] + ' ' + list[w].word, list[w].color]));
      if (rear) parts.push(['REAR ' + rear.word, rear.color]); else [2, 3].forEach((w) => list[w].word && parts.push([['RL', 'RR'][w - 2] + ' ' + list[w].word, list[w].color]));
      label('TIRES', 8, 17, 9, C.soft);
      if (!parts.length) { text('all gripping', W - 8, 17, 10, C.soft, 'right'); return; }
      let x = W - 8;
      parts.slice(0, 3).reverse().forEach(([t, color]) => { text(t, x, 18, 12, color, 'right', 800); g.font = g.font; x -= g.measureText(t).width + 12; });
    },
  },
};
