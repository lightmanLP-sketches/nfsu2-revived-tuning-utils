// Live telemetry catalog/store and startup wiring: the overlay is a separate module,
// outside Blackbox; Blackbox only shows its Live button when that module is present.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createCatalog, SPEEDO } from '@nfsu2/live/catalog';
import type { DeltaSnapshot } from '@nfsu2/live/types';
import { shouldShowLiveOverlay } from '@nfsu2/live/driving-visibility';
import { loadState } from '@nfsu2/live/store';
import { upgradeLiveSettings } from '@nfsu2/live/compat/LiveSettingsCompat';
import { PART_WIDTH, layOutStack } from '@nfsu2/live/stack-layout';
import { TelemetryFrame } from '@nfsu2/live/overlay/TelemetryFrame';
import { commonApi, deltaAvailable, publishService } from '@nfsu2/common/page-api';
import { createLoop } from '@nfsu2/live/loop';
import { OverlayPainter } from '@nfsu2/live/paint';
import { FreeLayout } from '@nfsu2/live/free-layout';
import { widgetShowList } from '@nfsu2/live/widget-selection';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';

test('live overlay catalog lists parts, looks and presets', () => {
  const catalog = createCatalog();
  assert.deepEqual(catalog.WIDGETS.map((w) => w[0]), ['delta', 'dial', 'speed', 'rpm', 'pedals', 'boost', 'tyres', 'g', 'race', 'graph']);
  assert.deepEqual(SPEEDO, ['dial', 'speed', 'rpm', 'boost']);
  assert.equal(catalog.STYLES.dial.length, 3);
  assert.equal(catalog.STYLES.boost.length, 3);
  assert.equal(catalog.hasLook('delta', 'compact'), true);
  assert.deepEqual(catalog.PRESETS.Minimal, ['dial']);
  assert.ok(catalog.PRESETS.Racing.includes('delta'));
  assert.ok(!catalog.PRESETS.Everything.includes('speed'));
});

test('live overlay has no shared-scope parts tree and uses real OOP modules', () => {
  assert.equal(existsSync('src/live/parts'), false, 'src/live/parts must be replaced by src/live/overlay components');
  assert.equal(existsSync('src/live/kit.ts'), false, 'the DrawingKit service locator must be gone');
});

test('live add-on legacy tuple styles are normalised and delta readiness includes sector flash', () => {
  const catalog = createCatalog(true, () => true);
  const added = catalog.registerAddon({
    id: 'legacy',
    name: 'Legacy part',
    height: 20,
    styles: [['a', 'A look', 20]],
    draw() {},
  });
  assert.ok(added);
  assert.deepEqual(catalog.STYLES.legacy, [{ id: 'a', label: 'A look', height: 20 }]);
  assert.equal(catalog.ready.delta({ status: 'roam' } as DeltaSnapshot), true);
});

test('live widgets keep delta and lap parts out of the live target', () => {
  const catalog = JSON.parse(readFileSync('src/live/targets/widget/widgets.json', 'utf8'));
  for (const id of ['delta', 'cue', 'race']) {
    assert.ok(!catalog.parts.some((part: any) => part.id === id), id + ' must not be a live widget part');
    assert.ok(!catalog.defaultShow.includes(id), id + ' must not be shown by default in a live widget');
  }
  const widgets = readFileSync('src/live/overlay/widgets/index.ts', 'utf8');
  assert.match(widgets, /__TARGET__ !== 'widget' && withDelta/);
  assert.match(widgets, /if \(__TARGET__ !== 'widget'\) widgets\.push\(new RaceWidget\(\)\)/);
  assert.match(readFileSync('src/live/index.ts', 'utf8'), /__TARGET__ !== 'widget' && !embedded/);
});

test('live without a delta service has no delta part or preset entry', () => {
  const catalog = createCatalog(false);
  assert.equal(catalog.WIDGETS.some((w) => w[0] === 'delta'), false);
  assert.equal(catalog.hasWidget('delta'), false);
  assert.equal('delta' in catalog.STYLES, false);
  for (const parts of Object.values(catalog.PRESETS)) assert.equal(parts.includes('delta'), false);
});

test('live overlay store validates values and keeps per-part layout', () => {
  try {
    const presets = { Minimal: ['dial'], Racing: ['delta', 'dial'], Everything: ['dial', 'delta'], 'No speedo': ['delta'] };
    settingsStorage.setItem('nfsu2-blackbox-live', JSON.stringify({
      v: 4, open: 'yes', w: -4, opacity: 0.01, backing: 2, columns: 9, fps: 'bad step', outline: 'x!', language: 'xx',
      show: ['dial', '../bad'], pos: { dial: { x: 10, y: 20 }, '../bad': { x: 1, y: 2 } },
      wscale: { dial: 1.5, '../bad': 5 }, minimal: { dial: false, tyres: true, '../bad': true, g: 'yes' }, style: { dial: 'clean' },
    }));
    const { state, save } = loadState(presets);
    assert.equal(state.open, false);
    assert.equal(state.w, 260);
    assert.equal(state.opacity, 1);
    assert.equal(state.backing, 0.6);
    assert.equal(state.columns, 1);
    assert.equal(state.fps, 'game');
    assert.equal(state.outline, 'normal');
    assert.equal(state.language, 'auto');
    assert.deepEqual(state.show, ['dial']);
    assert.deepEqual(state.pos, { dial: { x: 10, y: 20 } });
    assert.deepEqual(state.wscale, { dial: 1.5 });
    assert.deepEqual(state.minimal, { dial: false, tyres: true }, 'minimal is a per-part boolean flag');
    assert.deepEqual(state.style, { dial: 'clean' });
    save();
    assert.match(settingsStorage.getItem('nfsu2-blackbox-live') || '', /"dial"/);
  } finally {
    settingsStorage.removeItem('nfsu2-blackbox-live');
  }
});

test('live overlay rpm zone settings override the dial yellow and red thresholds', () => {
  try {
    const presets = { Minimal: ['dial'], Racing: ['dial'], Everything: ['dial'], 'No speedo': ['dial'] };
    const defaults = loadState(presets).state;
    assert.equal(defaults.rpmComplementary, 0);
    settingsStorage.setItem('nfsu2-blackbox-live', JSON.stringify({ v: 3, rpmComplementary: 4000, rpmYellow: 5200, rpmRed: 8600 }));
    const { state } = loadState(presets);
    assert.equal(state.rpmComplementary, 4000);
    assert.equal(state.rpmYellow, 5200);
    assert.equal(state.rpmRed, 8600);
    settingsStorage.setItem('nfsu2-blackbox-live', JSON.stringify({ v: 3, rpmComplementary: -5, rpmYellow: -5, rpmRed: 99999 }));
    const clamped = loadState(presets).state;
    assert.equal(clamped.rpmComplementary, 0);
    assert.equal(clamped.rpmYellow, 0);
    assert.equal(clamped.rpmRed, 0);
  } finally {
    settingsStorage.removeItem('nfsu2-blackbox-live');
  }
  const presets = { Minimal: ['dial'], Racing: ['dial'], Everything: ['dial'], 'No speedo': ['dial'] };
  settingsStorage.setItem('nfsu2-blackbox-live', JSON.stringify({ v: 3, rpmYellow: 5200, rpmRed: 8600 }));
  const state = loadState(presets).state;
  settingsStorage.removeItem('nfsu2-blackbox-live');
  const make = (rpm: number) => new TelemetryFrame({
    car: { rpm, rpmMax: 9000, gear: 3 },
    carInfo: null,
    nosSeen: 0,
    history: [],
    sectors: {} as any,
    delta: {} as any,
    settings: state,
    now: 0,
    arrangeUntil: 0,
  });
  assert.deepEqual(make(5100).revZones({ rpm: 5100, rpmMax: 9000 }), { yellow: 5200, red: 8600 });
  assert.equal(make(5100).revZone({ rpm: 5100, rpmMax: 9000 }), 0);
  assert.equal(make(6000).revZone({ rpm: 6000, rpmMax: 9000 }), 1);
  assert.equal(make(8700).revZone({ rpm: 8700, rpmMax: 9000 }), 2);
  const auto = make(5100);
  auto.settings = { ...state, rpmYellow: 0, rpmRed: 0 };
  assert.deepEqual(auto.revZones({ rpm: 5100, rpmMax: 9000 }), { yellow: 6750, red: 8460 });
  const read = (path: string) => readFileSync(path, 'utf8');
  assert.match(read('src/live/menu.ts'), /data-rpm-complementary/);
  assert.match(read('src/live/menu.ts'), /data-rpm-yellow/);
  assert.match(read('src/live/menu.ts'), /data-rpm-red/);
  assert.match(read('src/live/controls.ts'), /querySelector\('\[data-rpm-complementary\]'\)/);
  assert.match(read('src/live/controls.ts'), /querySelector\('\[data-rpm-yellow\]'\)/);
  assert.match(read('src/live/index.ts'), /'rpmComplementary' in el\.dataset/);
  assert.match(read('src/live/index.ts'), /'rpmYellow' in el\.dataset/);
  assert.match(read('src/live/menu.ts'), /data-a="rpmzones"[^>]*>Reset to default/);
  assert.match(read('src/live/index.ts'), /el\.dataset\.a === 'rpmzones'\) \{ state\.rpmComplementary = 0; state\.rpmYellow = 0; state\.rpmRed = 0; changed\(\); \}/);
  const dial = read('src/live/overlay/widgets/dial.ts');
  assert.match(dial, /if \(complementary > 0\) arc\(78, 0, complementary, 'rgba\(56,189,248,\.35\)', 10\);/);
  assert.match(dial, /const active = complementary > 0 && value <= complementary/);
  assert.match(dial, /\? '#38bdf8'/);
  assert.match(dial, /arc\(78, 0, value, active, 10\);/);
  assert.match(dial, /if \(complementary > 0\) arc\(0, complementary, 'rgba\(56,189,248,\.35\)', 12\);/);
  assert.match(dial, /arc\(0, value, active, 12\);/);
});

test('live telemetry lives outside Blackbox and Blackbox only borrows its Live button', () => {
  const start = readFileSync('src/blackbox/ui/start.ts', 'utf8');
  assert.doesNotMatch(start, /from ['"][^'"]*live/, 'Blackbox does not import the live module');
  assert.doesNotMatch(start, /installLive\(/, 'Blackbox does not install live telemetry');
  assert.ok(start.indexOf('installSettings()') >= 0 && start.indexOf('installOptions()') > start.indexOf('installSettings()'));
  assert.match(start, /options\.live === false/);
  assert.match(start, /elements\.liveButton\.remove\(\)/);
  assert.match(start, /classList\.add\('bx-no-live'\)/);
  assert.match(start, /SLPTuningUtils_NFSU2Live/);

  const main = readFileSync('src/live/index.ts', 'utf8');
  assert.match(main, /export function installLive/);
  assert.match(main, /window\.SLPTuningUtils_NFSU2Live/);
  assert.match(main, /panel\.classList\.remove\('bx-no-live'\)/);
  assert.match(main, /installBrakingPoint\(addonApi,/);
  assert.doesNotMatch(main, /from ['"][^'"]*blackbox/, 'live module has no Blackbox source imports');

  for (const target of ['src/blackbox/targets/extension/index.ts', 'src/blackbox/targets/script/index.ts', 'src/blackbox/targets/widget/index.ts']) {
    const text = readFileSync(target, 'utf8');
    assert.doesNotMatch(text, /from ['"][^'"]*live['"]/, `${target} does not bundle live telemetry`);
    assert.doesNotMatch(text, /installLive\(/, `${target} does not install live telemetry`);
  }
  for (const target of ['src/live/targets/extension/index.ts', 'src/live/targets/script/index.ts']) {
    const text = readFileSync(target, 'utf8');
    assert.match(text, /import \{ installLive \} from '\.\.\/\.\.\/index'/, `${target} installs the separate live module`);
    assert.match(text, /installLive\(/, `${target} installs live after startup`);
    assert.match(text, /HostBackend\(\)/, `${target} mounts its own host storage backend`);
  }
});

test('separate live worlds use the shared bridge and DOM presence markers', () => {
  const page = readFileSync('src/common/bridge/PageBridge.ts', 'utf8');
  assert.match(page, /document\.dispatchEvent\(new CustomEvent\(REQUEST_EVENT/);
  assert.match(page, /document\.addEventListener\(REQUEST_EVENT/);
  assert.match(page, /document\.dispatchEvent\(new CustomEvent\(RESPONSE_EVENT/);
  const feed = readFileSync('src/common/bridge/FeedBridge.ts', 'utf8');
  assert.match(feed, /document\.dispatchEvent\(new CustomEvent\(FEED_BUS_EVENT/);
  assert.match(feed, /if \(__TARGET__ === 'widget'\) \{\s+if \(typeof window[\s\S]*?window\.addEventListener\(this\.relayEvent/);
  assert.match(feed, /document\.addEventListener\(FEED_BUS_EVENT/);

  const live = readFileSync('src/live/index.ts', 'utf8');
  assert.match(live, /panel\.hasAttribute\('data-slp-common-ready'\)/);
  assert.match(live, /panel\.setAttribute\('data-slp-live', '1'\)/);
  assert.match(live, /panel\.setAttribute\('data-slp-live-locked', state\.locked \? '1' : '0'\)/);
  assert.match(live, /SLPTuningUtils_NFSU2LiveLock/);
  assert.match(live, /SLPTuningUtils_NFSU2LiveReady/);
  assert.match(live, /hasAttribute\('data-slp-blackbox'\)/);
  for (const target of ['src/blackbox/targets/extension/index.ts', 'src/blackbox/targets/script/index.ts']) {
    assert.match(readFileSync(target, 'utf8'), /setAttribute\('data-slp-blackbox', '1'\)/, `${target} marks Blackbox before async startup`);
  }
  // the two worlds share the settings window through the page
  assert.match(readFileSync('src/common/ui/settings-window.ts', 'utf8'), /document\.querySelector<HTMLElement>\(`#\$\{WINDOW_ID\}\[data-settings-window\]`\)/);
  assert.match(readFileSync('src/blackbox/settings/index.ts', 'utf8'), /data-slp-common-ready/);
  const start = readFileSync('src/blackbox/ui/start.ts', 'utf8');
  assert.match(start, /data-slp-live/);
  const options = readFileSync('src/blackbox/ui/options.ts', 'utf8');
  assert.match(options, /livePresent/);
  assert.match(options, /bx-hide-live/);
  assert.match(options, /data-part/);
  assert.match(readFileSync('src/common/ui/panel.css', 'utf8'), /\.bx-hide-live \.bx-livebtn/);
});

test('page bridge answers synchronous service calls', () => {
  const prevDoc = (globalThis as any).document;
  const prevWin = (globalThis as any).window;
  const prevEvent = (globalThis as any).CustomEvent;
  const listeners = new Map<string, Array<(event: any) => void>>();
  const doc = {
    addEventListener(type: string, fn: (event: any) => void) {
      listeners.set(type, [...(listeners.get(type) || []), fn]);
    },
    removeEventListener(type: string, fn: (event: any) => void) {
      listeners.set(type, (listeners.get(type) || []).filter((item) => item !== fn));
    },
    dispatchEvent(event: any) {
      for (const fn of [...(listeners.get(event.type) || [])]) fn(event);
      return true;
    },
    querySelector() { return null; },
  };
  class FakeEvent {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) { this.type = type; this.detail = init && init.detail; }
  }
  (globalThis as any).document = doc;
  (globalThis as any).window = {};
  (globalThis as any).CustomEvent = FakeEvent;
  try {
    assert.equal(deltaAvailable(), false);
    publishService('delta', { available: () => true });
    assert.equal(deltaAvailable(), true);
    let saved: any = null;
    publishService('common', {
      get: (p: any) => (p.key === 'hotkey' ? 'KeyY' : null),
      set: (p: any) => { saved = p; return true; },
    });
    const api = commonApi();
    assert.equal(api.get('hotkey'), 'KeyY');
    api.set('language', 'ru');
    assert.deepEqual(saved, { key: 'language', value: 'ru' });
  } finally {
    (globalThis as any).document = prevDoc;
    (globalThis as any).window = prevWin;
    (globalThis as any).CustomEvent = prevEvent;
  }
});


test('live overlay reversed layout option flips the order of parts', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  const store = read('src/live/store.ts');
  const menu = read('src/live/menu.ts');
  const controls = read('src/live/controls.ts');
  const index = read('src/live/index.ts');
  const paint = read('src/live/paint.ts');
  assert.match(store, /const booleanKeys = \['open', 'locked', 'noSpeedo', 'borderless', 'bare', 'free', 'reversed'\]/);
  assert.match(store, /free: false,\s+reversed: false/);
  assert.match(menu, /data-reversed> Reversed layout \(parts in reverse order\)/);
  assert.match(controls, /querySelector\('\[data-reversed\]'\) as HTMLInputElement\)\.checked = Boolean\(state\.reversed\)/);
  assert.match(index, /'reversed' in el\.dataset\) state\.reversed = el\.checked/);
  assert.match(paint, /return state\.reversed \? ids\.reverse\(\) : ids;/);
});

test('live loop sleeps while hidden or before the game sends a message', () => {
  const prevDoc = (globalThis as any).document;
  const prevRaf = (globalThis as any).requestAnimationFrame;
  const prevCancel = (globalThis as any).cancelAnimationFrame;
  const frames: Array<(now: number) => void> = [];
  let cancelled = 0;
  (globalThis as any).document = { hidden: false };
  (globalThis as any).requestAnimationFrame = (fn: (now: number) => void) => { frames.push(fn); return frames.length; };
  (globalThis as any).cancelAnimationFrame = () => { cancelled++; };
  try {
    const ctx: any = { state: { open: true, fps: 'game' }, message: null, dirty: true, draw: () => { ctx.drawn++; }, drawn: 0 };
    const loop = createLoop(ctx);
    loop.start();
    assert.equal(frames.length, 1);
    frames.shift()!(0);
    assert.equal(frames.length, 0, 'no reference frame before the first message must not keep a rAF alive');
    assert.equal(ctx.drawn, 0);
    ctx.message = { nfsu2: 'car' };
    loop.wake();
    frames.shift()!(16);
    assert.equal(ctx.drawn, 1);
    assert.equal(frames.length, 1, 'with a message the loop keeps running while open');
    (globalThis as any).document.hidden = true;
    frames.shift()!(32);
    assert.equal(frames.length, 0, 'a hidden tab must stop scheduling frames');
    loop.stop();
    assert.equal(cancelled, 0, 'after the frame stopped there is no pending frame to cancel');
  } finally {
    (globalThis as any).document = prevDoc;
    (globalThis as any).requestAnimationFrame = prevRaf;
    (globalThis as any).cancelAnimationFrame = prevCancel;
  }
});

test('live telemetry uses the shared bridge without per-frame theme and delta round trips', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  const live = read('src/live/index.ts');
  const runtime = read('src/live/runtime.ts');
  const controls = read('src/live/controls.ts');
  const deltaCache = read('src/live/overlay/DeltaSnapshotCache.ts');
  const page = read('src/common/bridge/PageBridge.ts');
  const feed = read('src/common/bridge/FeedBridge.ts');
  const delta = read('src/delta/DeltaRuntime.ts');
  assert.match(runtime, /this\.themeName = common \? common\.base\('live'\) : 'ug'/);
  assert.match(runtime, /theme = \(\): string => this\.themeName/);
  assert.match(controls, /ctx\.themeName = ctx\.common \? ctx\.common\.base\('live'\) : 'ug';/);
  assert.match(controls, /ctx\.deltaVersion = \(ctx\.deltaVersion \|\| 0\) \+ 1;/);
  assert.match(deltaCache, /this\.lastMessage === message && this\.lastVersion === version/);
  assert.match(page, /this\.request<number\[\]\[\]>\('delta', 'points', \{ route \}\)/);
  assert.match(page, /private cacheRoute\(/);
  assert.match(delta, /delete on\.pts/);
  assert.match(delta, /points: \(payload: DeltaRouteSelector\) =>/);
  assert.match(feed, /private liveListening\(\): boolean/);
  assert.match(feed, /if \(!this\.liveListening\(\)\) return;/);
});

test('live runs standalone without Blackbox with its own settings host and no delta', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  const live = read('src/live/index.ts');
  const standalone = read('src/live/standalone.ts');
  const menu = read('src/live/menu.ts');
  const feed = read('src/common/bridge/FeedBridge.ts');
  const delta = read('src/delta/DeltaRuntime.ts');
  const css = read('src/common/ui/panel.css');
  assert.match(live, /createStandaloneLiveHost/);
  const delay = Number(live.match(/STANDALONE_DELAY_MS = (\d+)/)?.[1]);
  assert.ok(delay >= 5000, 'standalone waits for a slowly starting Blackbox');
  assert.match(live, /STANDALONE_FEED_RELAY/);
  assert.match(live, /deltaAvailable/);
  assert.match(live, /createCatalog\(hasDelta,/);
  assert.match(live, /state\.show = state\.show\.filter\(\(id\) => id !== 'delta'\)/);
  assert.match(live, /if \(!state\.open\) setOpen\(true\);/);
  assert.doesNotMatch(live, /installDelta\(/, 'live does not install delta runtime itself');
  assert.match(standalone, /nfsu2-live-host/);
  assert.match(standalone, /bx-livebtn/);
  assert.match(standalone, /translate="no">Live</);
  assert.match(read('src/blackbox/ui/panel.ts'), /translate="no">Live</);
  assert.match(read('src/live/controls.ts'), /translate="no">Live</);
  assert.match(feed, /querySelector\('\[data-slp-live\]'\)/);
  assert.match(delta, /available: \(\) => true/);
  assert.match(css, /#nfsu2-live-host \{/);
  assert.match(css, /#nfsu2-live-host \{\s+position: fixed;\s+top: 12px;\s+left: 12px;\s+right: auto;/);
  assert.match(css, /#nfsu2-live-host \.bx-livegrp:hover \.bx-liveicons/);
  assert.match(css, /#nfsu2-live-host \.bx-livegrp\.bx-lv-open \.bx-liveicons/);
});


test('live overlay hides when the car feed is not in driving gameplay', () => {
  assert.equal(shouldShowLiveOverlay(null), true);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car' }), true);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', state: { driving: true, world: true } }), true);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', state: { driving: false, countdown: true, world: true } }), true);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', car: false, state: { world: true, driving: true } }), false);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', state: { menu: true, driving: true } }), false);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', state: { photo: true } }), false);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', state: { hudHidden: true } }), false);
  assert.equal(shouldShowLiveOverlay({ nfsu2: 'car', state: { world: false, driving: true } }), false);
  const css = readFileSync('src/common/ui/panel.css', 'utf8');
  assert.match(css, /#nfsu2-blackbox-live\.bxl-idle,\s+#nfsu2-blackbox-live-free\.bxl-idle,\s+#nfsu2-blackbox-live-free\.bxl-waiting \{ display: none !important; \}/);
  assert.match(css, /#nfsu2-blackbox\.bx-idle \{ display: none !important; \}/);
  assert.match(readFileSync('src/blackbox/ui/control.ts', 'utf8'), /shouldShowGameplayOverlay\(state\.latestMessage\)/);
  assert.match(readFileSync('src/blackbox/ui/control.ts', 'utf8'), /classList\.toggle\('bx-idle'/);
  assert.match(readFileSync('src/live/targets/widget/page.css', 'utf8'), /\.bxl-widget\.bxl-idle \{ display: none !important; \}/);
  assert.match(readFileSync('src/live/targets/widget/host.ts', 'utf8'), /state\.show = widgetShowList\(full, parts, known, settings\);/);
  const live = readFileSync('src/live/index.ts', 'utf8');
  assert.match(live, /shouldShowLiveOverlay\(m\)/);
  assert.match(live, /classList\.toggle\('bxl-idle', !visible\)/);
});


test('hidden overlay and turned-off parts are not painted', () => {
  const prevDoc = (globalThis as any).document;
  try {
    (globalThis as any).document = { hidden: false };
    let painted = 0;
    const painter = new OverlayPainter({
      catalog: { racesOnly: new Set(), ready: {} },
      state: { open: true, free: false, show: ['dial'], noSpeedo: false, columns: 1 },
      message: { nfsu2: 'car', state: { world: true, menu: true, driving: false } },
      dirty: true,
      box: { clientWidth: 280 },
      canvas: {},
      place() {},
      paint() { painted++; return false; },
    } as any);
    painter.draw();
    assert.equal(painted, 0, 'the hidden overlay is not painted');
    assert.equal((painter as any).ctx.dirty, false, 'the dirty flag is cleared while hidden');

  } finally {
    (globalThis as any).document = prevDoc;
  }
  const paint = readFileSync('src/live/paint.ts', 'utf8');
  const freeLayout = readFileSync('src/live/free-layout.ts', 'utf8');
  const css = readFileSync('src/common/ui/panel.css', 'utf8');
  assert.match(freeLayout, /grip\.className = 'bxl-grip';/);
  assert.match(freeLayout, /grip\.addEventListener\('pointermove'/);
  assert.match(css, /:root\[data-bx-live="ug"\] #nfsu2-blackbox-live \{ background: rgba\(4, 16, 15, var\(--bxl-backing\)\); \}/);
  assert.match(css, /#nfsu2-blackbox-live-free \.bxl-piece \{[^}]*box-sizing: border-box;[^}]*border: 0;[^}]*border-radius: 10px;[^}]*background-color: rgba\(4, 16, 15, var\(--bxl-backing, 0\.6\)\);[^}]*opacity: var\(--bxl-opacity, 1\);/);
  assert.match(css, /:root\[data-bx-live="ug"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border-radius: 10px;[^}]*background-color: rgba\(4, 16, 15, var\(--bxl-backing\)\);/);
  assert.doesNotMatch(css, /:root\[data-bx-live="ug"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border:/);
  assert.match(css, /:root\[data-bx-live="map"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border: 2px solid #d5e4f7;[^}]*border-radius: 24px;[^}]*background-color: rgba\(10, 11, 10, var\(--bxl-backing\)\);[^}]*box-shadow: 0 0 0 3px/);
  assert.match(css, /:root\[data-bx-live="min"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border: 0;[^}]*border-radius: 4px;[^}]*background-color: rgba\(10, 12, 16, calc\(var\(--bxl-backing\) \* var\(--bxl-backing\)\)\);[^}]*backdrop-filter: blur\(10px\);/);
  assert.match(css, /:root\[data-bx-live="retro"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border: 1px solid #ff3fd1;[^}]*border-radius: 6px;[^}]*background-color: rgba\(22, 9, 40, var\(--bxl-backing\)\);[^}]*box-shadow: 0 0 14px rgba\(255, 63, 209, 0\.45\), inset 0 0 18px rgba\(34, 230, 255, 0\.12\);/);
  assert.match(css, /:root\[data-bx-live="digi"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border: 1px solid rgba\(0, 229, 255, 0\.28\);[^}]*border-radius: 0;[^}]*background-color: rgba\(0, 0, 0, var\(--bxl-backing\)\);[^}]*box-shadow: 0 0 18px rgba\(0, 229, 255, 0\.12\);[^}]*background-image: linear-gradient\(#00e5ff, #00e5ff\)/);
  assert.match(css, /:root\[data-bx-live="claude"\] #nfsu2-blackbox-live-free \.bxl-piece \{[^}]*border: 1px solid #45423d;[^}]*border-radius: 14px;[^}]*background-color: rgba\(31, 30, 29, var\(--bxl-backing\)\);[^}]*box-shadow: 0 10px 30px rgba\(0, 0, 0, 0\.35\), inset 0 1px 0 rgba\(255, 255, 255, 0\.05\);/);
  assert.match(css, /#nfsu2-blackbox-live-free\.bxl-borderless \.bxl-piece \{[^}]*border: 0 !important;[^}]*box-shadow: none !important;[^}]*background: transparent !important;[^}]*backdrop-filter: none !important;/);
  assert.match(css, /:root\[data-bx-live\] #nfsu2-blackbox-live\.bxl-borderless \{[^}]*background: transparent !important;[^}]*border: 0 !important;[^}]*box-shadow: none !important;[^}]*backdrop-filter: none !important;/);
  assert.match(css, /#nfsu2-blackbox-live\.bxl-borderless \.bxl-grip,\s+#nfsu2-blackbox-live-free\.bxl-borderless \.bxl-grip \{ opacity: 0;/);
  assert.match(css, /#nfsu2-blackbox-live-free\.bxl-locked \.bxl-grip \{ display: none; \}/);
  assert.match(css, /#nfsu2-blackbox-live-free\.bxl-borderless \.bxl-piece:hover \.bxl-grip \{ opacity: 1; \}/);
  assert.match(paint, /if \(ctx\.embedded && ctx\.state\.backing > 0\)/, 'only a widget page, which has no frame, draws its background on the canvas');
  assert.match(paint, /const radius = frameRadius\(ctx\.theme\(\)\);/);
  const looks = readFileSync('src/live/looks.ts', 'utf8');
  assert.match(looks, /export const FRAME_RADIUS: Record<string, number> = \{ ug: 10, map: 24, min: 4, retro: 6, digi: 0, claude: 14 \};/);
  assert.match(paint, /!shouldShowLiveOverlay\(this\.ctx\.message\)/);
  assert.match(paint, /state\.show\.includes\(id\)/);
  assert.match(css, /#nfsu2-blackbox-live canvas \{ position: static; inset: auto; display: block; width: 100%; height: auto; cursor: move; \}/);
  assert.match(css, /#nfsu2-blackbox-live-free \.bxl-piece canvas \{ position: static; inset: auto; display: block; max-width: none; transform-origin: 0 0; cursor: inherit; \}/);
  assert.match(freeLayout, /if \(!ids\.includes\(id\)\) \{\s+piece\.el\.remove\(\);\s+this\.ctx\.pieces\.delete\(id\);/);
});

test('stacked paint clears the canvas and draws only the shown parts', () => {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  (globalThis as any).window = { devicePixelRatio: 1, innerWidth: 1000, innerHeight: 800 };
  (globalThis as any).document = { hidden: false };
  try {
    let cleared = 0;
    let transforms = 0;
    const drawn: string[] = [];
    const g: any = {
      setTransform() { transforms++; },
      clearRect() { cleared++; },
      save() {},
      restore() {},
      translate() {},
    };
    const canvas: any = { width: 0, height: 0, style: {}, getContext: () => g };
    const ctx: any = {
      catalog: {
        WIDGETS: [['dial', 'Dial', 196], ['boost', 'Boost', 32]],
        racesOnly: new Set(),
        ready: {},
        draw: (id: string) => { drawn.push(id); },
      },
      state: {
        open: true, free: false, show: ['dial'], noSpeedo: false, columns: 1,
        reversed: false, backing: 0, bare: false, outline: 'normal', wscale: {},
      },
      message: { nfsu2: 'car', rpm: 1000, gear: 1 },
      dirty: true,
      box: { clientWidth: 280 },
      canvas,
      g,
      mainG: g,
      place() {},
      C: { face: '#000', ring: '#000', track: '#000', fg: '#fff', soft: '#aaa', needle: '#fff', go: '#0f0' },
      theme: () => 'ug',
      styleOf: () => '',
      heightOf: () => 196,
      deltaVersion: 0,
      carInfo: null,
      nosSeen: 0,
      history: [],
      sectors: {},
      arrangeUntil: 0,
      FULL: new Set(),
    };
    const painter = new OverlayPainter(ctx, () => ({ status: 'roam' } as any));
    painter.draw();
    assert.deepEqual(drawn, ['dial']);
    assert.equal(cleared, 1);
    assert.ok(transforms > 0);

    ctx.state.columns = 2;
    ctx.dirty = true;
    painter.draw();
    assert.equal(painter.widthShare, 0.5, 'a single part in two columns keeps one column size, not the doubled window width');
    ctx.state.columns = 1;

    drawn.length = 0;
    cleared = 0;
    ctx.message = { nfsu2: 'car', state: { world: true, menu: true, driving: false } };
    ctx.dirty = true;
    painter.draw();
    assert.deepEqual(drawn, []);
    assert.equal(cleared, 0);
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
  }
});

test('free layout removes turned-off pieces and paints only remaining parts', () => {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  (globalThis as any).window = { devicePixelRatio: 1, innerWidth: 1000, innerHeight: 800 };
  (globalThis as any).document = { hidden: false, querySelector: () => null };
  try {
    const removed: string[] = [];
    const painted: string[] = [];
    const makePiece = (id: string) => ({
      el: { style: { setProperty() {} }, remove() { removed.push(id); } },
      cv: { style: {}, width: 280, height: 120, clientWidth: 280, clientHeight: 120 },
      crop: { x: 0, y: 0, w: 280, h: 120 },
      key: '280||normal|false|false|ug',
      looks: 0,
      lookedAt: 0,
    });
    const ctx: any = {
      pieces: new Map([['dial', makePiece('dial')], ['boost', makePiece('boost')]]),
      state: {
        w: 560, wscale: {}, outline: 'normal', backing: 0, borderless: false, bare: false,
        pos: { dial: { x: 10, y: 10 }, boost: { x: 10, y: 10 } },
      },
      theme: () => 'ug',
      styleOf: () => '',
      FULL: new Set(['dial']),
      box: { getBoundingClientRect: () => ({ left: 0, top: 0 }), isConnected: false },
      heightOf: () => 120,
      paint: (_canvas: unknown, ids: string[]) => { painted.push(...ids); return false; },
    };
    new FreeLayout(ctx).drawPieces(['dial']);
    assert.deepEqual(removed, ['boost']);
    assert.deepEqual(painted, ['dial']);
    assert.equal(ctx.pieces.has('boost'), false);
    assert.equal(ctx.pieces.has('dial'), true);
    assert.equal(ctx.pieces.get('dial').cv.style.width, '280px', 'free pieces use their own base width, not the stacked window width');
    assert.equal(ctx.pieces.get('dial').key.startsWith('280|'), true);
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
  }
});

test('free pieces use their minimal width unless switched off', () => {
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  (globalThis as any).window = { devicePixelRatio: 1, innerWidth: 1000, innerHeight: 800 };
  (globalThis as any).document = { hidden: false, querySelector: () => null };
  try {
    const painted: Array<{ width: number; partWidth?: number }> = [];
    const makePiece = () => ({
      el: { style: { setProperty() {} }, remove() {} },
      cv: { style: {}, width: 176, height: 86, clientWidth: 176, clientHeight: 86 },
      crop: { x: 0, y: 0, w: 176, h: 86 },
      key: '', looks: 0, lookedAt: 0,
    });
    const ctx: any = {
      pieces: new Map([['tyres', makePiece()]]),
      catalog: { minimalWidthOf: (id: string) => id === 'tyres' ? 176 : null },
      state: {
        w: 560, wscale: {}, minimal: {}, outline: 'normal', backing: 0, borderless: false, bare: false,
        pos: { tyres: { x: 0, y: 0 } },
      },
      theme: () => 'ug', styleOf: () => '', FULL: new Set(['tyres']),
      box: { getBoundingClientRect: () => ({ left: 0, top: 0 }), isConnected: false },
      heightOf: () => 86,
      paint: (_canvas: unknown, _ids: string[], _columns: number, width: number, partWidth?: number) => { painted.push({ width, partWidth }); return false; },
    };
    const layout = new FreeLayout(ctx);
    layout.drawPieces(['tyres']);
    assert.equal(ctx.pieces.get('tyres').cv.style.width, '176px');
    assert.deepEqual(painted.at(-1), { width: 176, partWidth: 176 });
    ctx.state.minimal = { tyres: false };
    layout.drawPieces(['tyres']);
    assert.equal(ctx.pieces.get('tyres').cv.style.width, '280px');
    assert.deepEqual(painted.at(-1), { width: 280, partWidth: 280 });
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
  }
});

test('full widget keeps an empty selection when every part is turned off', () => {
  assert.deepEqual(widgetShowList(true, [], ['dial', 'boost'], { show_dial: false, show_boost: false }), []);
  assert.deepEqual(widgetShowList(true, [], ['dial', 'boost'], {}), ['dial']);
  assert.deepEqual(widgetShowList(false, ['boost'], ['dial', 'boost'], { show_boost: false }), ['boost']);
  assert.deepEqual(widgetShowList(false, [], ['dial'], {}), ['dial']);
});

test('older overlay settings keep how dark the background was; See-through starts solid', () => {
  const upgraded = upgradeLiveSettings({ v: 3, alpha: 0.6, plate: 0.5, show: ['dial'] });
  assert.deepEqual(upgraded, { v: 4, backing: 0.8, opacity: 1, show: ['dial'] });
  assert.equal(upgradeLiveSettings({ v: 3, alpha: 0.6, plate: 0 }).backing, 0.6);
  assert.deepEqual(upgradeLiveSettings({ v: 4, backing: 0.3, opacity: 0.5 }), { v: 4, backing: 0.3, opacity: 0.5 }, 'current settings are left alone');
  assert.deepEqual(upgradeLiveSettings({ show: ['dial', 'rec'], lead: 3 }).show, ['delta', 'cue', 'dial'], 'the older steps still run first');
});

const part = (id: string, height: number, scale = 1) => ({ id, height, scale });

test('one column ignores the free layout sizes; two columns end level and keep them', () => {
  const parts = [part('dial', 190), part('pedals', 40), part('tyres', 80), part('g', 90), part('race', 35), part('graph', 95)];
  const stacked = layOutStack(parts.map((p) => ({ ...p, scale: 2 })), 1);
  assert.equal(stacked.width, PART_WIDTH);
  assert.ok(stacked.parts.every((p) => p.scale === 1 && p.x === 0));

  const wide = layOutStack(parts, 2);
  const ends = [0, PART_WIDTH].map((x) => Math.max(...wide.parts.filter((p) => p.x === x).map((p) => p.y + p.height)));
  assert.ok(Math.abs(ends[0] - ends[1]) <= 15, 'columns end at ' + ends.join(' and '));
  assert.equal(wide.parts.find((p) => p.id === 'dial')?.x, 0, 'the first part leads the left column');
});

test('in the wide layout a big part gets a wider column instead of stretching the others', () => {
  const wide = layOutStack([part('dial', 190, 2), part('tyres', 80), part('graph', 95, 0.5)], 2);
  assert.equal(wide.width, PART_WIDTH * 3);
  const dial = wide.parts.find((p) => p.id === 'dial')!;
  const others = wide.parts.filter((p) => p !== dial);
  assert.ok(others.every((p) => p.x >= PART_WIDTH * 2 && p.x + PART_WIDTH * p.scale <= wide.width));
  assert.deepEqual(wide.parts.map((p) => p.scale).sort(), [0.5, 1, 2]);
});

test('a single part in two columns keeps one column width; a custom part width is honoured', () => {
  const one = layOutStack([part('dial', 190)], 2);
  assert.equal(one.width, PART_WIDTH);
  const narrow = layOutStack([{ ...part('tyres', 86), width: 176 }], 1);
  assert.equal(narrow.width, 176);
  assert.equal(narrow.parts[0].width, 176);
});

test('content-heavy parts expose a minimal width and the graph offers a side-by-side look', () => {
  const catalog = createCatalog(true);
  assert.deepEqual(catalog.STYLES.graph.map((style) => style.id), ['all', 'pedals', 'speed', 'side']);
  assert.equal(catalog.STYLES.graph.find((style) => style.id === 'side')?.height, 81);
  assert.equal(catalog.minimalWidthOf('tyres'), 176);
  assert.equal(catalog.minimalWidthOf('g'), 220);
  assert.equal(catalog.minimalWidthOf('race'), 176);
  assert.equal(catalog.minimalWidthOf('dial'), null);
});

test('in free roam the delta shows for the time of a run just finished, and nothing meant for races does (ISSUE-0028)', () => {
  const { racesOnly, ready, WIDGETS } = createCatalog(true);
  racesOnly.add('cue');
  ready.cue = ({ status }) => status === 'ok';
  const shownWith = (delta: object): string[] => new OverlayPainter({
    catalog: { racesOnly, ready, WIDGETS: [...WIDGETS, ['cue', 'Braking point', 40]] },
    state: { show: ['delta', 'cue', 'dial'], reversed: false }, settings: null, arrangeUntil: -1, message: {}, deltaVersion: 0,
  } as any, () => delta as any).shownIds();
  assert.deepEqual(shownWith({ status: 'roam' }), ['dial']);
  assert.deepEqual(shownWith({ status: 'roam', flash: { time: 136.88, isSprint: true } }), ['delta', 'dial']);
  assert.deepEqual(shownWith({ status: 'ok' }), ['delta', 'dial', 'cue']);
});
