// @ts-nocheck
// The overlay's own settings (what to show, looks, layout, where it sits), kept in
// the settings storage under STORE_KEY. The delta settings, keys and themes are in the shared
// settings (src/blackbox/settings).
import { settingsStorage } from '../common/storage/SettingsStorage';

export const STORE_KEY = 'nfsu2-blackbox-live';

// Settings may come from a file someone else made, or from an older release that kept them on
// the page: each value is checked, and anything odd goes back to how it came.
const PART = /^[a-z0-9-]{1,32}$/;
const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
function checkState(state, presets) {
  const base = { x: null, y: null, w: 260, alpha: 0.6, columns: 1, fps: 'game', outline: 'normal', plate: 0 };
  ['open', 'locked', 'noSpeedo', 'borderless', 'bare', 'free', 'reversed'].forEach((k) => { if (typeof state[k] !== 'boolean') state[k] = false; });
  if (typeof state.fitHint !== 'boolean') state.fitHint = true;
  ['x', 'y'].forEach((k) => { if (state[k] !== null && !num(state[k], -10000, 100000)) state[k] = null; });
  if (!num(state.w, 80, 2000)) state.w = base.w;
  if (!num(state.alpha, 0, 1)) state.alpha = base.alpha;
  if (state.columns !== 1 && state.columns !== 2) state.columns = 1;
  if (typeof state.fps !== 'string' || !/^[a-z0-9]{1,8}$/.test(state.fps)) state.fps = base.fps;
  if (typeof state.outline !== 'string' || !/^[a-z]{1,12}$/.test(state.outline)) state.outline = base.outline;
  if (!num(state.plate, 0, 1)) state.plate = 0;
  state.show = Array.isArray(state.show) ? state.show.filter((id) => typeof id === 'string' && PART.test(id)) : presets.Racing.slice();
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const pos = {};
  Object.entries(obj(state.pos)).forEach(([id, p]) => { if (PART.test(id) && p && num(p.x, -10000, 100000) && num(p.y, -10000, 100000)) pos[id] = { x: p.x, y: p.y }; });
  state.pos = pos;
  const ws = {};
  Object.entries(obj(state.wscale)).forEach(([id, v]) => { if (PART.test(id) && num(v, 0.1, 10)) ws[id] = v; });
  state.wscale = ws;
  const st = {};
  Object.entries(obj(state.style)).forEach(([id, v]) => { if (PART.test(id) && typeof v === 'string' && PART.test(v)) st[id] = v; });
  state.style = st;
  const sec = {};
  Object.entries(obj(state.sec)).forEach(([id, v]) => { if (PART.test(id)) sec[id] = Boolean(v); });
  state.sec = sec;
}

export function loadState(presets) {
  const state = { open: false, locked: false, x: null, y: null, w: 260, alpha: 0.6, columns: 1, fps: 'game', noSpeedo: false, v: 3, sec: { parts: true }, show: presets.Racing.slice(),
    borderless: false, bare: false, outline: 'normal', plate: 0, free: false, reversed: false, pos: {}, wscale: {}, style: {}, fitHint: true };
  try {
    const kept = JSON.parse(settingsStorage.getItem(STORE_KEY));
    if (kept) {
      // Settings saved before the delta and the braking point existed: switch them on once.
      if (!kept.v && kept.show) kept.show = ['delta', 'cue', ...kept.show];
      // Version 3: the theme, keys, runs and delta settings moved to the shared settings; 'game' refresh is the default.
      if ((kept.v || 0) < 3) { kept.fps = 'game'; ['theme', 'against', 'runKey', 'sizeCheck', 'dTarget', 'dPick', 'dSave', 'lead'].forEach((k) => delete kept[k]); if (kept.show) kept.show = kept.show.filter((id) => id !== 'rec'); }
      Object.assign(state, kept, { v: 3 });
    }
  } catch (_) { /* defaults */ }
  checkState(state, presets);
  // (Named "My presets" were removed in 3.0.1: the settings file in the recorder's menu
  // keeps the whole overlay setup. Presets saved before stay in nfsu2-blackbox-live-presets.)
  const save = () => { try { settingsStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) { /* session only */ } };
  // Another tab or window of the game saved its settings: take them (all but whether the
  // overlay is open here), so this copy never writes older ones back over them, the lock
  // above all. Answers whether anything was taken.
  const adopt = (text) => {
    try {
      const kept = JSON.parse(text);
      if (!kept || typeof kept !== 'object' || Array.isArray(kept)) return false;
      const next = Object.assign({}, state, kept, { open: state.open, v: 3 });
      checkState(next, presets);
      Object.assign(state, next);
      return true;
    } catch (_) { return false; }
  };
  return { state, save, adopt };
}
