// Compat is explicit: old formats live in the owning module's compat folder
// (or common when shared), carry an id/version and migrate through a named
// boundary. It must not be hidden as "legacy" parsing in core services.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

test('delta old best-record storage is versioned compat, not ad-hoc legacy parsing', () => {
  const repository = readFileSync('src/delta/DeltaRepository.ts', 'utf8');
  assert.doesNotMatch(repository, /\bLEGACY\b/i);
  assert.match(repository, /DeltaBestRecordsCompatV1/);
  const compatPath = 'src/delta/compat/DeltaBestRecordsCompatV1.ts';
  assert.ok(existsSync(compatPath), 'delta compat lives in the owning module');
  const compat = readFileSync(compatPath, 'utf8');
  assert.match(compat, /id:\s*'delta-best-records'/);
  assert.match(compat, /version:\s*1/);
  assert.match(compat, /lapOk\(/);
  assert.match(compat, /clear\(\)/);
});

test('telemetry compat adapter and migration names are explicit compat, not legacy', () => {
  assert.ok(existsSync('src/common/telemetry/compat/CompatFormatAdapter.ts'));
  assert.equal(existsSync('src/common/telemetry/compat/LegacyFormatAdapter.ts'), false);
  const index = readFileSync('src/common/telemetry/compat/index.ts', 'utf8');
  assert.match(index, /CompatFormatAdapter/);
  assert.doesNotMatch(index, /LegacyFormatAdapter/);
  const settings = readFileSync('src/blackbox/settings/store.ts', 'utf8');
  assert.match(settings, /migrateCompatSettings/);
  assert.doesNotMatch(settings, /migrateLegacy/);
  const backend = readFileSync('src/common/storage/IndexedDbBackend.ts', 'utf8');
  assert.match(backend, /migrateCompatRuns/);
  assert.match(readFileSync('src/analyzer/standalone.ts', 'utf8'), /migrateCompatRuns/);
});

test('recorder options migrations are versioned compat, not raw branches in the UI options module', () => {
  const options = readFileSync('src/blackbox/ui/options.ts', 'utf8');
  assert.match(options, /recorderOptionsCompat/);
  assert.doesNotMatch(options, /function migrateRecorderOptions/);
  assert.doesNotMatch(options, /version\s*<\s*6/);
  const compatPath = 'src/blackbox/ui/compat/RecorderOptionsCompat.ts';
  assert.ok(existsSync(compatPath), 'recorder options compat lives in the owning module');
  const compat = readFileSync(compatPath, 'utf8');
  assert.match(compat, /id:\s*'recorder-options'/);
  assert.match(compat, /version:\s*6/);
  assert.match(compat, /RecorderOptionsCompatPipeline/);
  assert.ok(existsSync('src/blackbox/ui/compat/versions/v6/CsvDefaultCompatV6.ts'));
});
