// @ts-nocheck
// The "Boost and nitrous" part of the live overlay.
// Turbo boost and what is left of the nitrous.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const boostPart = {
  id: 'boost',
  name: 'Boost and nitrous',
  height: 30,
  // its looks: [look, name, height]; the first is the default
  styles: [['bars', 'Bars', 32], ['numbers', 'Numbers', 32], ['rings', 'Rings', 62]],
  draw(k, m, W) {
    const { C, label, bar, num, carInfo, nosSeen } = k;
    label('BOOST', 8, 12, 9, C.soft);
    bar(52, 4, W - 60, 8, num(m.boost), C.cool);
    label('NOS', 8, 26, 9, m.nitrousOn ? '#f472b6' : C.soft, 'left', m.nitrousOn ? 800 : 600);
    const max = (carInfo && num(carInfo.nitrousMax)) || Math.max(1, nosSeen);
    bar(52, 18, W - 60, 8, num(m.nitrous) / max, '#f472b6');
  },
  // the other looks (the default look is draw)
  alt: {
    numbers(k, m, W) {
      const { C, text, label, num, carInfo, nosSeen } = k;
      const max = (carInfo && num(carInfo.nitrousMax)) || Math.max(1, nosSeen);
      label('BOOST', 8, 11, 8, C.soft);
      text(`${Math.round(num(m.boost) * 100)}%`, 8, 28, 15, C.cool, 'left', 800);
      label('NOS', W / 2, 11, 8, m.nitrousOn ? '#f472b6' : C.soft);
      text(`${Math.round((num(m.nitrous) / max) * 100)}%${m.nitrousOn ? ' ON' : ''}`, W / 2, 28, 15, '#f472b6', 'left', 800);
    },
    rings(k, m, W) {
      const { g, C, text, label, num, clamp, carInfo, nosSeen } = k;
      const max = (carInfo && num(carInfo.nitrousMax)) || Math.max(1, nosSeen);
      [[W / 2 - 50, num(m.boost), C.cool, 'BOOST'], [W / 2 + 50, num(m.nitrous) / max, '#f472b6', m.nitrousOn ? 'NOS ON' : 'NOS']].forEach(([cx, v, color, name]) => {
        g.lineWidth = 6;
        g.strokeStyle = C.track; g.beginPath(); g.arc(cx, 24, 19, 0, 7); g.stroke();
        g.strokeStyle = color; g.beginPath(); g.arc(cx, 24, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(v)); g.stroke();
        text(`${Math.round(clamp(v) * 100)}`, cx, 28, 11, '#fff', 'center', 800);
        label(name, cx, 59, 8, C.soft, 'center', 700);
      });
    },
  },
};
