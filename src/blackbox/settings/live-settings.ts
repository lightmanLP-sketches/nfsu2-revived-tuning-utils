// The live overlay's settings, as the recorder sees them. The overlay keeps its own; while
// it is not there (not installed, or not started yet) the recorder holds them for it: those
// of releases that had one storage for both tools, and those of an imported settings file.
import { readLiveSettings, writeLiveSettings } from '../../common/page-api';
import { LIVE_KEYS } from '../../common/storage/keys';
import { settingsStorage } from '../../common/storage/SettingsStorage';

function heldSettings(): Record<string, string> {
  const held: Record<string, string> = {};
  for (const key of LIVE_KEYS) {
    const value = settingsStorage.getItem(key);
    if (value !== null) held[key] = value;
  }
  return held;
}

/** The held settings, for the overlay to keep from now on. */
export function giveHeldLiveSettings(): Record<string, string> {
  const held = heldSettings();
  for (const key of Object.keys(held)) settingsStorage.removeItem(key);
  return held;
}

export const liveSettings = (): Record<string, string> => ({ ...heldSettings(), ...readLiveSettings() });

export function setLiveSetting(key: string, value: string | null): void {
  if (writeLiveSettings({ [key]: value })) return;
  if (value === null) settingsStorage.removeItem(key);
  else settingsStorage.setItem(key, value);
}

export const isLiveKey = (key: string): boolean => (LIVE_KEYS as readonly string[]).includes(key);
