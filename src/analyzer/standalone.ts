// The standalone analyzer page: run the app against the page's own document.
// A plain browser page has no extension API, so it keeps the same keys and
// recordings in one IndexedDB database (settings and takes together).
import { type PackedLocales, packedMessages } from '@nfsu2/common/i18n/packed';
import type { LoadMessages } from '@nfsu2/common/i18n/Translator';
import { createAnalyzer } from './app/index';
import { IndexedDbBackend } from '@nfsu2/common/storage/IndexedDbBackend';
import { SettingsStorage } from '@nfsu2/common/storage/SettingsStorage';

/** A saved report has the messages of its one language, the analyzer all languages, packed. */
const loadMessages: LoadMessages = async (language) => {
  const read = (id: string): string | undefined => document.getElementById(id)?.textContent || undefined;
  const own = read('messages');
  return own ? JSON.parse(own) : packedMessages(JSON.parse(read('locales') ?? '{}') as PackedLocales)(language);
};

async function boot(): Promise<void> {
  try {
    const backend = new IndexedDbBackend();
    await backend.takeOverFormerDatabase().catch(() => { /* the next start tries again */ });
    await backend.migrateCompatRuns();
    const storage = new SettingsStorage();
    await storage.open(['bbx-settings'], backend);
    createAnalyzer({ settings: storage, sharedStorage: storage, loadMessages });
  } catch {
    // No IndexedDB (private mode, file://): the analyzer still boots with its session copy.
    createAnalyzer({ loadMessages });
  }
}

void boot();
