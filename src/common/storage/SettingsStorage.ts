// The settings of one tool, kept in the extension's or the userscript manager's storage.
//
// The game page allows nothing in its localStorage (nfsu2.xyz/feeds.html, "zero-mark
// extension contract"). The host's storage answers later, but the modules read their
// settings while they start: so everything is loaded once before the start, read from
// memory after that, and written through. The interface is that of localStorage.
import { hostBackend, type Changes, type SettingsBackend } from './backends';

export type SettingsListener = (key: string, value: string | null) => void;
export type PageStorage = Pick<Storage, 'getItem' | 'removeItem'>;

export class SettingsStorage {
  private readonly values = new Map<string, string>();
  private readonly listeners: SettingsListener[] = [];
  private backend: SettingsBackend | null = null;
  private written: Promise<unknown> = Promise.resolve();

  /** Loads the settings under these names; the tool starts when this resolves. */
  async open(
    keys: readonly string[],
    backend: SettingsBackend | null = hostBackend(),
    page: PageStorage | null = pageStorage(),
  ): Promise<void> {
    this.backend = backend;
    try {
      for (const [key, value] of Object.entries((await backend?.load(keys)) ?? {})) this.values.set(key, value);
    } catch {
      // the host's storage does not answer: this session starts with the defaults
    }
    // Without a storage to move them to, settings on the page stay where they are.
    if (backend && page) this.takeFromPage(keys, page);
    backend?.watch(keys, (changes) => this.takeChanges(changes));
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.values.get(key) === value) return;
    this.values.set(key, value);
    this.write(key, value);
  }

  removeItem(key: string): void {
    if (this.values.delete(key)) this.write(key, null);
  }

  keys(): string[] {
    return [...this.values.keys()];
  }

  /** Tells of settings another tab or window of the game changed. */
  onChange(listener: SettingsListener): void {
    this.listeners.push(listener);
  }

  /** Resolves when everything set so far is stored: wait for it before a reload. */
  async settled(): Promise<void> {
    await this.written;
  }

  private write(key: string, value: string | null): void {
    const { backend } = this;
    if (!backend) return;
    this.written = this.written.then(() => backend.write(key, value)).catch(() => undefined);
  }

  /** Settings an older release kept in the page's localStorage: moved over, once. */
  private takeFromPage(keys: readonly string[], page: PageStorage): void {
    for (const key of keys) {
      try {
        const value = page.getItem(key);
        if (value === null) continue;
        // the page's is the newer one: only a release after the stored one wrote it
        this.setItem(key, value);
        page.removeItem(key);
      } catch {
        return; // the page's storage is blocked: nothing is in it either
      }
    }
  }

  private takeChanges(changes: Changes): void {
    for (const [key, value] of Object.entries(changes)) {
      if (this.getItem(key) === value) continue; // our own write coming back
      if (value === null) this.values.delete(key);
      else this.values.set(key, value);
      for (const listener of this.listeners) listener(key, value);
    }
  }
}

function pageStorage(): PageStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The storage of the tool this bundle is: each target opens it before it starts. */
export const settingsStorage = new SettingsStorage();
