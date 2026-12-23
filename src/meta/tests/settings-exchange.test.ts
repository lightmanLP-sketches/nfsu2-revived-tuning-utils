// The recorder and the live overlay have a storage each, and one settings file carries both.
import assert from 'node:assert/strict';
import test from 'node:test';
import { publishService } from '../../common/page-api';
import { settingsStorage } from '../../common/storage/SettingsStorage';
import { giveHeldLiveSettings, liveSettings, setLiveSetting } from '../../blackbox/settings/live-settings';
import { installLiveSettings } from '../../live/settings-exchange';

class FakeCustomEvent extends Event {
  readonly detail: unknown;
  constructor(type: string, init: { detail?: unknown } = {}) { super(type); this.detail = init.detail; }
}
(globalThis as any).document = new EventTarget();
(globalThis as any).CustomEvent = FakeCustomEvent;

test('the recorder holds the settings until the overlay is there, then the overlay has them', () => {
  setLiveSetting('nfsu2-blackbox-live', '{"open":true}');
  assert.deepEqual(liveSettings(), { 'nfsu2-blackbox-live': '{"open":true}' });
  const held = giveHeldLiveSettings();
  assert.deepEqual(held, { 'nfsu2-blackbox-live': '{"open":true}' });
  assert.deepEqual(liveSettings(), {}, 'handed over once');

  // the overlay starts; it already has a newer layout of its own
  publishService('common', { giveLiveSettings: () => ({ 'nfsu2-blackbox-live': 'held', 'nfsu2-blackbox-braking': '{"lead":4}' }) });
  settingsStorage.setItem('nfsu2-blackbox-live', 'its own');
  installLiveSettings();
  assert.deepEqual(liveSettings(), { 'nfsu2-blackbox-live': 'its own', 'nfsu2-blackbox-braking': '{"lead":4}' });

  // an imported settings file, and Reset all
  setLiveSetting('nfsu2-blackbox-live', 'imported');
  setLiveSetting('nfsu2-blackbox-braking', null);
  assert.deepEqual(liveSettings(), { 'nfsu2-blackbox-live': 'imported' });
  settingsStorage.keys().forEach((key) => settingsStorage.removeItem(key));
});
