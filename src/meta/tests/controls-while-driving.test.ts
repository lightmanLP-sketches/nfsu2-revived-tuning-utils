// The keys reach the game through the page and the browser. What holds up either of them leaves the
// car with the last keys pressed: these are the two things that did (REG-90021, REG-90022).
import assert from 'node:assert/strict';
import test from 'node:test';
import { DrivingGate, drivingGate } from '@nfsu2/common/async/DrivingGate';
import { SettingsStorage, settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import type { SettingsBackend, Values } from '@nfsu2/common/storage/backends';
import { inkBounds } from '@nfsu2/live/ink-bounds';
import { FreeLayout } from '@nfsu2/live/free-layout';
import { returnKeyboardToGame } from '@nfsu2/common/ui/keyboard-return';
import { RoamStore } from '@nfsu2/delta/roam/RoamStore';

const DRIVING = { car: true, speed: 40, state: {} };
const STANDING = { car: true, speed: 0, state: {} };

class MemoryBackend implements SettingsBackend {
  readonly stored = new Map<string, string>();
  readonly writes: string[] = [];

  async load(keys: readonly string[]): Promise<Values> {
    return Object.fromEntries(keys.flatMap((key) => (this.stored.has(key) ? [[key, this.stored.get(key)!]] : [])));
  }

  async loadAll(prefix: string): Promise<Values> {
    return Object.fromEntries([...this.stored].filter(([key]) => key.startsWith(prefix)));
  }

  async write(key: string, value: string | null): Promise<void> {
    this.writes.push(key);
    if (value === null) this.stored.delete(key);
    else this.stored.set(key, value);
  }

  watch(): void { /* one tab */ }
}

/** A gate with its own clock. */
function clocked(): { gate: DrivingGate; pass: (ms: number) => void } {
  let time = 0;
  return { gate: new DrivingGate(() => time), pass: (ms) => { time += ms; } };
}

async function opened(gate: DrivingGate): Promise<{ storage: SettingsStorage; backend: MemoryBackend }> {
  const backend = new MemoryBackend();
  const storage = new SettingsStorage(gate);
  await storage.open([], backend, null);
  return { storage, backend };
}

const turn = (): Promise<void> => new Promise((resolve) => { setTimeout(resolve, 0); });

test('a car is driven until it has stood for a while; menus, pauses and replays do not count', () => {
  const { gate, pass } = clocked();
  assert.equal(gate.isDriving, false, 'nothing said by the game yet');
  gate.take(DRIVING);
  assert.equal(gate.isDriving, true);
  pass(1000);
  gate.take(STANDING);
  assert.equal(gate.isDriving, true, 'a spin or a wall is no stop');
  pass(4000);
  gate.take(STANDING);
  assert.equal(gate.isDriving, false);
  gate.take({ ...STANDING, state: { countdown: true } });
  assert.equal(gate.isDriving, true, 'on the grid the keys are held for the start');
  pass(5000);
  for (const state of [{ paused: true }, { replay: true }]) gate.take({ ...DRIVING, state });
  gate.take({ ...DRIVING, car: false });
  assert.equal(gate.isDriving, false);
});

test('no record reaches the host while the car is driven, and every one can be read meanwhile', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { gate, pass } = clocked();
  const { storage, backend } = await opened(gate);
  await storage.writeRecord('record:old', 'before');
  backend.writes.length = 0;

  gate.take(DRIVING);
  void storage.writeRecord('record:new', 'first');
  void storage.writeRecord('record:new', 'second');
  void storage.removeRecord('record:old');
  storage.setItemAtRest('stamp', 'today');
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(backend.writes, [], 'nothing is stored');
  assert.equal(await storage.readRecord('record:new'), 'second');
  assert.equal(await storage.readRecord('record:old'), null);
  assert.deepEqual(await storage.readRecords('record:'), { 'record:new': 'second' });
  assert.equal(storage.getItem('stamp'), 'today');

  pass(2000);
  await storage.settled();
  assert.deepEqual(backend.writes, ['record:new', 'record:old', 'stamp'], 'one write for each name');
  assert.deepEqual([...backend.stored], [['record:new', 'second'], ['stamp', 'today']]);
  pass(5000);
  context.mock.timers.tick(5000);
});

test('waiting records are stored by themselves once the car stands', async (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const { gate, pass } = clocked();
  const { storage, backend } = await opened(gate);
  gate.take(DRIVING);
  await storage.writeRecord('record:lap', '1'); // whoever waits for it does not wait for the car
  pass(4000);
  gate.take(DRIVING);
  pass(100);
  context.mock.timers.tick(5000);
  assert.deepEqual(backend.writes, [], 'still driving');
  pass(5000);
  context.mock.timers.tick(5000);
  context.mock.timers.reset();
  await turn();
  assert.deepEqual(backend.writes, ['record:lap']);
});

test('leaving the page stores what still waits, without waiting for one write to end', async () => {
  const { gate } = clocked();
  const { storage, backend } = await opened(gate);
  const started: string[] = [];
  backend.write = (key) => { started.push(key); return new Promise(() => { /* the page is gone before the host answers */ }); };
  gate.take(DRIVING);
  void storage.writeRecord('record:a', '1');
  void storage.writeRecord('record:b', '2');
  gate.leave();
  assert.deepEqual(started, ['record:a', 'record:b']);
});

test('clearing drops what waits; a setting of the driver is stored at once', async () => {
  const { gate } = clocked();
  const { storage, backend } = await opened(gate);
  gate.take(DRIVING);
  void storage.writeRecord('record:a', '1');
  await storage.clearRecords('record:');
  storage.setItemAtRest('look', 'old');
  storage.setItem('look', 'new');
  await turn();
  assert.deepEqual([...backend.stored], [['look', 'new']]);
  gate.leave();
  await turn();
  assert.deepEqual([...backend.stored], [['look', 'new']], 'neither comes back');
});

test('a free roam time kept on the last metres before the page closes is not lost', async () => {
  const backend = new MemoryBackend();
  await settingsStorage.open([], backend, null);
  const store = new RoamStore(true);
  await turn();
  drivingGate.take(DRIVING);
  store.keep('1', '240SX', '0,0+', '10,0+', { time: 9, length: 300, when: 1, points: [[0, 0, 0], [300, 0, 9]] });
  assert.equal(backend.writes.length, 0);
  drivingGate.leave();
  assert.equal(backend.writes.length, 1);
  await settingsStorage.open([], null, null);
});

test('the box around a drawing', () => {
  const drawing = (width: number, height: number, ink: Array<[number, number]>): ImageData => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (const [x, y] of ink) data[(y * width + x) * 4 + 3] = 255;
    return { data, width, height } as ImageData;
  };
  assert.equal(inkBounds(drawing(8, 6, [])), null);
  assert.deepEqual(inkBounds(drawing(8, 6, [[2, 1]])), { left: 2, top: 1, right: 3, bottom: 2 });
  assert.deepEqual(inkBounds(drawing(8, 6, [[7, 3], [1, 5]])), { left: 1, top: 3, right: 8, bottom: 6 });
});

test('measuring a floating part never asks the graphics card for the pixels of a canvas on the screen', () => {
  const { window: previousWindow, document: previousDocument } = globalThis as any;
  const contexts: unknown[] = [];
  const gauge = {
    width: 100, height: 40, style: {},
    getContext: (_kind: string, options: unknown) => {
      contexts.push(options);
      const data = new Uint8ClampedArray(100 * 40 * 4);
      data[(20 * 100 + 50) * 4 + 3] = 255;
      return { getImageData: () => ({ data, width: 100, height: 40 }) };
    },
  };
  (globalThis as any).window = { devicePixelRatio: 1, innerWidth: 1000, innerHeight: 800 };
  (globalThis as any).document = { hidden: false, querySelector: () => null, createElement: () => gauge };
  try {
    const onScreen = {
      width: 100, height: 40, style: {}, clientWidth: 100, clientHeight: 40,
      getContext: () => assert.fail('the canvas on the screen is only drawn on, by paint()'),
    };
    const painted: unknown[] = [];
    const style = { left: '0', top: '0', setProperty() {} };
    const ctx: any = {
      pieces: new Map([['dial', { el: { style, offsetWidth: 100, offsetHeight: 40, remove() {} }, cv: onScreen, crop: null, key: '', looks: 0, lookedAt: 0 }]]),
      catalog: { minimalWidthOf: () => 100 },
      state: { wscale: {}, minimal: {}, outline: 'normal', borderless: false, bare: false, pos: { dial: { x: 10, y: 10 } } },
      theme: () => 'ug', styleOf: () => '', heightOf: () => 40, FULL: new Set(),
      box: { getBoundingClientRect: () => ({ left: 0, top: 0 }), isConnected: false },
      paint: (canvas: unknown) => { painted.push(canvas); return false; },
    };
    new FreeLayout(ctx).drawPieces(['dial']);
    assert.deepEqual(painted, [onScreen, gauge], 'drawn once for the driver and once to be measured');
    assert.deepEqual(contexts, [{ willReadFrequently: true }], 'the one measured stays in main memory');
    assert.deepEqual(ctx.pieces.get('dial').crop, { x: 45, y: 15, w: 21, h: 21 });
  } finally {
    (globalThis as any).window = previousWindow;
    (globalThis as any).document = previousDocument;
  }
});

test('the keyboard goes back to what had it when a control of ours lets go of it', async () => {
  const { Element: previousElement, HTMLElement: previousHtmlElement } = globalThis as any;
  class FakeElement {
    isConnected = true;
    focused = 0;
    constructor(private readonly isOurs: boolean) {}
    closest(): FakeElement | null { return this.isOurs ? this : null; }
    focus(): void { this.focused++; }
  }
  (globalThis as any).Element = FakeElement;
  (globalThis as any).HTMLElement = FakeElement;
  try {
    const listeners: Record<string, (event: unknown) => void> = {};
    const body = new FakeElement(false);
    const page: any = { body, activeElement: body, addEventListener: (type: string, listener: (event: unknown) => void) => { listeners[type] = listener; } };
    returnKeyboardToGame(page);
    const game = new FakeElement(false);
    const checkbox = new FakeElement(true);
    listeners.focusin({ target: game });
    listeners.focusout({ target: game, relatedTarget: checkbox });
    listeners.focusin({ target: checkbox });
    listeners.focusout({ target: checkbox, relatedTarget: null });
    await turn();
    assert.equal(game.focused, 1);

    page.activeElement = new FakeElement(true);
    listeners.focusout({ target: checkbox, relatedTarget: null });
    await turn();
    assert.equal(game.focused, 1, 'another control has it by now');

    page.activeElement = body;
    listeners.focusout({ target: game, relatedTarget: null });
    listeners.focusout({ target: checkbox, relatedTarget: null });
    await turn();
    assert.equal(game.focused, 1, 'the game had let go of it by itself');
  } finally {
    (globalThis as any).Element = previousElement;
    (globalThis as any).HTMLElement = previousHtmlElement;
  }
});
