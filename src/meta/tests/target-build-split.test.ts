// Target-dependent host code is mounted by each target entry and selected at
// compile time. Shared modules must not probe chrome vs GM or widget APIs at
// runtime, and build flags must eliminate the unused host branches.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file: string) => readFileSync(file, 'utf8');

test('build passes a compile-time target to every output', () => {
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /__TARGET__: JSON\.stringify\('extension'\)/);
  assert.match(build, /__TARGET__: JSON\.stringify\('userscript'\)/);
  assert.match(build, /__TARGET__: JSON\.stringify\('widget'\)/);
  assert.match(build, /async function buildAnalyzer\(target\)/);
  assert.match(build, /__TARGET__: JSON\.stringify\(target\)/);
  assert.match(read('src/common/diag/build-flags.d.ts'), /declare const __TARGET__: 'extension' \| 'userscript' \| 'widget' \| 'standalone';/);
  assert.match(read('src/meta/scripts/test.mjs'), /__TARGET__:/);
  assert.match(read('src/meta/scripts/perf.mjs'), /__TARGET__:/);
});

test('storage backends are mounted by target entries, not detected at runtime', () => {
  const backends = read('src/common/storage/backends.ts');
  assert.doesNotMatch(backends, /hostBackend|hasHostBackend|GM_getValue|chrome\.storage/);
  assert.ok(existsSync('src/common/storage/host/extension.ts'));
  assert.ok(existsSync('src/common/storage/host/userscript.ts'));
  for (const file of [
    'src/blackbox/targets/extension/index.ts',
    'src/blackbox/targets/script/index.ts',
    'src/live/targets/extension/index.ts',
    'src/live/targets/script/index.ts',
  ]) assert.match(read(file), /HostBackend\(\)/, `${file} mounts its host backend`);
  assert.match(read('src/live/targets/extension/index.ts'), /extensionHostBackend\(\)/);
  assert.match(read('src/live/targets/script/index.ts'), /userscriptHostBackend\(\)/);
  assert.match(read('src/blackbox/targets/extension/index.ts'), /extensionHostBackend\(\)/);
  assert.match(read('src/blackbox/targets/script/index.ts'), /userscriptHostBackend\(\)/);
  assert.ok(existsSync('src/analyzer/extension.ts'));
  assert.match(read('src/analyzer/extension.ts'), /extensionHostBackend\(\)/);
  assert.doesNotMatch(read('src/analyzer/standalone.ts'), /chrome|GM_|hostBackend/);
});

test('userscript storage is async IndexedDB while keeping sandbox grants for Save', () => {
  const build = read('src/meta/scripts/build.mjs');
  assert.match(build, /'unsafeWindow'/);
  assert.match(build, /'GM_setValue'/);
  const host = read('src/common/storage/host/userscript.ts');
  assert.match(host, /IndexedDbBackend/);
  assert.match(host, /UserscriptGmSettingsMigration/);
  assert.match(host, /new UserscriptGmSettingsMigration/);
  const idb = read('src/common/storage/IndexedDbBackend.ts');
  assert.match(idb, /BroadcastChannel/);
  assert.match(idb, /watch\(/);
  assert.match(read('src/analyzer/standalone.ts'), /takeOverFormerDatabase\(\)/, 'recordings of 5.9 and before are not left behind (REG-90024)');
  const writer = read('src/delta/DeferredRecordWriter.ts');
  assert.doesNotMatch(writer, /requestIdleCallback|timeoutMs/);
  assert.match(writer, /priority:\s*'background'/);
  assert.match(read('src/delta/DeltaRecordStore.ts'), /jsonInSlices/);
  assert.match(read('src/delta/roam/RoamStore.ts'), /jsonInSlices/);
});

test('target-only branches are compile-time guarded', () => {
  assert.match(read('src/common/io/BrowserDownload.ts'), /__TARGET__ !== 'userscript'/);
  assert.match(read('src/common/bridge/FeedBridge.ts'), /__TARGET__ === 'widget'/);
  assert.match(read('src/common/storage/SettingsStorage.ts'), /__TARGET__ === 'widget'/);
  assert.match(read('src/blackbox/settings/menu.ts'), /__TARGET__ === 'extension'/);
  assert.match(read('src/blackbox/settings/delta-section.ts'), /__TARGET__ !== 'widget'/);
  assert.match(read('src/blackbox/settings/theme-look.ts'), /__TARGET__ !== 'extension'/);
  assert.match(read('src/analyzer/app/environment.ts'), /__TARGET__ === 'widget'/);
  assert.match(read('src/analyzer/storage.ts'), /__TARGET__ === 'standalone'/);
  assert.match(read('src/delta/compat/DeltaExtensionLapsCompatV1.ts'), /__TARGET__ !== 'extension'/);
});

test('the extension updater is mounted by the extension target only', () => {
  const start = read('src/blackbox/ui/start.ts');
  assert.doesNotMatch(start, /import \{ installUpdater \}/);
  assert.match(start, /this\.options\.updater\?\.\(\)/);
  const extension = read('src/blackbox/targets/extension/index.ts');
  assert.match(extension, /import \{ installUpdater \}/);
  assert.match(extension, /\{ updater: installUpdater[ ,]/);
  assert.doesNotMatch(read('src/blackbox/targets/script/index.ts'), /updater/);
  assert.doesNotMatch(read('src/blackbox/targets/widget/index.ts'), /updater/);
});
