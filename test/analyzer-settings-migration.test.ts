// Old analyzer settings kept the pre-4.2 plain blue look. A release look
// change must migrate that once instead of letting old saved values hide it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEF } from '../src/analyzer/settings/defaults';
import { migrateSavedSettings } from '../src/analyzer/settings/migrate';

test('old saved visual settings are migrated to the release look once', () => {
  const old = migrateSavedSettings({ theme: 'dark', accent: '#6f8cf0', units: 'mph' });
  assert.ok(old);
  assert.equal(old.changed, true);
  assert.equal('theme' in old.settings, false, 'old chosen theme is dropped');
  assert.equal('accent' in old.settings, false, 'old default accent is dropped');
  assert.equal(old.settings.skin, DEF.skin);
  assert.equal(old.settings.units, 'mph', 'non-visual settings stay');
});

test('a chosen accent and custom theme survive a look migration', () => {
  const custom = { kind: 'nfsu2-blackbox-theme', version: 1, name: 'Mine', base: 'ug', colors: {} };
  const old = migrateSavedSettings({ theme: 'custom', accent: '#ff3366', custom, skin: 0 });
  assert.ok(old);
  assert.equal(old.changed, true);
  assert.equal(old.settings.theme, undefined, 'active old theme falls back to the new default');
  assert.equal(old.settings.accent, '#ff3366');
  assert.deepEqual(old.settings.custom, custom);
});

test('settings already on the current look version are untouched', () => {
  const current = migrateSavedSettings({ theme: 'dark', accent: '#123456', skin: DEF.skin, units: 'kmh' });
  assert.deepEqual(current, {
    settings: { theme: 'dark', accent: '#123456', skin: DEF.skin, units: 'kmh' },
    changed: false,
  });
  assert.equal(migrateSavedSettings(null), null);
  assert.equal(migrateSavedSettings('broken'), null);
});
