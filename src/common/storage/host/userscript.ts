// Userscript target mountpoint: the shared store is IndexedDB on the game's
// origin. There is no synchronous manager storage call on the game's main thread;
// settings and records are both written through an asynchronous backend. The old
// GM_* settings and delta records are migrated once, version-gated, before the
// first load.
import { IndexedDbBackend } from '../IndexedDbBackend';
import { UserscriptBackend, type SettingsBackend, type UserscriptApi } from '../backends';
import { UserscriptGmSettingsMigration } from '../migrations/UserscriptGmSettingsMigration';

declare const GM_getValue: UserscriptApi['getValue'];
declare const GM_setValue: UserscriptApi['setValue'];
declare const GM_deleteValue: UserscriptApi['deleteValue'];
declare const GM_listValues: NonNullable<UserscriptApi['listValues']>;

function legacyGmBackend(): UserscriptBackend | null {
  if (typeof GM_getValue !== 'function') return null;
  const api: UserscriptApi = {
    getValue: (name) => GM_getValue(name),
    setValue: (name, value) => { if (typeof GM_setValue === 'function') GM_setValue(name, value); },
    deleteValue: (name) => { if (typeof GM_deleteValue === 'function') GM_deleteValue(name); },
    listValues: typeof GM_listValues === 'function' ? () => GM_listValues() : undefined,
  };
  return new UserscriptBackend(api);
}

class MigratingUserscriptBackend implements SettingsBackend {
  private readonly target = new IndexedDbBackend();
  private migration: Promise<void> | null = null;

  private ready(): Promise<void> {
    if (!this.migration) {
      const legacy = legacyGmBackend();
      this.migration = new UserscriptGmSettingsMigration(legacy, this.target).run()
        .catch(() => { /* Storage failures must not prevent the panel from starting. */ });
    }
    return this.migration;
  }

  async load(keys: readonly string[]) {
    await this.ready();
    return this.target.load(keys);
  }

  async loadAll(prefix: string) {
    await this.ready();
    return this.target.loadAll(prefix);
  }

  async write(key: string, value: string | null): Promise<void> {
    await this.ready();
    return this.target.write(key, value);
  }

  watch(keys: readonly string[], onChange: (changes: Record<string, string | null>) => void): void {
    void this.ready().then(() => this.target.watch(keys, onChange));
  }
}

export function userscriptHostBackend(): SettingsBackend {
  return new MigratingUserscriptBackend();
}
