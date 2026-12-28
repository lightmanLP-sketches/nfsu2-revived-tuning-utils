// For testing only, when the setting 'nfsu2-blackbox-dev' is '1':
//  - 'nfsu2-blackbox-dev-sheet': every part in every look, drawn with a made-up car, and
//    how far anything is drawn outside its own space (data-bx-audit, data-bx-sheet);
//  - 'nfsu2-blackbox-dev-stats': how many times the overlay drew, whether its loops run,
//    how many pieces exist (data-bx-stats).
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { PART_WIDTH } from './stack-layout';

const devOn = () => { try { return settingsStorage.getItem('nfsu2-blackbox-dev') === '1'; } catch (_) { return false; } };

export function installDevTools(ctx, loop, fitHint) {
  const { state } = ctx;
  window.addEventListener('nfsu2-blackbox-dev-sheet', () => {
    if (!devOn()) return;
    const M = { nfsu2: 'car', speed: 50, rpm: 7300, rpmRedline: 7500, rpmMax: 8000, gear: 4, throttle: 0.8, brake: 0.2, steer: -0.3, handbrake: 0.1, boost: 0.6, nitrous: 0.5, nitrousOn: true,
      wheels: { slipLat: [8, 13, 3, 2], slipLong: [0, 0, 2, -2] }, accel: [-5, 9, 0], race: { kind: 'circuit', name: 'Olympic Square reverse', laps: 3, lap: 2, position: 1, racers: 4, lapTime: 42.5 }, units: 'kmh', district: 'City Core' };
    const keepMsg = ctx.message; const keepHist = ctx.history;
    ctx.message = M;
    const now = performance.now();
    ctx.history = Array.from({ length: 240 }, (_, i) => ({ time: now - 8000 + i * 33, speed: 120 + 80 * Math.sin(i / 20), r: 0.5 + 0.4 * Math.sin(i / 13), t: i % 60 < 40 ? 1 : 0, b: i % 60 >= 45 ? 0.8 : 0 }));
    const cells = [];
    ctx.WIDGETS.forEach(([id]) => {
      const styles = ctx.STYLES[id]?.length ? ctx.STYLES[id] : [{ id: '', label: '', height: ctx.heightOf(id) }];
      styles.forEach((style) => cells.push({ id, look: style.id, h: style.height }));
    });
    const PAD = 30, W = PART_WIDTH, ratio = 2;
    const out = [];
    const sheet = document.createElement('canvas');
    const cols = 3, cellH = Math.max(...cells.map((c) => c.h)) + 2 * PAD;
    sheet.width = cols * W * ratio; sheet.height = Math.ceil(cells.length / cols) * cellH * ratio;
    const sg = sheet.getContext('2d');
    sg.fillStyle = '#20242a'; sg.fillRect(0, 0, sheet.width, sheet.height);
    const keepStyle = state.style;
    cells.forEach((c, n) => {
      const cv = document.createElement('canvas');
      cv.width = (W + 2 * PAD) * ratio; cv.height = (c.h + 2 * PAD) * ratio;
      const g = ctx.g = cv.getContext('2d');
      g.setTransform(ratio, 0, 0, ratio, PAD * ratio, PAD * ratio);
      state.style = Object.assign({}, keepStyle, c.look ? { [c.id]: c.look } : {});
      try { ctx.drawPart(c.id, M, W); } catch (e) { out.push({ id: c.id, look: c.look, error: String(e) }); }
      const px = g.getImageData(0, 0, cv.width, cv.height).data;
      let above = 0, below = 0, left = 0, right = 0;
      for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
        if (px[(y * cv.width + x) * 4 + 3] < 40) continue;
        const ly = y / ratio - PAD, lx = x / ratio - PAD;
        if (ly < -0.5) above = Math.max(above, -ly);
        if (ly > c.h + 0.5) below = Math.max(below, ly - c.h);
        if (lx < -0.5) left = Math.max(left, -lx);
        if (lx > W + 0.5) right = Math.max(right, lx - W);
      }
      const r1 = (v) => Math.round(v * 10) / 10;
      out.push({ id: c.id, look: c.look, h: c.h, above: r1(above), below: r1(below), left: r1(left), right: r1(right) });
      const ox = (n % cols) * W * ratio, oy = Math.floor(n / cols) * cellH * ratio;
      sg.drawImage(cv, PAD * ratio, 0, W * ratio, cv.height, ox, oy, W * ratio, cv.height);
      sg.strokeStyle = 'rgba(255,0,255,.7)'; sg.lineWidth = 1;
      sg.strokeRect(ox + 0.5, oy + PAD * ratio + 0.5, W * ratio - 1, c.h * ratio - 1);
      sg.fillStyle = '#ff9'; sg.font = '20px sans-serif'; sg.fillText(c.id + ' · ' + (c.look || '-'), ox + 6, oy + 20);
    });
    ctx.g = ctx.mainG; state.style = keepStyle; ctx.message = keepMsg; ctx.history = keepHist;
    document.documentElement.setAttribute('data-bx-audit', JSON.stringify(out));
    document.documentElement.setAttribute('data-bx-sheet', sheet.toDataURL('image/png'));
  });

  // 'nfsu2-blackbox-dev-text': every part in every look, with ordinary and extreme values
  // (mph, top speed, long names, a big delta, a lap ending, the corner guide lit), and
  // where any two words overlap or a word runs outside its part (data-bx-text).
  window.addEventListener('nfsu2-blackbox-dev-text', () => {
    if (!devOn()) return;
    const base = { nfsu2: 'car', speed: 50, rpm: 7300, rpmRedline: 7500, rpmMax: 8000, gear: 4, throttle: 0.8, brake: 0.2, steer: -0.3, handbrake: 0.1, boost: 0.6, nitrous: 0.5, nitrousOn: true,
      wheels: { slipLat: [8, 13, 3, 2], slipLong: [0, 0, 2, -2] }, accel: [-5, 9, 0], race: { kind: 'circuit', name: 'Olympic Square', laps: 3, lap: 2, position: 1, racers: 4, lapTime: 42.5 }, units: 'kmh', carModel: 'Mazda MX-5', state: { driving: true } };
    const big = Object.assign({}, base, { speed: 97, units: 'mph', rpm: 9800, rpmRedline: 9500, rpmMax: 10000, gear: 6, throttle: 1, brake: 1, steer: 1, handbrake: 1, boost: 1, nitrous: 1,
      wheels: { slipLat: [30, -30, 25, -25], slipLong: [5, 5, -5, -5] }, accel: [-25, 25, 0], carModel: 'Mitsubishi Lancer Evolution VIII MR',
      race: { kind: 'circuit', name: 'Bayview Speedway Track 5 Reverse', laps: 12, lap: 12, position: 12, racers: 12, lapTime: 599.99, reverse: true } });
    const rev = Object.assign({}, base, { gear: -1, speed: 3, rpm: 900 });
    // a lap to race against: a circle, braking with the handbrake too at points 40 to 55
    const pts = Array.from({ length: 150 }, (_, i) => { const a = (i * 3) / 70; const br = i >= 40 && i <= 55; return [70 * Math.cos(a), 70 * Math.sin(a), i * 0.1, br ? 1 : 0, br ? 95 : 248, br ? 0 : 100, br ? 100 : 0, br ? 100 : 0]; });
    const on = (i) => ({ pts, i, f: 0.5, step: 3, speed: 69 });
    const states = [
      ['ok', { status: 'ok', delta: -0.42, best: 81.2, tag: 'best', mode: 'best', on: on(46) }],
      ['ok-big', { status: 'ok', delta: 12.345, best: 599.99, tag: 'picked lap', mode: 'pick', on: on(30) }],
      ['flash', { status: 'ok', delta: -10.5, flash: { time: 599.99, best: -10.55, saved: true, replaced: true, tag: 'best' }, on: on(46) }],
      ['flash-note', { status: 'idle', flash: { note: 'lap not counted: shorter than a full lap here' } }],
      ['learning', { status: 'learning', mode: 'newest', time: 12 }],
      ['off', { status: 'off', mode: 'best' }],
      ['idle', { status: 'idle' }],
    ];
    const D = window.SLPTuningUtils_NFSU2Delta;
    const keepRead = D && D.read;
    const keepMsg = ctx.message; const keepHist = ctx.history; const keepStyle = state.style;
    const W = PART_WIDTH, PAD = 30;
    const now = performance.now();
    ctx.history = Array.from({ length: 240 }, (_, i) => ({ time: now - 8000 + i * 33, speed: 120 + 80 * Math.sin(i / 20), r: 0.5 + 0.4 * Math.sin(i / 13), t: i % 60 < 40 ? 1 : 0, b: i % 60 >= 45 ? 0.8 : 0 }));
    const out = [];
    // with 'nfsu2-blackbox-dev-text-all' '1': every part's words too, not only the problems
    let every = false; try { every = settingsStorage.getItem('nfsu2-blackbox-dev-text-all') === '1'; } catch (_) { /* no */ }
    const cells = [];
    ctx.WIDGETS.forEach(([id]) => {
      const styles = ctx.STYLES[id]?.length ? ctx.STYLES[id] : [{ id: '', label: '', height: ctx.heightOf(id) }];
      styles.forEach((style) => cells.push({ id, look: style.id, h: style.height }));
    });
    for (const [mname, M] of [['normal', base], ['extreme', big], ['reverse', rev]]) {
      for (const [sname, st] of states) {
        if (D) D.read = () => st;
        ctx.message = M;
        for (const c of cells) {
          const cv = document.createElement('canvas');
          cv.width = W * 2; cv.height = (c.h + 2 * PAD) * 2;
          const g = ctx.g = cv.getContext('2d');
          g.setTransform(2, 0, 0, 2, 0, PAD * 2);
          const boxes = [];
          const fill = g.fillText.bind(g);
          g.fillText = (t, x, y, mw) => {
            const str = String(t);
            if (str.trim()) {
              const mt = g.measureText(str);
              let w = mt.width; if (mw && w > mw) w = mw;
              const a = g.textAlign;
              const x0 = a === 'right' || a === 'end' ? x - w : a === 'center' ? x - w / 2 : x;
              boxes.push({ t: str, x0, x1: x0 + w, y0: y - mt.actualBoundingBoxAscent, y1: y + mt.actualBoundingBoxDescent });
            }
            fill(t, x, y, mw);
          };
          state.style = Object.assign({}, keepStyle, c.look ? { [c.id]: c.look } : {});
          try { ctx.drawPart(c.id, M, W); } catch (e) { out.push({ id: c.id, look: c.look, m: mname, s: sname, error: String(e) }); continue; }
          // the same word drawn twice in one place (an edge, then the fill) is one word
          const uniq = boxes.filter((b, k) => !boxes.slice(0, k).some((o) => o.t === b.t && Math.abs(o.x0 - b.x0) < 0.5 && Math.abs(o.y0 - b.y0) < 0.5));
          const bad = [];
          uniq.forEach((b) => { if (b.x0 < -0.5 || b.x1 > W + 0.5 || b.y0 < -0.5 || b.y1 > c.h + 0.5) bad.push(`outside: "${b.t}" [${Math.round(b.x0)},${Math.round(b.y0)} → ${Math.round(b.x1)},${Math.round(b.y1)}] of ${W}×${c.h}`); });
          for (let a = 0; a < uniq.length; a++) for (let b = a + 1; b < uniq.length; b++) {
            const p = uniq[a], q = uniq[b];
            const ix = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), iy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
            if (ix > 1 && iy > 1) bad.push(`overlap: "${p.t}" × "${q.t}" (${Math.round(ix)}×${Math.round(iy)})`);
          }
          if (bad.length || every) out.push({ id: c.id, look: c.look, m: mname, s: sname, bad, words: every ? uniq.map((b) => b.t) : undefined });
        }
      }
    }
    if (D) D.read = keepRead;
    ctx.g = ctx.mainG; state.style = keepStyle; ctx.message = keepMsg; ctx.history = keepHist;
    document.documentElement.setAttribute('data-bx-text', JSON.stringify(out));
  });

  window.addEventListener('nfsu2-blackbox-dev-stats', () => {
    if (!devOn()) return;
    document.documentElement.setAttribute('data-bx-stats', JSON.stringify({ draws: loop.stats.draws, ms: Math.round(loop.stats.ms), open: state.open, looping: loop.stats.looping, fitTimer: fitHint.running(), pieces: ctx.pieces.size, inPage: Boolean(ctx.box.isConnected || ctx.free.isConnected), history: ctx.history.length }));
  });
}
