// Where settings are kept, per host. Both keep one entry per setting, "kv:<name>", so the
// settings of BLACKBOX 4.3 to 5.1 are found where those releases left them.
const PREFIX = 'kv:';

export type Values = Record<string, string>;
export type Changes = Record<string, string | null>;

export interface SettingsBackend {
  load(keys: readonly string[]): Promise<Values>;
  /** null removes the setting; resolves once the host has it */
  write(key: string, value: string | null): Promise<void>;
  /** changes made by another tab or window of the game */
  watch(keys: readonly string[], onChange: (changes: Changes) => void): void;
}

interface ChromeArea {
  get(keys: string[], done: (found: Record<string, unknown>) => void): void;
  set(values: Record<string, unknown>, done?: () => void): void;
  remove(key: string, done?: () => void): void;
}
type ChromeChanges = Record<string, { newValue?: unknown }>;
export interface ChromeStorage {
  local?: ChromeArea;
  onChanged?: { addListener(listener: (changes: ChromeChanges, area: string) => void): void };
}

const textOrNull = (value: unknown): string | null => (typeof value === 'string' ? value : null);

/** The extension's own storage (needs the `storage` permission). */
export class ExtensionBackend implements SettingsBackend {
  constructor(private readonly area: ChromeArea, private readonly storage: ChromeStorage) {}

  load(keys: readonly string[]): Promise<Values> {
    return new Promise((resolve) => {
      this.area.get(keys.map((key) => PREFIX + key), (found) => {
        const values: Values = {};
        for (const key of keys) {
          const value = textOrNull(found?.[PREFIX + key]);
          if (value !== null) values[key] = value;
        }
        resolve(values);
      });
    });
  }

  write(key: string, value: string | null): Promise<void> {
    return new Promise((resolve) => {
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
declare const GM_addValueChangeListener: NonNullable<UserscriptApi['onValueChange']>;

/** The storage of the host BLACKBOX runs in; null in a widget, whose host keeps its settings. */
export function hostBackend(): SettingsBackend | null {
  const storage = (globalThis as { chrome?: { storage?: ChromeStorage } }).chrome?.storage;
  if (storage?.local) return new ExtensionBackend(storage.local, storage);
  if (typeof GM_getValue !== 'function' || typeof GM_setValue !== 'function' || typeof GM_deleteValue !== 'function') return null;
  return new UserscriptBackend({
    getValue: (name) => GM_getValue(name),
    setValue: (name, value) => GM_setValue(name, value),
    deleteValue: (name) => GM_deleteValue(name),
    onValueChange: typeof GM_addValueChangeListener === 'function' ? (name, listener) => GM_addValueChangeListener(name, listener) : undefined,
  });
}
