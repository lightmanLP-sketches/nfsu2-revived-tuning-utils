// The live overlay uses the recorder's shared storage through the page bridge:
// one store for both tools, with the overlay's own old values moved over once.
import assert from 'node:assert/strict';
import test from 'node:test';
import { publishService } from '@nfsu2/common/page-api';
import { SHARED_STORAGE_SERVICE } from '@nfsu2/common/storage/RecorderBackend';
import { LIVE_KEYS } from '@nfsu2/common/storage/keys';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { liveSettings, setLiveSetting } from '@nfsu2/blackbox/settings/live-settings';
import { openLiveStorage } from '@nfsu2/live/settings-exchange';
import { extensionHostBackend } from '@nfsu2/common/storage/host/extension';

class FakeCustomEvent extends Event {
  readonly detail: unknown;
  constructor(type: string, init: { detail?: unknown } = {}) { super(type); this.detail = init.detail; }
}
(globalThis as any).document = new EventTarget();
(globalThis as any).CustomEvent = FakeCustomEvent;

test('the live overlay reads and writes the recorder storage instead of a second store', async () => {
  const owner = new Map<string, string>();
  publishService(SHARED_STORAGE_SERVICE, {
    load: (payload: any) => {
      const keys = Array.isArray(payload.keys) ? payload.keys : [];
      return Object.fromEntries(keys.filter((key: string) => owner.has(key)).map((key: string) => [key, owner.get(key)!]));
    },
    loadAll: () => ({}),
    write: (payload: any) => {
      if (payload.value === null) owner.delete(payload.key);
      else owner.set(payload.key, payload.value);
      return true;
    },
  });

  // What the overlay's own extension/userscript storage held before this change.
  const old = { 'kv:nfsu2-blackbox-live': '{"open":true}', 'kv:nfsu2-blackbox-braking': '{"lead":4}' };
  (globalThis as any).chrome = {
    storage: {
      local: {
        get: (keys: string[] | null, done: (found: Record<string, unknown>) => void) => {
          if (keys === null) return done({ ...old });
          done(Object.fromEntries(keys.filter((key) => key in old).map((key) => [key, old[key as keyof typeof old]])));
        },
        set: (values: Record<string, unknown>, done?: () => void) => { Object.assign(old, values); done?.(); },
        remove: (key: string, done?: () => void) => { delete old[key as keyof typeof old]; done?.(); },
      },
      onChanged: { addListener: () => {} },
    },
  };

  await openLiveStorage(extensionHostBackend());
  assert.deepEqual(owner.size, 2, 'old local values were moved into the shared store');
  assert.deepEqual(liveSettings(), { 'nfsu2-blackbox-live': '{"open":true}', 'nfsu2-blackbox-braking': '{"lead":4}' });

  setLiveSetting('nfsu2-blackbox-live', 'imported');
  setLiveSetting('nfsu2-blackbox-braking', null);
  await settingsStorage.settled();
  assert.equal(owner.get('nfsu2-blackbox-live'), 'imported');
  assert.equal(owner.has('nfsu2-blackbox-braking'), false);
  assert.deepEqual(liveSettings(), { 'nfsu2-blackbox-live': 'imported' });
  for (const key of LIVE_KEYS) owner.delete(key);
  delete (globalThis as any).chrome;
});
