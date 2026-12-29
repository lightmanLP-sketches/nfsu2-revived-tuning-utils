// The standalone analyzer page: run the app against the page's own document.
// A plain browser page has no extension API, so it keeps the same keys and
// recordings in one IndexedDB database (settings and takes together).
import { createAnalyzer } from './app/index';
import { IndexedDbBackend } from '@nfsu2/common/storage/IndexedDbBackend';
import { SettingsStorage } from '@nfsu2/common/storage/SettingsStorage';

async function boot(): Promise<void> {
  try {
    const backend = new IndexedDbBackend();
    await backend.takeOverFormerDatabase().catch(() => { /* the next start tries again */ });
    await backend.migrateCompatRuns();
    const storage = new SettingsStorage();
    await storage.open(['bbx-settings'], backend);
    createAnalyzer({ settings: storage, sharedStorage: storage });
  } catch {
    // No IndexedDB (private mode, file://): the analyzer still boots with its session copy.
    createAnalyzer();
  }
}

void boot();
