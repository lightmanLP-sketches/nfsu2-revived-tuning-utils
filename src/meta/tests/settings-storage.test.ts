// Settings are kept in the extension's or the userscript manager's storage, never on the
// game page, and those of every older release are found.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { ExtensionBackend, UserscriptBackend, type SettingsBackend } from '../../common/storage/backends';
import { LIVE_KEYS, RECORDER_KEYS } from '../../common/storage/keys';
import { SettingsStorage } from '../../common/storage/SettingsStorage';

type Changed = (changes: Record<string, { newValue?: unknown }>, area: string) => void;

/** chrome.storage.local over an object, telling every listener like the browser does. */
function extensionHost(kept: Record<string, unknown> = {}) {
  const listeners: Changed[] = [];
  const area = {
    get: (keys: string[], done: (found: Record<string, unknown>) => void) => done(Object.fromEntries(keys.filter((key) => key in kept).map((key) => [key, kept[key]]))),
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

test("an older release's settings leave the page's localStorage; other tools' entries stay", async () => {
  const host = extensionHost({ 'kv:nfsu2-blackbox-opts': '{"scale":1}' });
  const page = pageWith({ 'nfsu2-blackbox-opts': '{"scale":1.4}', 'someone-elses': 'x' });
  const storage = new SettingsStorage();
  await storage.open(KEYS, host.backend(), page);
  await storage.settled();
  assert.equal(storage.getItem('nfsu2-blackbox-opts'), '{"scale":1.4}');
  assert.equal(host.kept['kv:nfsu2-blackbox-opts'], '{"scale":1.4}');
  assert.deepEqual(page.values, { 'someone-elses': 'x' });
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
  const broken: SettingsBackend = { load: () => Promise.reject(new Error('no')), write: () => Promise.reject(new Error('no')), watch: () => {} };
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
  }), null);
  assert.equal(storage.getItem('nfsu2-blackbox-common'), 'old');
  storage.setItem('nfsu2-blackbox-opts', '1');
  storage.removeItem('nfsu2-blackbox-common');
  await storage.settled();
  assert.deepEqual(kept, { 'kv:nfsu2-blackbox-opts': '1' });
});

/** Every source file under a folder. */
function sources(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = folder + '/' + name;
    return statSync(path).isDirectory() ? sources(path) : /\.ts$/.test(name) ? [path] : [];
  });
}

test("no code on the game page uses the page's storage (REG-0049)", () => {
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
