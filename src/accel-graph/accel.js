// Accel meter: the three components of the car feed's acceleration vector.
// Nothing is modelled: the values are the feed's own `accel` (car axes:
// x forward, y left, z up, gravity left out).
(() => {
  'use strict';

  const PANEL_ID = 'nfsu2-accel';
  const RELAY = 'nfsu2-accel-feed';
  const SMOOTH_MS = 90; // smoothing of the three numbers

  if (document.getElementById(PANEL_ID)) return;

  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.dataset.panel = 'accel';
  panel.title = 'accel vector (x forward, y left, z up), m/s²';

  function cell(label) {
    return '<div class="na-cell"><span class="na-val na-' + label + '">--</span>' +
      '<span class="na-lbl">' + label + '</span></div>';
  }

  panel.innerHTML =
    '<div class="na-head" data-panel-head>accel · m/s²</div>' +
    '<div class="na-row">' + cell('x') + cell('y') + cell('z') + '</div>';

  const xEl = panel.querySelector('.na-x');
  const yEl = panel.querySelector('.na-y');
  const zEl = panel.querySelector('.na-z');

  const st = {
    disp: [0, 0, 0],
    dispAt: 0,
    lastSpeed: null,
    haveCar: false,
    lastCarAt: 0,
    seenFeed: false,
  };

  // The feed's acceleration vector. accel[0] alone is only the forward
  // component; the vector also has lateral (y) and vertical (z) ones.
  function accelVector(m, dt) {
    const a = m.accel;
    if (Array.isArray(a)) {
      const v = [
        typeof a[0] === 'number' ? a[0] : 0,
        typeof a[1] === 'number' ? a[1] : 0,
        typeof a[2] === 'number' ? a[2] : 0,
      ];
      if (isFinite(v[0]) && isFinite(v[1]) && isFinite(v[2])) return v;
    }
    // Very old game without `accel`: fall back to the change of forward speed.
    const sp = typeof m.speedFwd === 'number' ? m.speedFwd
      : (typeof m.speed === 'number' ? m.speed : 0);
    const dv = (dt > 0 && st.lastSpeed !== null) ? (sp - st.lastSpeed) / dt : 0;
    st.lastSpeed = sp;
    return [dv, 0, 0];
  }

  function onCar(m) {
    const now = performance.now();
    st.seenFeed = true;
    st.lastCarAt = now;

    const dt = typeof m.dt === 'number' ? m.dt : 0;

    if (!m.car) {
      st.haveCar = false;
      st.lastSpeed = null;
      return;
    }
    st.haveCar = true;

    if (typeof m.speedFwd === 'number') st.lastSpeed = m.speedFwd;

    const vec = accelVector(m, dt);
    const gap = now - st.dispAt;
    st.dispAt = now;
    const k = gap > 0 ? 1 - Math.exp(-gap / SMOOTH_MS) : 1;
    for (let i = 0; i < 3; i++) st.disp[i] += ((vec[i] || 0) - st.disp[i]) * k;
  }

  function fmt(v) {
    return (v >= 0 ? '+' : '') + v.toFixed(1);
  }

  function render() {
    const idle = !st.haveCar && performance.now() - st.lastCarAt > 1000;
    const show = st.haveCar && st.seenFeed;

    if (show) {
      xEl.textContent = fmt(st.disp[0]);
      yEl.textContent = fmt(st.disp[1]);
      zEl.textContent = fmt(st.disp[2]);
    } else {
      xEl.textContent = '--';
      yEl.textContent = '--';
      zEl.textContent = '--';
    }
    panel.classList.toggle('na-idle', !show || idle);
  }

  window.addEventListener(RELAY, (e) => {
    const m = e.detail;
    if (!m || m.nfsu2 !== 'car') return;
    onCar(m);
  });

  function mount() {
    (document.body || document.documentElement).appendChild(panel);
    setInterval(render, 66);
    render();
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
