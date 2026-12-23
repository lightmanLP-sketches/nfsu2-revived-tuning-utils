// @ts-nocheck
// The "Dial: revs, gear, speed, nitrous" part of the live overlay.
// The rev counter with gear and speed, boost and nitrous on its rim (not in the clean look).
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const dialPart = {
  id: 'dial',
  name: 'Dial: revs, gear, speed, nitrous',
  height: 196,
  // its looks: [look, name, height]; the first is the default
  styles: [['full', 'Full dial', 196], ['clean', 'Clean dial', 194], ['mini', 'Half dial', 108]],
  draw(k, m, W) {
    const { g, C, text, label, num, clamp, revs, revZone, AMBER, mapRing, speedOf, unitText, theme, styleOf, carInfo, nosSeen } = k;
    const cx = W / 2;
    const cy = 98;
    const from = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    // the scale ends at the real limit; amber is the power band (from peak torque), red the
    // "shift now" zone for the gear you are in (core/engine.ts)
    const b = revs(m), top = Math.max(b.limit, 1000), zone = revZone(m);
    const band = clamp(b.peak / top), red = clamp((b.shift - b.limit * 0.03) / top);
    const value = clamp(num(m.rpm) / top);
    const arc = (r, a, b, color, width) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.arc(cx, cy, r, from + sweep * a, from + sweep * b);
      g.stroke();
    };
    g.fillStyle = C.face;
    g.beginPath(); g.arc(cx, cy, 90, 0, 7); g.fill();
    arc(90, 0, 1, C.ring, 1.5);
    if (theme() === 'map') mapRing(cx, cy, 90);
    arc(78, 0, red, C.track, 10);
    arc(78, band, red, 'rgba(245,158,11,.28)', 10);
    arc(78, red, 1, 'rgba(255,59,48,.55)', 10);
    arc(78, 0, value, zone === 2 ? '#ff5a3c' : zone === 1 ? AMBER : C.go, 10);
    const thousands = Math.floor(top / 1000);
    for (let i = 0; i <= thousands; i++) {
      const a = from + (sweep * i * 1000) / top;
      const hot = i * 1000 >= red * top - 1;
      g.strokeStyle = hot ? '#ff5a3c' : C.fg;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 66, cy + Math.sin(a) * 66);
      g.lineTo(cx + Math.cos(a) * 72, cy + Math.sin(a) * 72);
      g.stroke();
      text(String(i), cx + Math.cos(a) * 55, cy + Math.sin(a) * 55 + 4, 9, hot ? '#ff5a3c' : C.soft, 'center', 800);
    }
    const needle = from + sweep * value;
    g.strokeStyle = C.needle;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + Math.cos(needle) * 34, cy + Math.sin(needle) * 34);
    g.lineTo(cx + Math.cos(needle) * 74, cy + Math.sin(needle) * 74);
    g.stroke();
    const gear = m.gear < 0 ? 'R' : m.gear === 0 ? 'N' : String(num(m.gear));
    text(gear, cx, cy + 4, 34, '#fff', 'center', 800);
    text(String(speedOf(m.speed)), cx, cy + 44, 30, '#fff', 'center', 800);
    text(unitText(), cx, cy + 58, 9, C.soft, 'center');
    if (styleOf('dial') === 'clean') return;
    // Nitrous on the right rim, boost on the left, like a second dial.
    const nosMax = (carInfo && num(carInfo.nitrousMax)) || Math.max(1, nosSeen);
    const rim = (start, end, amount, color) => {
      g.lineWidth = 6;
      g.strokeStyle = C.track;
      g.beginPath(); g.arc(cx, cy, 102, start, end, end < start); g.stroke();
      g.strokeStyle = color;
      g.beginPath(); g.arc(cx, cy, 102, start, start + (end - start) * clamp(amount), end < start); g.stroke();
    };
    rim(0.55, -0.55, num(m.nitrous) / nosMax, m.nitrousOn ? '#ffffff' : '#2f8dff');
    rim(Math.PI - 0.55, Math.PI + 0.55, num(m.boost), '#ffd23f');
    label('NOS', W - 8, 186, 9, m.nitrousOn ? '#fff' : '#2f8dff', 'right', 800);
    label('BOOST', 8, 186, 9, '#ffd23f', 'left', 800);
  },
  // the other looks (the default look is draw)
  alt: {
    mini(k, m, W) {
      const { g, C, text, num, clamp, revs, revZone, AMBER, speedOf, unitText } = k;
      const cx = W / 2;
      const cy = 92;
      const b = revs(m), top = Math.max(b.limit, 1000), zone = revZone(m);
      const band = clamp(b.peak / top), red = clamp((b.shift - b.limit * 0.03) / top);
      const value = clamp(num(m.rpm) / top);
      const arc = (a, b, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.arc(cx, cy, 80, Math.PI + Math.PI * a, Math.PI + Math.PI * b); g.stroke(); };
      arc(0, red, C.track, 12);
      arc(band, red, 'rgba(245,158,11,.28)', 12);
      arc(red, 1, 'rgba(255,59,48,.55)', 12);
      arc(0, value, zone === 2 ? '#ff5a3c' : zone === 1 ? AMBER : C.go, 12);
      const gear = m.gear < 0 ? 'R' : m.gear === 0 ? 'N' : String(num(m.gear));
      text(gear, cx, cy - 34, 30, '#fff', 'center', 800);
      text(String(speedOf(m.speed)), cx, cy - 4, 24, '#fff', 'center', 800);
      text(unitText(), cx, cy + 9, 8, C.soft, 'center');
    },
  },
};
