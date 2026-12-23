// @ts-nocheck
// The "Throttle, brake, steering" part of the live overlay.
// Throttle, brake and steering (and the handbrake when it is on).
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const pedalsPart = {
  id: 'pedals',
  name: 'Throttle, brake, steering',
  height: 42,
  // its looks: [look, name, height]; the first is the default
  styles: [['bars', 'Bars', 44], ['vertical', 'Upright bars', 72], ['numbers', 'Numbers only', 32]],
  draw(k, m, W) {
    const { g, C, text, label, bar, num } = k;
    label('THR', 8, 11, 9, C.soft);
    bar(36, 3, W - 80, 9, num(m.throttle), C.go);
    text(`${Math.round(num(m.throttle) * 100)}%`, W - 8, 11, 9, C.fg, 'right');
    label('BRK', 8, 24, 9, C.soft);
    bar(36, 16, W - 80, 9, num(m.brake), C.stop);
    text(`${Math.round(num(m.brake) * 100)}%`, W - 8, 24, 9, C.fg, 'right');
    label('STR', 8, 37, 9, C.soft);
    const mid = 36 + (W - 80) / 2;
    const s = Math.max(-1, Math.min(1, num(m.steer)));
    bar(36, 29, W - 80, 9, 0, '#000');
    g.fillStyle = '#ffd23f';
    g.fillRect(Math.min(mid, mid + (s * (W - 80)) / 2), 29, Math.abs((s * (W - 80)) / 2), 9);
    g.fillStyle = C.fg;
    g.fillRect(mid - 1, 28, 2, 11);
    if (num(m.handbrake) > 0.05) text('HB', W - 8, 37, 9, '#f59e0b', 'right', 800);
  },
  // the other looks (the default look is draw)
  alt: {
    vertical(k, m, W) {
      const { g, C, text, label, num, clamp } = k;
      const cols = [['THR', num(m.throttle), C.go], ['BRK', num(m.brake), C.stop], ['HB', num(m.handbrake), '#f59e0b']];
      cols.forEach(([name, v, color], i) => {
        const x = 14 + i * 34;
        g.fillStyle = C.track; g.fillRect(x, 6, 20, 50);
        g.fillStyle = color; g.fillRect(x, 6 + 50 * (1 - clamp(v)), 20, 50 * clamp(v));
        label(name, x + 10, 68, 8, C.soft, 'center');
      });
      // Steering as a wheel turning.
      const s = Math.max(-1, Math.min(1, num(m.steer)));
      const cx = W - 60;
      const cy = 33;
      g.strokeStyle = C.track; g.lineWidth = 6;
      g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.stroke();
      g.strokeStyle = '#ffd23f'; g.lineWidth = 6;
      const a = -Math.PI / 2;
      g.beginPath(); g.arc(cx, cy, 24, a, a + s * 2.4, s < 0); g.stroke();
      text(`${Math.round(Math.abs(s) * 100)}% ${s < -0.02 ? 'L' : s > 0.02 ? 'R' : ''}`, cx, cy + 4, 10, C.fg, 'center', 800);
    },
    numbers(k, m, W) {
      const { C, text, label, num } = k;
      const s = num(m.steer);
      const items = [['THR', `${Math.round(num(m.throttle) * 100)}`, C.go], ['BRK', `${Math.round(num(m.brake) * 100)}`, C.stop], ['STR', `${Math.round(Math.abs(s) * 100)}${s < -0.02 ? 'L' : s > 0.02 ? 'R' : ''}`, '#ffd23f']];
      items.forEach(([name, v, color], i) => {
        const x = 8 + i * ((W - 16) / 3);
        label(name, x, 11, 8, C.soft);
        text(v, x, 28, 15, color, 'left', 800);
      });
    },
  },
};
