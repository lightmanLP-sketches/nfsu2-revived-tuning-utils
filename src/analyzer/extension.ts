// The analyzer page inside the extension: it opens the same shared extension
// storage the recorder uses, so recordings and settings stay in one store.
import { createAnalyzer } from './app/index';
import { extensionHostBackend } from '@nfsu2/common/storage/host/extension';
import { SettingsStorage } from '@nfsu2/common/storage/SettingsStorage';

async function boot(): Promise<void> {
  const storage = new SettingsStorage();
  await storage.open(['bbx-settings'], extensionHostBackend());
  createAnalyzer({ settings: storage, sharedStorage: storage });
}

void boot();
