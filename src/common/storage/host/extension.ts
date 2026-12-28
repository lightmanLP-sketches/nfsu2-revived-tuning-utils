// Extension target mountpoint: the shared store is chrome.storage.local.
import { ExtensionBackend, type ChromeStorage, type SettingsBackend } from '../backends';

interface ExtensionGlobals {
  chrome?: { storage?: ChromeStorage };
  browser?: { storage?: ChromeStorage };
}

export function extensionHostBackend(): SettingsBackend {
  const storage = (globalThis as ExtensionGlobals).chrome?.storage ?? (globalThis as ExtensionGlobals).browser?.storage;
  if (!storage?.local) throw new Error('extension storage is unavailable');
  return new ExtensionBackend(storage.local, storage);
}
