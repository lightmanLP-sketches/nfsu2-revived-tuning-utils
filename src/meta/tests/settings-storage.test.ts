// Settings are kept in the extension's or the userscript manager's storage, never on the
// game page, and those of every older release are found.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { ExtensionBackend, UserscriptBackend, type SettingsBackend } from '../../common/storage/backends';
import { LIVE_KEYS, RECORDER_KEYS } from '../../common/storage/keys';
import { SettingsStorage } from '../../common/storage/SettingsStorage';
import { AnalyzerStorage } from '../../analyzer/storage';

type Changed = (changes: Record<string, { newValue?: unknown }>, area: string) => void;

/** chrome.storage.local over an object, telling every listener like the browser does. */
function extensionHost(kept: Record<string, unknown> = {}) {
  const listeners: Changed[] = [];
  const area = {
    get: (keys: string[] | null, done: (found: Record<string, unknown>) => void) => {
      if (keys === null) return done({ ...kept });
      done(Object.fromEntries(keys.filter((key) => key in kept).map((key) => [key, kept[key]])));
    },
    set: (values: Record<string, unknown>, done?: () => void) => {
      Object.assign(kept, values);
      listeners.forEach((tell) => tell(Object.fromEntries(Object.entries(values).map(([key, newValue]) => [key, { newValue }])), 'local'));
      done?.();
    },
    remove: (key: string, done?: () => void) => { delete kept[key]; listeners.forEach((tell) => tell({ [key]: {} }, 'local')); done?.(); },
  };
  const backend = (): SettingsBackend => new ExtensionBackend(area, { local: area, onChanged: { addListener: (tell) => listeners.push(tell) } });
  return { kept, backend };
}

function pageWith(values: Record<string, string>) {
  return { values, getItem: (key: string) => values[key] ?? null, removeItem: (key: string) => { delete values[key]; } };
}

const KEYS = ['nfsu2-blackbox-common', 'nfsu2-blackbox-opts'];

test('settings are written through to the extension and are there at the next start', async () => {
  const host = extensionHost();
  const first = new SettingsStorage();
  await first.open(KEYS, host.backend(), null);
  first.setItem('nfsu2-blackbox-common', '{"themeRec":"retro"}');
  first.setItem('nfsu2-blackbox-opts', '{}');
  first.removeItem('nfsu2-blackbox-opts');
  await first.settled();
  assert.deepEqual(host.kept, { 'kv:nfsu2-blackbox-common': '{"themeRec":"retro"}' });
  const second = new SettingsStorage();
  await second.open(KEYS, host.backend(), null);
  assert.equal(second.getItem('nfsu2-blackbox-common'), '{"themeRec":"retro"}');
  assert.equal(second.getItem('nfsu2-blackbox-opts'), null);
});

test("an older release's page setting is moved when the host has none, but never overwrites a newer host value", async () => {
  const host = extensionHost({ 'kv:nfsu2-blackbox-opts': '{"scale":1}' });
  const page = pageWith({ 'nfsu2-blackbox-opts': '{"scale":1.4}', 'nfsu2-blackbox-common': '{"themeRec":"retro"}', 'someone-elses': 'x' });
  const storage = new SettingsStorage();
  await storage.open(KEYS, host.backend(), page);
  await storage.settled();
  assert.equal(storage.getItem('nfsu2-blackbox-opts'), '{"scale":1}', 'host value is newer');
  assert.equal(host.kept['kv:nfsu2-blackbox-opts'], '{"scale":1}');
  assert.equal(storage.getItem('nfsu2-blackbox-common'), '{"themeRec":"retro"}', 'missing host value comes from the page');
  assert.equal(host.kept['kv:nfsu2-blackbox-common'], '{"themeRec":"retro"}');
  assert.deepEqual(page.values, { 'someone-elses': 'x' }, 'both stale/moved page keys are gone');
});

test('without a storage to move them to, the page keeps its settings', async () => {
  const page = pageWith({ 'nfsu2-blackbox-opts': '{}' });
  await new SettingsStorage().open(KEYS, null, page);
  assert.deepEqual(page.values, { 'nfsu2-blackbox-opts': '{}' });
});

test("another tab's change is told, our own is not", async () => {
  const host = extensionHost();
  const [here, there] = [new SettingsStorage(), new SettingsStorage()];
  await here.open(KEYS, host.backend(), null);
  await there.open(KEYS, host.backend(), null);
  const heard: unknown[] = [];
  here.onChange((key, value) => heard.push([key, value]));
  here.setItem('nfsu2-blackbox-opts', 'mine');
  await here.settled();
  there.setItem('nfsu2-blackbox-opts', 'theirs');
  await there.settled();
  assert.deepEqual(heard, [['nfsu2-blackbox-opts', 'theirs']]);
  assert.equal(here.getItem('nfsu2-blackbox-opts'), 'theirs');
});

test('a storage that fails leaves a session with the defaults', async () => {
  const broken: SettingsBackend = { load: () => Promise.reject(new Error('no')), loadAll: () => Promise.reject(new Error('no')), write: () => Promise.reject(new Error('no')), watch: () => {} };
  const storage = new SettingsStorage();
  await storage.open(KEYS, broken, null);
  storage.setItem('nfsu2-blackbox-opts', '{}');
  await storage.settled();
  assert.equal(storage.getItem('nfsu2-blackbox-opts'), '{}');
});

test("the userscript manager's storage works the same, with or without change events", async () => {
  const kept: Record<string, unknown> = { 'kv:nfsu2-blackbox-common': 'old' };
  const storage = new SettingsStorage();
  await storage.open(KEYS, new UserscriptBackend({
    getValue: (name) => kept[name],
    setValue: (name, value) => { kept[name] = value; },
    deleteValue: (name) => { delete kept[name]; },
    listValues: () => Object.keys(kept),
  }), null);
  assert.equal(storage.getItem('nfsu2-blackbox-common'), 'old');
  storage.setItem('nfsu2-blackbox-opts', '1');
  storage.removeItem('nfsu2-blackbox-common');
  await storage.settled();
  assert.deepEqual(kept, { 'kv:nfsu2-blackbox-opts': '1' });
});

test('records live in the same shared storage and can be listed, read and removed by prefix', async () => {
  const host = extensionHost();
  const storage = new SettingsStorage();
  await storage.open(KEYS, host.backend(), null);
  await storage.writeRecord('record:run:a', '{"id":"a","text":"one"}');
  await storage.writeRecord('record:run:b', '{"id":"b","text":"two"}');
  await storage.writeRecord('other:run:c', '{"id":"c"}');
  assert.deepEqual(Object.keys(await storage.readRecords('record:run:')).sort(), ['record:run:a', 'record:run:b']);
  assert.equal(await storage.readRecord('record:run:a'), '{"id":"a","text":"one"}');
  await storage.removeRecord('record:run:a');
  assert.deepEqual(Object.keys(await storage.readRecords('record:run:')), ['record:run:b']);
  await storage.clearRecords('record:run:');
  assert.deepEqual(await storage.readRecords('record:run:'), {});
  assert.equal(host.kept['kv:other:run:c'], '{"id":"c"}');
});

/** Every source file under a folder. */
function sources(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = folder + '/' + name;
    return statSync(path).isDirectory() ? sources(path) : /\.ts$/.test(name) ? [path] : [];
  });
}


test('a late echo of an earlier queued write does not roll newer settings back', async () => {
  let tell: ((changes: Record<string, { newValue?: unknown }>) => void) | undefined;
  const queued: Array<() => void> = [];
  const backend: SettingsBackend = {
    load: () => Promise.resolve({}),
    loadAll: () => Promise.resolve({}),
    write: (key, value) => new Promise<void>((resolve) => {
      queued.push(() => { tell?.({ ['kv:' + key]: { newValue: value ?? undefined } }); resolve(); });
    }),
    watch: (keys, onChange) => { tell = (changes) => onChange(Object.fromEntries(Object.entries(changes).map(([k, v]) => [k.replace(/^kv:/, ''), v.newValue ?? null]))); },
  };
  const storage = new SettingsStorage();
  await storage.open(KEYS, backend, null);
  storage.setItem('nfsu2-blackbox-opts', 'first');
  storage.setItem('nfsu2-blackbox-opts', 'second');
  tell?.({ 'kv:nfsu2-blackbox-opts': { newValue: 'first' } });
  assert.equal(storage.getItem('nfsu2-blackbox-opts'), 'second', 'echo while a newer write is queued is ignored');
  for (let turn = 0; turn < 4; turn++) {
    await Promise.resolve();
    while (queued.length) queued.shift()!();
  }
  await storage.settled();
  assert.equal(storage.getItem('nfsu2-blackbox-opts'), 'second');
});

test('analyzer recordings use the same shared storage when the host provides one', async () => {
  const host = extensionHost();
  const shared = new SettingsStorage();
  await shared.open(KEYS, host.backend(), null);
  const analyzer = new AnalyzerStorage(() => false, (message) => { throw new Error(message); }, shared);
  await analyzer.store('readwrite', (area) => area.put({ id: 'run-1', name: 'one' } as any));
  await analyzer.store('readwrite', (area) => area.put({ id: 'run-2', name: 'two' } as any));
  assert.deepEqual(await analyzer.store('readonly', (area) => area.getAll()), [
    { id: 'run-1', name: 'one' }, { id: 'run-2', name: 'two' },
  ] as any);
  assert.deepEqual(Object.keys(host.kept).sort(), ['kv:record:run:run-1', 'kv:record:run:run-2'].sort(), 'records live beside settings');
  await analyzer.store('readwrite', (area) => area.delete('run-1'));
  assert.deepEqual(await analyzer.store('readonly', (area) => area.getAll()), [{ id: 'run-2', name: 'two' }] as any);
  await analyzer.store('readwrite', (area) => area.clear());
  assert.deepEqual(await analyzer.store('readonly', (area) => area.getAll()), [] as any);
  assert.deepEqual(host.kept, {}, 'records are removed from the shared store');
});

test('every build routes settings and analyzer recordings through the shared store (ISSUE-0001)', () => {
  const standalone = readFileSync('src/analyzer/standalone.ts', 'utf8');
  assert.match(standalone, /settings:\s*storage,\s*sharedStorage:\s*storage/);
  assert.doesNotMatch(standalone, /open\(\['bbx-settings'\],\s*(?:host|backend),\s*null\)/, 'old page settings are migrated');
  const scriptViewer = readFileSync('src/blackbox/targets/script/viewer.ts', 'utf8');
  assert.match(scriptViewer, /sharedStorage:\s*settingsStorage/);
  assert.doesNotMatch(readFileSync('src/blackbox/targets/script/index.ts', 'utf8'), /NO_STORE\s*=\s*true/);
  const liveTarget = readFileSync('src/live/targets/extension/index.ts', 'utf8');
  assert.doesNotMatch(liveTarget, /settingsStorage\.open/);
  assert.match(readFileSync('src/live/settings-exchange.ts', 'utf8'), /recorderBackend\(\)/);
  assert.match(readFileSync('src/blackbox/settings/index.ts', 'utf8'), /publishService\(SHARED_STORAGE_SERVICE/);
});

test("no code on the game page uses the page's storage (REG-0071)", () => {
  for (const file of ['src/blackbox', 'src/live', 'src/common'].flatMap(sources)) {
    if (file.endsWith('common/storage/SettingsStorage.ts')) continue; // moves old settings away from it
    const code = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(code, /\b(localStorage|sessionStorage)\b/, file);
  }
});

test('every stored setting is in the list its tool opens', () => {
  const listed = new Set<string>([...RECORDER_KEYS, ...LIVE_KEYS]);
  for (const file of ['src/blackbox', 'src/live'].flatMap(sources)) {
    const code = readFileSync(file, 'utf8');
    for (const [, key] of code.matchAll(/settingsStorage\.\w+\('([\w-]+)'/g)) assert.ok(listed.has(key), `${file}: ${key}`);
    if (code.includes('settingsStorage.'))
      for (const [, key] of code.matchAll(/const \w*KEY\w* = '(nfsu2-[\w-]+)'/g)) assert.ok(listed.has(key), `${file}: ${key}`);
  }
});
