// Shared BLACKBOX settings store: defaults, migration, validation and wiring.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkStore, DEFAULTS, loadStore, STORE_KEY } from '../../blackbox/settings/store';
import { lapOk } from '../../blackbox/recorder/LapRecordGuard';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    key(i: number) { return [...data.keys()][i] ?? null; },
    getItem(k: string) { return data.has(k) ? data.get(k)! : null; },
    setItem(k: string, v: string) { data.set(k, String(v)); },
    removeItem(k: string) { data.delete(k); },
    clear() { data.clear(); },
  };
}

test('shared store migrates old recorder/live settings and validates values', () => {
  const previous = (globalThis as any).localStorage;
  try {
    const ls = memoryStorage({
      'nfsu2-blackbox-opts': JSON.stringify({ hotkey: 'KeyT', theme: 'min' }),
      'nfsu2-blackbox-live': JSON.stringify({ theme: 'retro', dTarget: 'newest', dSave: false }),
    });
    (globalThis as any).localStorage = ls;
    const { store, save } = loadStore();
    assert.equal(store.hotkey, 'KeyY');
    assert.equal(store.themeRec, 'min');
    assert.equal(store.themeLive, 'retro');
    assert.equal(store.dTarget, 'newest');
    assert.equal(store.dSave, false);
    assert.deepEqual(store.sec, {});
    assert.equal(store.saveKey, DEFAULTS.saveKey);
    save();
    assert.ok(ls.getItem(STORE_KEY));

    const bad = { hotkey: 'not a key', saveKey: 4, dTarget: 'nope', dSave: 'yes', customThemes: { 'good-id': { kind: 'nfsu2-blackbox-theme', name: 'Good', base: 'ug', colors: { background: '#000000', panel: '#111111', line: '#222222', text: '#ffffff', dim: '#cccccc', accent: '#b6f12a', accent2: '#3bd6e6', good: '#b6f12a', bad: '#ef4444', needle: '#ff8a1e' } }, 'bad id': {} }, extra: 1 } as any;
    checkStore(bad);
    assert.equal(bad.hotkey, DEFAULTS.hotkey);
    assert.equal(bad.saveKey, DEFAULTS.saveKey);
    assert.equal(bad.dTarget, DEFAULTS.dTarget);
    assert.equal(bad.dSave, DEFAULTS.dSave);
    assert.deepEqual(Object.keys(bad.customThemes), ['good-id']);
    assert.equal('extra' in bad, false);
  } finally {
    (globalThis as any).localStorage = previous;
  }
});

test('stored lap check accepts real laps and rejects malformed ones', () => {
  const lap: any = {
    id: 'run-1', time: 83.4, car: 2446188176, model: '240SX', race: 'Olympic Square|f', rk: 'circuit', run: 'r1',
    x0: 1, y0: 2, dir: [1, 0], pts: [[1, 2, 0, 0, 80], [3, 4, 1, 0, 70]], kind: 'lap',
  };
  assert.equal(lapOk(lap), true);
  assert.equal(lapOk({ ...lap, pts: [[1, 2]] }), false);
  assert.equal(lapOk({ ...lap, kind: 'ideal' }), false);
  assert.equal(lapOk({ ...lap, time: Infinity }), false);
  assert.equal(lapOk({ ...lap, id: 'bad id' }), false);
  assert.equal(lapOk({ ...lap, rkey: 'm1:4062:f', inv: true }), true);
  assert.equal(lapOk({ ...lap, rkey: 42 }), false);
  assert.equal(lapOk({ ...lap, inv: 'yes' }), false);
});

test('recorder startup installs shared settings before the options menu', () => {
  const start = readFileSync('src/blackbox/ui/start.ts', 'utf8');
  assert.ok(start.indexOf('installSettings()') >= 0);
  assert.ok(start.indexOf('installSettings()') < start.indexOf('installOptions()'));
  const options = readFileSync('src/blackbox/ui/options.ts', 'utf8');
  assert.match(options, /common\.mount\(\s*this\.menu/);
  const menu = readFileSync('src/blackbox/settings/menu.ts', 'utf8');
  assert.match(menu, /data-ca="reload"/);
  assert.match(readFileSync('src/blackbox/settings/keys.ts', 'utf8'), /key-hotkey/);
  assert.match(readFileSync('src/blackbox/settings/settings-file.ts', 'utf8'), /nfsu2-blackbox-settings/);
});
