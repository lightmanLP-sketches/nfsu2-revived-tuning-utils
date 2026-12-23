// @ts-nocheck
// The "G forces" part of the live overlay.
// Side and forward/back g. Full scale is 5 g: this game corners far harder than a real car.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const gForcesPart = {
  id: 'g',
  name: 'G forces',
  height: 96,
  // its looks: [look, name, height]; the first is the default
  styles: [['circle', 'Circle', 98], ['bars', 'Bars', 42], ['numbers', 'Numbers only', 36]],
  draw(k, m, W) {
    const { g, C, text, at, mapRing, theme } = k;
    const lon = at(m.accel, 0) / 9.81;
    const lat = at(m.accel, 1) / 9.81;
    const cx = W / 2;
    const cy = 48;
    g.strokeStyle = 'rgba(148,163,184,.35)';
    g.lineWidth = 1;
    if (theme() === 'map') { g.fillStyle = C.face; g.beginPath(); g.arc(cx, cy, 44, 0, 7); g.fill(); mapRing(cx, cy, 45); g.strokeStyle = 'rgba(205,210,198,.35)'; g.lineWidth = 1; }
    [21, 42].forEach((r) => { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); });
    g.beginPath();
    g.moveTo(cx - 44, cy); g.lineTo(cx + 44, cy); g.moveTo(cx, cy - 44); g.lineTo(cx, cy + 44); g.stroke();
    // Full scale is 5 g: this game corners far harder than a real car.
    // The dot moves the way the car is being pushed; y is left in the feed.
    const x = cx - Math.max(-5, Math.min(5, lat)) * 8.4;
    const y = cy - Math.max(-5, Math.min(5, lon)) * 8.4;
    g.fillStyle = theme() === 'map' ? C.needle : C.go;
    g.beginPath();
    // The minimap look marks the car with its arrow.
    if (theme() === 'map') { g.moveTo(x, y - 8); g.lineTo(x + 6, y + 6); g.lineTo(x, y + 2); g.lineTo(x - 6, y + 6); g.closePath(); }
    else g.arc(x, y, 5, 0, 7);
    g.fill();
    text(`side ${Math.abs(lat).toFixed(2)} g`, 8, 14, 9, C.soft);
    text(`${lon >= 0 ? 'accel' : 'brake'} ${Math.abs(lon).toFixed(2)} g`, W - 8, 14, 9, C.soft, 'right');
  },
  // the other looks (the default look is draw)
  alt: {
    bars(k, m, W) {
      const { g, C, text, label, clamp, at } = k;
      const lon = at(m.accel, 0) / 9.81;
      const lat = at(m.accel, 1) / 9.81;
      const mid = W / 2;
      const half = (W - 90) / 2;
      [['SIDE', lat, C.cool, 4], [lon >= 0 ? 'ACCEL' : 'BRAKE', lon, lon >= 0 ? C.go : C.stop, 22]].forEach(([name, v, color, y]) => {
        label(name, 8, y + 9, 8, C.soft);
        g.fillStyle = C.track; g.fillRect(mid - half + 20, y, half * 2, 10);
        const w = clamp(Math.abs(v) / 5) * half;
        g.fillStyle = color; g.fillRect(v >= 0 ? mid + 20 : mid + 20 - w, y, w, 10);
        g.fillStyle = C.fg; g.fillRect(mid + 19, y - 1, 2, 12);
        text(`${Math.abs(v).toFixed(2)} g`, W - 8, y + 9, 9, C.fg, 'right', 700);
      });
    },
    numbers(k, m, W) {
      const { C, text, label, at } = k;
      const lon = at(m.accel, 0) / 9.81;
      const lat = at(m.accel, 1) / 9.81;
      label('SIDE', 8, 11, 8, C.soft);
      text(`${Math.abs(lat).toFixed(2)} g`, 8, 28, 15, C.cool, 'left', 800);
      label(lon >= 0 ? 'ACCEL' : 'BRAKE', W / 2, 11, 8, C.soft);
      text(`${Math.abs(lon).toFixed(2)} g`, W / 2, 28, 15, lon >= 0 ? C.go : C.stop, 'left', 800);
    },
  },
};
