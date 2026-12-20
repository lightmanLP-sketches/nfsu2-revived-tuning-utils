// @ts-nocheck
// The "Last 8 seconds graph" part of the live overlay.
// Speed and revs over throttle and brake for the last 8 seconds.
// k: the drawing kit (live/kit.ts); m: the latest car message; W: the part's width.

export const graphPart = {
  id: 'graph',
  name: 'Last 8 seconds graph',
  height: 96,
  // its looks: [look, name, height]; the first is the default
  styles: [['all', 'Speed over pedals', 96], ['pedals', 'Pedals only', 78], ['speed', 'Speed only', 78]],
  draw(k, m, W) {
    const { g, C, text, label, clamp, speedOf, unitText, styleOf, history, HISTORY_MS } = k;
    const look = styleOf('graph');
    const top = Math.max(100, ...history.map((h) => h.speed));
    const plot = (y0, h, series) => {
      const now = performance.now();
      g.fillStyle = 'rgba(148,163,184,.10)';
      g.fillRect(8, y0, W - 16, h);
      series.forEach(([key, color]) => {
        g.strokeStyle = color;
        g.lineWidth = 1.3;
        g.beginPath();
        history.forEach((q, i) => {
          const x = 8 + (W - 16) * (1 - (now - q.time) / HISTORY_MS);
          const v = key === 'v' ? q.speed / top : q[key];
          const y = y0 + h - 1 - (h - 3) * clamp(v);
          if (i) g.lineTo(Math.max(8, x), y); else g.moveTo(Math.max(8, x), y);
        });
        g.stroke();
      });
    };
    const legend = (y, series, right) => {
      let x = 8;
      series.forEach(([, c, n]) => { label(n, x, y, 8, c); x += 64; });
      if (right) text(right, W - 8, y, 8, C.fg, 'right', 700);
    };
    const speed = [['v', C.fg, 'speed'], ['r', C.cool, 'rpm']];
    const pedals = [['t', C.go, 'throttle'], ['b', C.stop, 'brake']];
    if (look === 'pedals') { plot(2, 58, pedals); legend(74, pedals); return; }
    if (look === 'speed') { plot(2, 58, speed.slice(0, 1)); legend(74, speed.slice(0, 1), `${speedOf(m.speed)} ${unitText()}`); return; }
    plot(2, 32, speed);
    legend(47, speed);
    plot(53, 26, pedals);
    legend(93, pedals);
  },
  // (its looks are drawn by draw itself, from styleOf('graph'))
};
