// Userscript target mountpoint: the shared store is IndexedDB on the game's
// origin. There is no synchronous manager storage call on the game's main thread;
// settings and records are both written through an asynchronous backend.
import { IndexedDbBackend } from '../IndexedDbBackend';
import type { SettingsBackend } from '../backends';

export function userscriptHostBackend(): SettingsBackend {
  return new IndexedDbBackend();
}
