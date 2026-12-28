// The recorder owns the shared storage; the live overlay opens its settings from
// that same store through the page bridge. Its own previous storage is only read
// once to move any setting the recorder does not have yet; after that the overlay
// reads and writes the owner directly.
import type { SettingsBackend } from '@nfsu2/common/storage/backends';
import { LIVE_KEYS } from '@nfsu2/common/storage/keys';
import { recorderBackend } from '@nfsu2/common/storage/RecorderBackend';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';

export async function openLiveStorage(host: SettingsBackend | null = null): Promise<void> {
  const owner = recorderBackend();
  if (!owner) {
    await settingsStorage.open(LIVE_KEYS, host, null);
    return;
  }
  if (host) {
    try {
      const [local, remote] = await Promise.all([host.load(LIVE_KEYS), owner.load(LIVE_KEYS)]);
      for (const key of LIVE_KEYS) {
        if (!(key in remote) && typeof local[key] === 'string') await owner.write(key, local[key]);
      }
    } catch {
      // The owner store is still usable even if the old copy cannot be read.
    }
  }
  await settingsStorage.open(LIVE_KEYS, owner, null);
}
