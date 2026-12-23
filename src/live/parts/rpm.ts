// @ts-nocheck
// The "RPM bar" part of the live overlay.
// Revs as a bar, or as shift lights. Green below peak torque, amber in the power band,
// red when it is time to change up (worked out from the car's torque curve and gearing
// for the gear you are in); the lights flash then. The scale ends at the real limit.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const rpmPart = {
  id: 'rpm',
  name: 'RPM bar',
  height: 32,
  // its looks: [look, name, height]; the first is the default
  // (room under the readout: small labels have a size floor, so on a small overlay the text is
  // relatively bigger and would be cut at the bottom edge)
  styles: [['bar', 'Bar', 32], ['lights', 'Shift lights', 34]],
  draw(k, m, W) {
    const { C, text, bar, num, revs, revZone, AMBER } = k;
    const b = revs(m), zone = revZone(m);
    bar(8, 3, W - 16, 9, num(m.rpm) / b.limit, zone === 2 ? C.stop : zone === 1 ? AMBER : C.cool);
    text(`${Math.round(num(m.rpm))} / ${Math.round(b.limit)} rpm`, 8, 26, 8, C.soft);
  },
  // the other looks (the default look is draw)
  alt: {
    lights(k, m, W) {
      const { g, C, text, num, revs, revZone, AMBER } = k;
      const b = revs(m), rpm = num(m.rpm), now = revZone(m) === 2;
      // 12 lights: 6 green up to peak torque, 3 amber through the power band, 3 red
      // just before the shift point; all flash at the shift point
      const hot = b.shift - b.limit * 0.03, start = b.peak * 0.6;
      const n = 12;
      const w = (W - 16 - (n - 1) * 3) / n;
      const at = (i) => i < 6 ? start + ((b.peak - start) * (i + 1)) / 6 : i < 9 ? b.peak + ((hot - b.peak) * (i - 5)) / 4 : hot + ((b.shift - hot) * (i - 9)) / 3;
      for (let i = 0; i < n; i++) {
        const on = rpm >= at(i);
        const color = i < 6 ? C.go : i < 9 ? AMBER : C.stop;
        g.fillStyle = on ? (now ? (Math.floor(performance.now() / 90) % 2 ? C.stop : '#fff') : color) : C.track;
        g.beginPath();
        if (g.roundRect) g.roundRect(8 + i * (w + 3), 3, w, 11, 3); else g.rect(8 + i * (w + 3), 3, w, 11);
        g.fill();
      }
      text(`${Math.round(num(m.rpm))} rpm`, W - 8, 29, 7, C.soft, 'right');
    },
  },
};
