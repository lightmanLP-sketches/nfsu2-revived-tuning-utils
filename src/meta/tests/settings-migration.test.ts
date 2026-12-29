// One-time settings migration from the old GM_* userscript storage into the new
// IndexedDB-backed store. Version-gated: old keys win once, new-only keys stay.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  SETTINGS_MIGRATION_KEY,
  SETTINGS_MIGRATION_VERSION,
  UserscriptGmSettingsMigration,
} from '@nfsu2/common/storage/migrations/UserscriptGmSettingsMigration';
import type { SettingsBackend, Values } from '@nfsu2/common/storage/backends';
import { SETTINGS_KEYS } from '@nfsu2/common/storage/keys';

function memoryBackend(initial: Values = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const backend: SettingsBackend = {
    async load(keys) {
      return Object.fromEntries(keys.flatMap((key) => store.has(key) ? [[key, store.get(key)!]] : []));
    },
    async loadAll(prefix) {
      return Object.fromEntries([...store].filter(([key]) => key.startsWith(prefix)));
    },
    async write(key, value) {
      if (value === null) store.delete(key);
      else store.set(key, value);
    },
    watch() {},
  };
  return { backend, store };
}

test('old GM settings move to the new store once, by migration version', async () => {
  const oldOptions = JSON.stringify({ v: 6, saveFormat: 'zip', askName: true });
  const legacy = memoryBackend({
    'nfsu2-blackbox-opts': oldOptions,
    'nfsu2-blackbox-live': '{"v":4,"show":["delta"]}',
    'nfsu2-blackbox-common': '{"themeRec":"map"}',
  });
  // Newer releases may already have written defaults or a new-only key.
  const target = memoryBackend({
    'nfsu2-blackbox-common': '{"themeRec":"ug"}',
    'nfsu2-blackbox-new-setting': 'keep-me',
  });
  await new UserscriptGmSettingsMigration(legacy.backend, target.backend).run();

  assert.equal(target.store.get('nfsu2-blackbox-opts'), oldOptions);
  assert.equal(target.store.get('nfsu2-blackbox-live'), '{"v":4,"show":["delta"]}');
  assert.equal(target.store.get('nfsu2-blackbox-common'), '{"themeRec":"map"}');
  assert.equal(target.store.get('nfsu2-blackbox-new-setting'), 'keep-me', 'new-only settings are not touched');
  assert.equal(target.store.get(SETTINGS_MIGRATION_KEY), String(SETTINGS_MIGRATION_VERSION));
  assert.equal(legacy.store.has('nfsu2-blackbox-opts'), false, 'migrated old keys are removed');
  assert.equal(legacy.store.has('nfsu2-blackbox-live'), false);

  // A later launch with a changed setting must not be overwritten by the old copy.
  target.store.set('nfsu2-blackbox-opts', '{"v":6,"saveFormat":"csv"}');
  legacy.store.set('nfsu2-blackbox-opts', oldOptions);
  await new UserscriptGmSettingsMigration(legacy.backend, target.backend).run();
  assert.equal(target.store.get('nfsu2-blackbox-opts'), '{"v":6,"saveFormat":"csv"}', 'migration runs once');
});

test('a newer migration version runs again; a missing legacy store just marks the version', async () => {
  const target = memoryBackend({ [SETTINGS_MIGRATION_KEY]: String(SETTINGS_MIGRATION_VERSION) });
  let reads = 0;
  const legacy = {
    async load() { reads++; return {}; },
    async write() {},
  };
  await new UserscriptGmSettingsMigration(legacy, target.backend).run();
  assert.equal(reads, 0, 'already applied version is skipped');
  await new UserscriptGmSettingsMigration(legacy, target.backend, SETTINGS_MIGRATION_VERSION + 1).run();
  assert.equal(reads, 1, 'a newer version runs the migration again');
  assert.equal(target.store.get(SETTINGS_MIGRATION_KEY), String(SETTINGS_MIGRATION_VERSION + 1));

  const emptyTarget = memoryBackend();
  await new UserscriptGmSettingsMigration(null, emptyTarget.backend).run();
  assert.equal(emptyTarget.store.get(SETTINGS_MIGRATION_KEY), String(SETTINGS_MIGRATION_VERSION));
});

test('the userscript host runs the migration and experimental builds inject the commit', () => {
  const host = readFileSync('src/common/storage/host/userscript.ts', 'utf8');
  assert.match(host, /UserscriptGmSettingsMigration/);
  assert.match(host, /new IndexedDbBackend\(\)/);
  const build = readFileSync('src/meta/scripts/build.mjs', 'utf8');
  assert.match(build, /__BUILD_COMMIT__/);
  assert.match(build, /rev-parse.*--short=7/);
  const menu = readFileSync('src/blackbox/settings/menu.ts', 'utf8');
  assert.match(menu, /BUILD_COMMIT/);
  void SETTINGS_KEYS;
});
