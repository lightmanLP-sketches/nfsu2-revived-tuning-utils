// Old analyzer settings kept the pre-4.2 plain blue look. A release look
// change must migrate that once instead of letting old saved values hide it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEF } from '@nfsu2/analyzer/settings/defaults';
import { migrateSavedSettings } from '@nfsu2/analyzer/settings/migrate';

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
    settings: { theme: 'dark', accent: '#123456', skin: DEF.skin, units: 'kmh', settingsVersion: 1 },
    changed: true,
  });
  assert.equal(migrateSavedSettings(null), null);
  assert.equal(migrateSavedSettings('broken'), null);
});

test('settings of the 4.3 to 5.1 test releases keep their meaning under the present names', () => {
  const saved = migrateSavedSettings({
    skin: DEF.skin, lineW: 'thin', ideal: true, cpOpen: true, myName: 'Rachel', gameSec: 0,
    cp: { tags: true, panels: false, draw: 'trail', slow: true },
    sheets: [{ id: 'abc', ts: 1766000000000, sig: { alg: 'Ed25519', keyId: 'k1' }, track: '4001', rows: [] }],
  });
  assert.ok(saved);
  const { settings } = saved;
  assert.deepEqual([settings.lineWidth, settings.idealLine, settings.cornerPlayerOpen, settings.driverName, settings.gameSectors], ['thin', true, true, 'Rachel', false]);
  assert.deepEqual(settings.cornerPlayer, { ...DEF.cornerPlayer, carTags: true, cornerPanels: false, linesDrawn: 'driven', slowMotion: true });
  assert.equal(settings.raceSheets?.[0].sheetId, 'abc');
  assert.equal(settings.raceSheets?.[0].timestampUtc, '2025-12-17T19:33:20.000Z');
  assert.deepEqual(settings.raceSheets?.[0].sig, { alg: 'Ed25519', keyId: 'k1' });
  for (const former of ['lineW', 'ideal', 'cpOpen', 'myName', 'gameSec', 'cp', 'sheets']) assert.equal(former in settings, false, former);
});

test('a setting saved under its present name wins over the former one', () => {
  assert.equal(migrateSavedSettings({ skin: DEF.skin, lineW: 'thin', lineWidth: 'thick' })?.settings.lineWidth, 'thick');
});
