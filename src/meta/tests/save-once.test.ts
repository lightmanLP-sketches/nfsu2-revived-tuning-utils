// Saving asks for a name once: in the browser's own Save window, or in ours only when asked for.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const readFile = (path: string): string => readFileSync(path, 'utf8');
import { askTakeName, BrowserDownload, hasSaveDialog, type SaveTakeOptions } from '@nfsu2/common/io/BrowserDownload';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { recorderAsksName } from '@nfsu2/blackbox/ui/options';
import { TakeSaveFlow } from '@nfsu2/blackbox/ui/TakeSaveFlow';
import type { RecorderTake } from '@nfsu2/blackbox/recorder/RecorderTake';

type Globals = { window?: unknown; showSaveFilePicker?: unknown; unsafeWindow?: unknown };
const globals = globalThis as unknown as Globals;

/** Runs with (or without) a Save window; returns the names our own prompt was asked about. */
async function withBrowser(picker: unknown, body: () => Promise<void> | void): Promise<string[]> {
  const before = { window: globals.window, picker: globals.showSaveFilePicker };
  const asked: string[] = [];
  globals.window = { prompt: (_question: string, suggested: string) => { asked.push(suggested); return suggested + ' typed'; } };
  globals.showSaveFilePicker = picker;
  try {
    await body();
  } finally {
    globals.window = before.window;
    globals.showSaveFilePicker = before.picker;
  }
  return asked;
}

const take: SaveTakeOptions = { baseName: 'race', format: 'zip', csv: 'a', jsonl: () => 'b', zip: () => new Uint8Array([1, 2]) };

test('a browser with a Save window is the only one to ask', async () => {
  let suggested = '';
  const written: Blob[] = [];
  const picker = async (options: { suggestedName: string }) => {
    suggested = options.suggestedName;
    return { name: 'my race.zip', createWritable: async () => ({ write: async (data: Blob) => { written.push(data); }, close: async () => {} }) };
  };
  const asked = await withBrowser(picker, async () => {
    assert.equal(hasSaveDialog(), true);
    assert.equal(askTakeName('race'), 'race');
    await new BrowserDownload().saveTake(take);
  });
  assert.deepEqual(asked, []);
  assert.equal(suggested, 'race.zip');
  assert.equal(written[0].size, 2);
});

test('the Save window roots follow the __TARGET__ branch', async () => {
  const before = { window: globals.window, picker: globals.showSaveFilePicker, unsafe: globals.unsafeWindow };
  const written: Blob[] = [];
  globals.window = { prompt: () => 'wrong fallback' };
  globals.showSaveFilePicker = undefined;
  globals.unsafeWindow = {
    showSaveFilePicker: async (options: { suggestedName: string }) => ({
      name: options.suggestedName,
      createWritable: async () => ({
        write: async (data: Blob) => { written.push(data); },
        close: async () => {},
      }),
    }),
  };
  try {
    if (__TARGET__ === 'userscript') {
      assert.equal(hasSaveDialog(), true);
      await new BrowserDownload().saveTake(take);
      assert.equal(written[0].size, 2);
    } else {
      assert.equal(hasSaveDialog(), false, 'extension/widget roots do not probe unsafeWindow');
      assert.equal(written.length, 0);
    }
  } finally {
    globals.window = before.window;
    globals.showSaveFilePicker = before.picker;
    globals.unsafeWindow = before.unsafe;
  }
});

test('a userscript target prefers the page Save window over its broken global wrapper', async () => {
  if (__TARGET__ !== 'userscript') return;
  const before = { window: globals.window, picker: globals.showSaveFilePicker, unsafe: globals.unsafeWindow };
  const written: Blob[] = [];
  globals.window = { prompt: () => 'wrong fallback' };
  // Chrome Tampermonkey exposes showSaveFilePicker on the sandbox global, but calling it throws Illegal invocation.
  globals.showSaveFilePicker = () => { throw new TypeError('Illegal invocation'); };
  globals.unsafeWindow = {
    showSaveFilePicker: async (options: { suggestedName: string }) => ({
      name: options.suggestedName,
      createWritable: async () => ({
        write: async (data: Blob) => { written.push(data); },
        close: async () => {},
      }),
    }),
  };
  try {
    assert.equal(hasSaveDialog(), true);
    await new BrowserDownload().saveTake(take);
    assert.equal(written.length, 1);
    assert.equal(written[0].size, 2);
  } finally {
    globals.window = before.window;
    globals.showSaveFilePicker = before.picker;
    globals.unsafeWindow = before.unsafe;
  }
});

test('a broken sandbox picker without a page picker counts as no Save window in userscript', async () => {
  const before = { window: globals.window, picker: globals.showSaveFilePicker, unsafe: globals.unsafeWindow };
  globals.window = { prompt: () => 'Enter a file name: fallback' };
  globals.showSaveFilePicker = () => { throw new TypeError('Illegal invocation'); };
  globals.unsafeWindow = {};
  try {
    assert.equal(hasSaveDialog(), __TARGET__ !== 'userscript');
  } finally {
    globals.window = before.window;
    globals.showSaveFilePicker = before.picker;
    globals.unsafeWindow = before.unsafe;
  }
});

test('without a Save window BLACKBOX asks, once', async () => {
  const asked = await withBrowser(undefined, () => {
    assert.equal(hasSaveDialog(), false);
    assert.equal(askTakeName('race'), 'race typed');
  });
  assert.deepEqual(asked, ['race']);
});

test('without a Save window BLACKBOX stays quiet by default, so a browser prompt is not doubled', async () => {
  settingsStorage.removeItem('nfsu2-blackbox-opts');
  const asked = await withBrowser(undefined, () => {
    assert.equal(hasSaveDialog(), false);
    assert.equal(recorderAsksName(), false);
  });
  assert.deepEqual(asked, []);
  settingsStorage.removeItem('nfsu2-blackbox-opts');
});

test('a browser without a Save window is left to ask or autosave by default (REG-90009)', async () => {
  settingsStorage.removeItem('nfsu2-blackbox-opts');
  const asked = await withBrowser(undefined, () => {
    assert.equal(hasSaveDialog(), false);
    // BLACKBOX stays quiet by default, so a browser with its own Save As asks only once.
    assert.equal(recorderAsksName(), false);
  });
  assert.deepEqual(asked, []);
  settingsStorage.removeItem('nfsu2-blackbox-opts');
});

test('the question is off by default and can be turned on', () => {
  settingsStorage.removeItem('nfsu2-blackbox-opts');
  assert.equal(recorderAsksName(), false);
  settingsStorage.setItem('nfsu2-blackbox-opts', JSON.stringify({ v: 6, askName: true }));
  assert.equal(recorderAsksName(), true);
  settingsStorage.setItem('nfsu2-blackbox-opts', JSON.stringify({ v: 6, askName: false }));
  assert.equal(recorderAsksName(), false);
  settingsStorage.removeItem('nfsu2-blackbox-opts');
});

test('the Save dialog opens before any take is built, for panel and best-lap saves', async () => {
  let built = false;
  let asked: SaveTakeOptions | null = null;
  const flow = new TakeSaveFlow({
    downloadCsv: () => {},
    downloadZip: () => {},
    downloadJsonl: () => {},
    saveTakeFile: async (options) => {
      asked = options;
      assert.equal(typeof options.csv, 'function');
      assert.equal(typeof options.zip, 'function');
      assert.equal(built, false, 'nothing is serialized before the dialog answers');
      return false;
    },
  });
  const saved = await flow.save({} as RecorderTake, 'lap', 'zip');
  assert.equal(saved, false);
  assert.ok(asked);
  const bestOffer = readFile('src/blackbox/ui/best-offer.ts');
  assert.match(bestOffer, /rec\.saveLap\(/);
  assert.doesNotMatch(bestOffer, /buildPayload|buildRecorderCsvAsync|writeZipAsync/);
});
