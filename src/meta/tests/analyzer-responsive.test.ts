// The page stays usable while the analyzer works (ISSUE-0018, REG-90020): long work asks for a
// pause every few milliseconds, no file is read in one go to find out what it is, and what stands
// still in the replay is painted once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareFirstScreen } from '@nfsu2/analyzer/ui/first-screen';
import { GAME_MAPS } from '@nfsu2/analyzer/replay/game-tracks-data';
import { GameTrack, gameTrack } from '@nfsu2/analyzer/replay/game-tracks';
import test from 'node:test';
import { jsonInSlices } from '@nfsu2/common/async/jsonInSlices';
import { csvHeader, isRaceSheet, parseCsvTable, readZipIfCompressed, telemetryRecorderCsvAdapter, writeZip } from '@nfsu2/common/telemetry/compat/index';
import type { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';
import { makeRun, makeRunInSlices } from '@nfsu2/analyzer/parse';
import { StillLayer } from '@nfsu2/analyzer/display/still-layer';
import type { StoredRun } from '@nfsu2/analyzer/model';

/** Longest stretch without a question for a pause, on a machine many times slower than the ones it is for. */
const LONGEST_MS = 60;

/** Notes how long the work went on between two questions for a pause. */
function watched() {
  let last = performance.now();
  const stretches: number[] = [];
  const pause = async (): Promise<void> => {
    stretches.push(performance.now() - last);
    await new Promise((resolve) => setImmediate(resolve));
    last = performance.now();
  };
  return { pause, work: { checkpoint: pause } as unknown as CooperativeWork, stretches };
}

const TEXT = readFileSync('dataset/tests/telemetry.csv', 'utf8');
const stored = (text: string): StoredRun => ({ id: 'a', name: 'take', text }) as StoredRun;

test('the first line tells a race sheet from a recording: the rest is not read', () => {
  const [header] = TEXT.split('\n');
  const rows = 'x'.repeat(5_000_000);
  const started = performance.now();
  assert.equal(isRaceSheet(header + '\n' + rows), false);
  assert.ok(performance.now() - started < 20, 'took ' + (performance.now() - started) + ' ms');
  for (const text of ['\uFEFFa,"b,c", d \r\n1,2,3', '\n\n a,b\n1,2', 'a', ''])
    assert.deepEqual(csvHeader(text), parseCsvTable(text).header, JSON.stringify(text));
});

test('a take is read in short stretches and comes out the same', async () => {
  const { pause, stretches } = watched();
  const long = [TEXT.trimEnd(), ...Array.from({ length: 5 }, () => TEXT.trimEnd().split('\n').slice(1).join('\n'))].join('\n') + '\n';
  const sliced = await makeRunInSlices(stored(long), pause);
  const whole = makeRun(stored(long));
  assert.equal(sliced.n, whole.n);
  assert.deepEqual(sliced.d, whole.d);
  assert.deepEqual(Object.keys(sliced.c), Object.keys(whole.c));
  for (const name of Object.keys(whole.c)) assert.deepEqual([...(sliced.c[name] ?? [])], [...(whole.c[name] ?? [])], name);
  assert.ok(stretches.length > 100);
  assert.ok(Math.max(...stretches) < LONGEST_MS, 'worked for ' + Math.max(...stretches) + ' ms');
});

test('a compressed take is read in short stretches and holds what was written', async () => {
  const take = telemetryRecorderCsvAdapter.read(TEXT);
  for (const version of [3, 4]) {
    const { work, stretches } = watched();
    const back = await readZipIfCompressed(writeZip(take, version), work);
    assert.ok(back);
    assert.equal(telemetryRecorderCsvAdapter.write(back, 'csv'), telemetryRecorderCsvAdapter.write(take, 'csv'), 'version ' + version);
    assert.ok(stretches.length > 10);
  }
  assert.equal(await readZipIfCompressed(new TextEncoder().encode('no zip')), null);
});

test('a record becomes the same JSON in pieces', async () => {
  const { work } = watched();
  const long = ('a "quoted" line\r\n\\ é 😀' + '\u2028').repeat(40_000);
  const record = { id: 'x', text: long, notes: '', trim: null, excl: [1, 2], nothing: undefined, setup: { a: 'b' } };
  assert.deepEqual(JSON.parse(await jsonInSlices(record, work)), JSON.parse(JSON.stringify(record)));
  assert.equal(await jsonInSlices({}, work), '{}');
});

test('a still layer is painted once, and again when something it shows changes', () => {
  const calls: string[] = [];
  const surface = (name: string, a = 2): CanvasRenderingContext2D => ({
    getTransform: () => ({ a, b: 0, c: 0, d: a, e: 0, f: 0 }), save() {}, restore() {}, setTransform() {}, clearRect() {},
    drawImage: () => calls.push(name + ' copied'),
  }) as unknown as CanvasRenderingContext2D;
  const holder = globalThis as unknown as { document?: unknown };
  const before = holder.document;
  holder.document = { createElement: () => ({ width: 0, height: 0, getContext: () => surface('own') }) };
  try {
    const layer = new StillLayer();
    const band = {};
    const draw = (shows: unknown[], g = surface('screen'), width = 100): void => layer.draw(g, [0, 0, width, 50], shows, () => calls.push('painted'));
    draw([1, band]);
    draw([1, band]);
    assert.deepEqual(calls.splice(0), ['painted', 'screen copied', 'screen copied']);
    draw([2, band]);
    draw([2, {}]);
    draw([2, {}], surface('screen', 1));
    assert.equal(calls.filter((call) => call === 'painted').length, 3);
    calls.length = 0;
    draw([2], { ...surface('screen'), getTransform: () => ({ a: 1, b: 1, c: -1, d: 1, e: 0, f: 0 }) } as unknown as CanvasRenderingContext2D);
    assert.deepEqual(calls, ['painted'], 'on a turned surface it is painted straight away');
  } finally {
    holder.document = before;
  }
});

test('what the first screen needs is worked out a part at a time, and not for a window that was closed', async () => {
  const done: string[] = [];
  let pauses = 0;
  let isTorn = false;
  const part = (name: string) => () => done.push(name);
  const deps = {
    breathe: async () => { pauses++; },
    isTorn: () => isTorn,
    tracks: () => [4062],
    parts: () => [part('stats'), part('corners')],
    *road() { done.push('road 1'); yield; done.push('road 2'); yield; },
  };
  await prepareFirstScreen(deps);
  assert.deepEqual(done, ['stats', 'corners', 'road 1', 'road 2']);
  assert.ok(pauses > 20, 'the roads of a map come one by one');
  assert.ok(gameTrack(4062)?.sides(-1551.4, 1170, null, 0, 1), 'and are complete');

  done.length = 0;
  deps.breathe = async () => { isTorn = true; };
  await prepareFirstScreen(deps);
  assert.deepEqual(done, ['stats'], 'nothing more after the window closed');
});

test('a track read in steps has the same roads as one read at once', () => {
  const map = GAME_MAPS.find(({ tracks }) => tracks.includes(4062))!;
  const steps = GameTrack.inSteps(map, 4062);
  let step = steps.next();
  while (!step.done) step = steps.next();
  assert.deepEqual(step.value, new GameTrack(map, 4062));
});
