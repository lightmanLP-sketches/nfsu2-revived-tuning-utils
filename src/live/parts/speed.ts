// @ts-nocheck
// The "Digital speed and gear" part of the live overlay.
// Speed in the game's units (km/h or mph) and the gear.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const speedPart = {
  id: 'speed',
  name: 'Digital speed and gear',
  height: 58,
  // its looks: [look, name, height]; the first is the default
  styles: [['big', 'Speed and gear', 58], ['stacked', 'Stacked', 82], ['small', 'One line', 26]],
  draw(k, m, W) {
    const { C, text, num, revZone, speedOf, unitText } = k;
    text(String(speedOf(m.speed)), 8, 44, 44, '#fff', 'left', 800);
    text(unitText(), 96, 44, 12, C.soft);
    const gear = m.gear < 0 ? 'R' : m.gear === 0 ? 'N' : String(num(m.gear));
    text(gear, W - 10, 46, 46, revZone(m) === 2 ? '#f87171' : C.go, 'right', 800);
  },
  // the other looks (the default look is draw)
  alt: {
    stacked(k, m, W) {
      const { C, text, num, revZone, speedOf, unitText } = k;
      text(String(speedOf(m.speed)), W / 2, 42, 44, '#fff', 'center', 800);
      text(unitText(), W / 2, 54, 10, C.soft, 'center');
      const gear = m.gear < 0 ? 'R' : m.gear === 0 ? 'N' : String(num(m.gear));
      text(`GEAR ${gear}`, W / 2, 76, 16, revZone(m) === 2 ? '#f87171' : C.go, 'center', 800);
    },
    small(k, m, W) {
      const { C, text, num, revZone, speedOf, unitText } = k;
      const gear = m.gear < 0 ? 'R' : m.gear === 0 ? 'N' : String(num(m.gear));
      text(`${speedOf(m.speed)} ${unitText()}`, 8, 19, 15, '#fff', 'left', 800);
      text(`G ${gear}`, W - 8, 19, 15, revZone(m) === 2 ? '#f87171' : C.go, 'right', 800);
    },
  },
};
