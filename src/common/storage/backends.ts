// Where the shared storage is kept, per host. Every backend keeps one entry per
// value under "kv:<name>", so BLACKBOX 4.3–5.1 settings and the shared records
// added in 5.2 are found in the same place. The storage APIs differ between
// extensions and userscript managers; the keys and values do not.
const PREFIX = 'kv:';
const CALL_TIMEOUT_MS = 4000;

export type Values = Record<string, string>;
export type Changes = Record<string, string | null>;

export interface SettingsBackend {
  /** Values under the requested names. */
  load(keys: readonly string[]): Promise<Values>;
  /** Every value whose name starts with the prefix (used for records). */
  loadAll(prefix: string): Promise<Values>;
  /** null removes the value; resolves once the host has it */
  write(key: string, value: string | null): Promise<void>;
  /** changes made by another tab or window of the game */
  watch(keys: readonly string[], onChange: (changes: Changes) => void): void;
}

interface ChromeArea {
  get(keys: string[] | null, done: (found: Record<string, unknown>) => void): void;
  set(values: Record<string, unknown>, done?: () => void): void;
  remove(key: string, done?: () => void): void;
}
type ChromeChanges = Record<string, { newValue?: unknown }>;
export interface ChromeStorage {
  local?: ChromeArea;
  onChanged?: { addListener(listener: (changes: ChromeChanges, area: string) => void): void };
}

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function withTimeout<T>(label: string, run: (resolve: (value: T) => void, reject: (error: Error) => void) => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      reject(new Error(`${label} timed out`));
    }, CALL_TIMEOUT_MS);
    const finish = (callback: () => void): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      callback();
    };
    try {
      run((value) => finish(() => resolve(value)), (error) => finish(() => reject(error)));
    } catch (error) {
      finish(() => reject(error instanceof Error ? error : new Error(String(error))));
    }
  });
}

/** The extension's own storage (needs the `storage` permission). */
export class ExtensionBackend implements SettingsBackend {
  constructor(private readonly area: ChromeArea, private readonly storage: ChromeStorage) {}

  load(keys: readonly string[]): Promise<Values> {
    return withTimeout('extension storage get', (resolve, reject) => {
      this.area.get(keys.map((key) => PREFIX + key), (found) => {
        const runtimeError = (globalThis as { chrome?: { runtime?: { lastError?: { message?: string } } } }).chrome?.runtime?.lastError;
        if (runtimeError) {
          reject(new Error(runtimeError.message || 'extension storage get failed'));
          return;
        }
        const values: Values = {};
        for (const key of keys) {
          const value = textOrNull(found?.[PREFIX + key]);
          if (value !== null) values[key] = value;
        }
        resolve(values);
      });
    });
  }

  loadAll(prefix: string): Promise<Values> {
    return withTimeout('extension storage get all', (resolve, reject) => {
      this.area.get(null, (found) => {
        const runtimeError = (globalThis as { chrome?: { runtime?: { lastError?: { message?: string } } } }).chrome?.runtime?.lastError;
        if (runtimeError) {
          reject(new Error(runtimeError.message || 'extension storage get all failed'));
          return;
        }
        const values: Values = {};
        const fullPrefix = PREFIX + prefix;
        for (const [fullKey, raw] of Object.entries(found || {})) {
          if (!fullKey.startsWith(fullPrefix)) continue;
          const value = textOrNull(raw);
          if (value !== null) values[fullKey.slice(PREFIX.length)] = value;
        }
        resolve(values);
      });
    });
  }

  write(key: string, value: string | null): Promise<void> {
    return withTimeout('extension storage set', (resolve) => {
      if (value === null) this.area.remove(PREFIX + key, resolve);
      else this.area.set({ [PREFIX + key]: value }, resolve);
    });
  }

  watch(keys: readonly string[], onChange: (changes: Changes) => void): void {
    this.storage.onChanged?.addListener((changed, area) => {
      if (area !== 'local') return;
      const ours = keys.filter((key) => PREFIX + key in changed);
      if (ours.length) onChange(Object.fromEntries(ours.map((key) => [key, textOrNull(changed[PREFIX + key].newValue)])));
    });
  }
}

export interface UserscriptApi {
  getValue(name: string): unknown;
  setValue(name: string, value: string): void;
  deleteValue(name: string): void;
  /** Lists stored names; managers expose it as GM_listValues. */
  listValues?(): string[];
  /** not every manager has it: then another tab's change shows after a reload */
  onValueChange?(name: string, listener: (name: string, before: unknown, now: unknown, isRemote: boolean) => void): void;
}

/** The userscript manager's storage. */
export class UserscriptBackend implements SettingsBackend {
  constructor(private readonly api: UserscriptApi) {}

  async load(keys: readonly string[]): Promise<Values> {
    const values: Values = {};
    for (const key of keys) {
      const value = textOrNull(this.api.getValue(PREFIX + key));
      if (value !== null) values[key] = value;
    }
    return values;
  }

  async loadAll(prefix: string): Promise<Values> {
    if (typeof this.api.listValues !== 'function') return {};
    const values: Values = {};
    const fullPrefix = PREFIX + prefix;
    for (const fullKey of this.api.listValues()) {
      if (typeof fullKey !== 'string' || !fullKey.startsWith(fullPrefix)) continue;
      const value = textOrNull(this.api.getValue(fullKey));
      if (value !== null) values[fullKey.slice(PREFIX.length)] = value;
    }
    return values;
  }

  async write(key: string, value: string | null): Promise<void> {
    if (value === null) this.api.deleteValue(PREFIX + key);
    else this.api.setValue(PREFIX + key, value);
  }

  watch(keys: readonly string[], onChange: (changes: Changes) => void): void {
    for (const key of keys)
      this.api.onValueChange?.(PREFIX + key, (_name, _before, now, isRemote) => {
        if (isRemote) onChange({ [key]: textOrNull(now) });
      });
  }
}

// The manager hands these to the script as names in its scope, not as window properties.
declare const GM_getValue: UserscriptApi['getValue'];
declare const GM_setValue: UserscriptApi['setValue'];
declare const GM_deleteValue: UserscriptApi['deleteValue'];
declare const GM_listValues: NonNullable<UserscriptApi['listValues']>;
declare const GM_addValueChangeListener: NonNullable<UserscriptApi['onValueChange']>;

/** The storage of the host BLACKBOX runs in; null in a widget, whose host keeps its settings. */
export function hostBackend(): SettingsBackend | null {
  const global = globalThis as {
    chrome?: { storage?: ChromeStorage };
    browser?: { storage?: ChromeStorage };
  };
  const storage = global.chrome?.storage ?? global.browser?.storage;
  if (storage?.local) return new ExtensionBackend(storage.local, storage);
  if (typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function' || typeof GM_deleteValue !== 'function') return null;
  return new UserscriptBackend({
    getValue: (name) => GM_getValue(name),
    setValue: (name, value) => GM_setValue(name, value),
    deleteValue: (name) => GM_deleteValue(name),
    listValues: typeof GM_listValues === 'function' ? () => GM_listValues() : undefined,
    onValueChange: typeof GM_addValueChangeListener === 'function' ? (name, listener) => GM_addValueChangeListener(name, listener) : undefined,
  });
}

/** Whether this host can provide persistent shared storage. */
export function hasHostBackend(): boolean {
  return hostBackend() !== null;
}
