// Every setting the tools remember. The recorder and the live overlay are separate
// extensions (and userscripts), but they share one storage: the recorder owns it
// and the live overlay reaches it through the page bridge. Keys are never split by
// site or game version; a record that needs scoping carries that flag itself.
export const RECORDER_KEYS = [
  'nfsu2-blackbox-common', 'nfsu2-blackbox-opts', 'nfsu2-blackbox-panel', 'nfsu2-blackbox-view',
  'nfsu2-blackbox-autostop', 'nfsu2-blackbox-hello', 'nfsu2-blackbox-skip-version',
  'nfsu2-blackbox-delta-save', 'nfsu2-blackbox-best',
  'nfsu2-blackbox-sizecheck', 'nfsu2-blackbox-sizecheck-dev',
  // the analyzer when it runs inside the shared storage
  'bbx-settings',
] as const;

export const LIVE_KEYS = [
  'nfsu2-blackbox-live', 'nfsu2-blackbox-braking', 'nfsu2-blackbox-live-presets',
  'nfsu2-blackbox-dev', 'nfsu2-blackbox-dev-text-all',
] as const;

export const SETTINGS_KEYS = [...RECORDER_KEYS, ...LIVE_KEYS] as const;

export const COMMON_STORE_KEY = 'nfsu2-blackbox-common';
export const LIVE_STORE_KEY = 'nfsu2-blackbox-live';
export const BRAKING_KEY = 'nfsu2-blackbox-braking';
export const SIZE_CHECK_KEY = 'nfsu2-blackbox-sizecheck';
export const SIZE_CHECK_DEV_KEY = 'nfsu2-blackbox-sizecheck-dev';
export const DELTA_SAVE_KEY = 'nfsu2-blackbox-delta-save';
export const BEST_KEY = 'nfsu2-blackbox-best';
/** Prefix of saved delta laps and free-roam stretches in the shared store. */
export const DELTA_RECORD_PREFIX = 'record:delta:';

/** Keys Reset all restores to their initial values (delta laps and themes are kept). */
export const RESET_KEYS = [
  'nfsu2-blackbox-opts', LIVE_STORE_KEY, 'nfsu2-blackbox-panel',
  'nfsu2-blackbox-view', 'nfsu2-blackbox-autostop', 'nfsu2-blackbox-hello',
  BRAKING_KEY, 'bbx-settings', COMMON_STORE_KEY,
] as const;

const RESET_SET = new Set<string>(RESET_KEYS);
const LIVE_SET = new Set<string>(LIVE_KEYS);
const SETTINGS_SET = new Set<string>(SETTINGS_KEYS);

export const isLiveKey = (key: string): boolean => LIVE_SET.has(key);
export const isSettingKey = (key: string): boolean => SETTINGS_SET.has(key);

/** Keys that belong in a settings backup file (everything except the size-check stamp). */
export function isExportableSettingKey(key: string): boolean {
  if (key === SIZE_CHECK_KEY || key === SIZE_CHECK_DEV_KEY) return false;
  return (key.startsWith('nfsu2-blackbox') || key === 'bbx-settings') && (SETTINGS_SET.has(key) || key === COMMON_STORE_KEY);
}

/** Keys accepted when importing a settings file: resettable keys plus delta preferences. */
export function isImportableSettingKey(key: string): boolean {
  return RESET_SET.has(key) || key === DELTA_SAVE_KEY || key === BEST_KEY;
}

