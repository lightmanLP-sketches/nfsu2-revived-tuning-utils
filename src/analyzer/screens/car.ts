// The Car & grip tab: handling balance, the grip circle of every lap, the suspension
// traces and the events list. gripDraw and WHEELS paint the same pictures in the PNG
// and PDF exports, so they are returned as well as the view.
export function createCar(deps) {
  const { selected, add, h, h3, esc, label, fit, chart, at, opts, htmlTable } = deps;
  const { handlingTable, suspensionTable, eventTable, text } = deps;
  const { getSEGS, getSuspKey, getTheme, circuit } = deps;

  function gripDraw(g, X, Y, W, H, s) {
    const lat = s.c['accel_y'],
      lon = s.c['accel_x'],
      R = Math.min(W, H) / 2 - 14,
      cx = X + W / 2,
      cy = Y + H / 2 + 6,
      k = R / 3;
    g.strokeStyle = getTheme().line;
    g.lineWidth = 1;
    for (const q of [1, 2, 3]) {
      g.beginPath();
      g.arc(cx, cy, k * q, 0, 7);
      g.stroke();
      text(g, q + 'g', cx + 2, cy - k * q + 11, 10, getTheme().dim);
    }
    g.beginPath();
    g.moveTo(cx - R, cy);
    g.lineTo(cx + R, cy);
    g.moveTo(cx, cy - R);
    g.lineTo(cx, cy + R);
    g.stroke();
    g.fillStyle = s.color;
    g.globalAlpha = 0.3;
    for (let i = 0; i < s.n; i += 2) {
      const a = lat[i] / 9.81,
        b = lon[i] / 9.81;
      if (Math.hypot(a, b) < 3.2) g.fillRect(cx - a * k - 1.5, cy - b * k - 1.5, 3, 3);
    }
    g.globalAlpha = 1;
    text(g, 'accelerating', cx, cy - R - 3, 10, getTheme().dim, 400, 'center');
    text(g, 'braking', cx, cy + R + 11, 10, getTheme().dim, 400, 'center');
  }
  const WHEELS = [
    ['front left', '#6f8cf0'],
    ['front right', '#4fc3d9'],
    ['rear left', '#f0a04b'],
    ['rear right', '#e5668a'],
  ];
  const view = () => {
    const sel = selected();
    add(h('Car & grip', 'Handling balance, how much grip gets used, and what the suspension is doing.'));
    add(h3('Balance', 'From how much the front and rear tyres slide while turning.') + htmlTable(handlingTable(sel)));
    if (sel.every((s) => s.c['accel_x'] && s.c['accel_y'])) {
      add(h3('Grip circle', 'Each dot is one moment. A fuller circle means braking and cornering are being combined.'));
      const box = add(
        '<div class="grid">' +
          sel
            .map(
              (s) =>
                '<div class="card"><span class="sw" style="background:' +
                s.color +
                '"></span>' +
                esc(label(s)) +
                '<canvas></canvas></div>',
            )
            .join('') +
          '</div>',
      );
      box.querySelectorAll('canvas').forEach((cv, i) => {
        const [g, w] = fit(cv, 280);
        gripDraw(g, 0, 0, w, 280, sel[i]);
      });
    }
    if (sel[0].c['wheel_susp_0']) {
      add(
        h3(
          'Suspension',
          'Travel of each wheel for one ' + (circuit() ? 'lap' : 'run') + '. Spikes are bumps or hard landings.',
        ) +
          '<div class="row"><select id="susp">' +
          opts(getSEGS(), getSuspKey() && getSEGS().some((s) => s.key === getSuspKey()) ? getSuspKey() : sel[0].key) +
          '</select></div>',
      );
      const R = getSEGS().find((s) => s.key === getSuspKey()) || sel[0];
      for (const [t, w] of [
        ['Front travel (mm)', [0, 1]],
        ['Rear travel (mm)', [2, 3]],
      ] as [string, number[]][]) {
        const v = w.map((i) => R.c['wheel_susp_' + i].map((x) => x * 1000));
        chart(
          t +
            ' · ' +
            (w[0] ? 'rear left orange, rear right pink' : 'front left blue, front right cyan') +
            ' (up is compressed)',
          w.map((i, j) => ({ color: WHEELS[i][1], f: (x) => at(R, v[j], x) })),
          150,
        );
      }
      add(htmlTable(suspensionTable(getSEGS())));
    }
    add(
      h3('Events', 'Hard hits, resets, landings and repairs. Light scrapes are left out.') + htmlTable(eventTable(sel)),
    );
  };

  return { view, gripDraw, WHEELS };
}
