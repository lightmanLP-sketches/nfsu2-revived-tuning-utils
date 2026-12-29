// The one store for settings shared between modules: keys, themes (including custom
// ones), delta targets and open menu sections. Kept in the settings storage under STORE_KEY.
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { COMMON_STORE_KEY } from '@nfsu2/common/storage/keys';
import { isRecord } from '@nfsu2/common/settings/validation';
import { cleanTheme } from './themes';
import type { SettingsStore } from './contracts';

export const STORE_KEY = COMMON_STORE_KEY;

export const DEFAULTS: SettingsStore = {
  hotkey: 'KeyY',
  saveKey: 'KeyU',
  themeRec: 'ug',
  themeLive: 'ug',
  themeAnalyzer: 'ug',
  dTarget: 'best',
  dPick: '',
  dEnabled: true,
  dSave: true,
  dRoam: true,
  dRoamLaps: true,
  sizeCheck: true,
  bestCsv: true,
  bestFormat: 'auto',
  bestAuto: false,
  secFlash: true,
  autoUpdate: true,
  declutter: false,
  sec: {},
  customThemes: {},
};

const CUSTOM_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const THEME_VALUE = /^(c:[a-z0-9][a-z0-9-]{0,47}|[a-z0-9-]{1,24})$/;
const KEY_CODE = /^[A-Za-z0-9]{1,24}$/;
const SECTION_KEY = /^[a-z0-9-]{1,24}$/;
const BOOLEAN_KEYS = ['dEnabled', 'dSave', 'dRoam', 'dRoamLaps', 'sizeCheck', 'bestCsv', 'bestAuto', 'secFlash', 'autoUpdate', 'declutter'] as const;

function readJson(key: string): any {
  try { return JSON.parse(settingsStorage.getItem(key) || 'null'); } catch (_) { return null; }
}

/** Validates every value read from page storage or a shared settings file. */
export function checkStore(store: SettingsStore): SettingsStore {
  const own: SettingsStore['customThemes'] = {};
  if (isRecord(store.customThemes)) {
    Object.entries(store.customThemes).forEach(([id, theme]) => {
      if (!CUSTOM_ID.test(id)) return;
      try {
        own[id] = cleanTheme(Object.assign({}, theme, { kind: 'nfsu2-blackbox-theme' }));
      } catch (_) { /* Not a complete theme: leave it out. */ }
    });
  }
  store.customThemes = own;
  (['themeRec', 'themeLive', 'themeAnalyzer'] as const).forEach((key) => {
    const value = store[key];
    if (typeof value !== 'string' || !THEME_VALUE.test(value)
      || (value.startsWith('c:') && !own[value.slice(2)])) {
      store[key] = DEFAULTS[key];
    }
  });
  (['hotkey', 'saveKey'] as const).forEach((key) => {
    if (store[key] !== '' && (typeof store[key] !== 'string' || !KEY_CODE.test(store[key]))) {
      store[key] = DEFAULTS[key];
    }
  });
  if (!['best', 'ideal', 'newest', 'pick'].includes(store.dTarget)) store.dTarget = 'best';
  if (typeof store.dPick !== 'string' || !/^[\w-]{0,64}$/.test(store.dPick)) store.dPick = '';
  if (!['auto', 'csv', 'zip', 'jsonl'].includes(store.bestFormat)) store.bestFormat = 'auto';
  BOOLEAN_KEYS.forEach((key) => {
    if (typeof store[key] !== 'boolean') store[key] = DEFAULTS[key] as boolean;
  });
  if (!isRecord(store.sec)) store.sec = {};
  else Object.keys(store.sec).forEach((key) => {
    if (!SECTION_KEY.test(key)) delete store.sec[key];
    else store.sec[key] = Boolean(store.sec[key]);
  });
  Object.keys(store).forEach((key) => {
    if (!(key in DEFAULTS)) delete store[key];
  });
  return store;
}

/** Migrates legacy keys into the current store shape. */
function migrateCompatSettings(store: SettingsStore): void {
  const options = readJson('nfsu2-blackbox-opts') || {};
  const live = readJson('nfsu2-blackbox-live') || {};
  if (typeof options.hotkey === 'string') {
    store.hotkey = !options.v && options.hotkey === 'KeyT' ? 'KeyY' : options.hotkey;
  }
  if (options.theme) store.themeRec = options.theme;
  if (options.analyzerTheme) store.themeAnalyzer = options.analyzerTheme;
  if (live.theme) store.themeLive = live.theme;
  (['dTarget', 'dPick', 'dSave', 'sizeCheck'] as const).forEach((key) => {
    if (live[key] !== undefined) (store as any)[key] = live[key];
  });
}

export class SettingsRepository {
  readonly store: SettingsStore;

  constructor() {
    const store = Object.assign({}, DEFAULTS) as SettingsStore;
    const kept = readJson(STORE_KEY);
    if (kept) {
      Object.assign(store, kept);
      // Free-roam runs were removed in 3.0; their settings go with them.
      ['runKey', 'against', 'runCsv'].forEach((key) => delete store[key]);
    } else {
      migrateCompatSettings(store);
    }
    this.store = checkStore(store);
    this.save();
  }

  save(): void {
    try { settingsStorage.setItem(STORE_KEY, JSON.stringify(this.store)); } catch (_) { /* Session only. */ }
  }
}

export function loadStore(): { store: SettingsStore; save: () => void } {
  const repository = new SettingsRepository();
  return { store: repository.store, save: () => repository.save() };
}
