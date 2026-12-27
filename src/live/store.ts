// The overlay's own settings (what to show, looks, layout, position), kept in the
// shared settings storage under STORE_KEY. Validated against untrusted/old values.
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import type { LivePosition, LiveSettings } from './types';
import { isNumberInRange, isRecord } from '@nfsu2/common/settings/validation';
import { LIVE_STORE_KEY } from '@nfsu2/common/storage/keys';

export const STORE_KEY = LIVE_STORE_KEY;

const PART_ID = /^[a-z0-9-]{1,32}$/;

function cleanPositions(value: unknown): Record<string, LivePosition> {
  const positions: Record<string, LivePosition> = {};
  if (!isRecord(value)) return positions;
  for (const [id, position] of Object.entries(value)) {
    if (!PART_ID.test(id) || !isRecord(position)) continue;
    if (isNumberInRange(position.x, -10000, 100000) && isNumberInRange(position.y, -10000, 100000)) {
      positions[id] = { x: position.x, y: position.y };
    }
  }
  return positions;
}

function cleanNumbers(value: unknown, minimum: number, maximum: number): Record<string, number> {
  const numbers: Record<string, number> = {};
  if (!isRecord(value)) return numbers;
  for (const [id, number] of Object.entries(value)) {
    if (PART_ID.test(id) && isNumberInRange(number, minimum, maximum)) numbers[id] = number;
  }
  return numbers;
}

function cleanStyles(value: unknown): Record<string, string> {
  const styles: Record<string, string> = {};
  if (!isRecord(value)) return styles;
  for (const [id, look] of Object.entries(value)) {
    if (PART_ID.test(id) && typeof look === 'string' && PART_ID.test(look)) styles[id] = look;
  }
  return styles;
}

function cleanSections(value: unknown): Record<string, boolean> {
  const sections: Record<string, boolean> = {};
  if (!isRecord(value)) return sections;
  for (const [id, open] of Object.entries(value)) {
    if (PART_ID.test(id)) sections[id] = Boolean(open);
  }
  return sections;
}

function validateState(state: LiveSettings, presets: Record<string, string[]>): void {
  const defaults = { x: null, y: null, w: 260, columns: 1, fps: 'game', outline: 'normal', plate: 0, alpha: 0.6 } as const;
  const booleanKeys = ['open', 'locked', 'noSpeedo', 'borderless', 'bare', 'free', 'reversed'] as const;
  for (const key of booleanKeys) {
    if (typeof state[key] !== 'boolean') state[key] = false;
  }
  if (typeof state.fitHint !== 'boolean') state.fitHint = true;
  for (const key of ['x', 'y'] as const) {
    if (state[key] !== null && !isNumberInRange(state[key], -10000, 100000)) state[key] = null;
  }
  if (!isNumberInRange(state.w, 80, 2000)) state.w = defaults.w;
  if (!isNumberInRange(state.alpha, 0, 1)) state.alpha = defaults.alpha;
  if (state.columns !== 1 && state.columns !== 2) state.columns = 1;
  if (typeof state.fps !== 'string' || !/^[a-z0-9]{1,8}$/.test(state.fps)) state.fps = defaults.fps;
  if (typeof state.outline !== 'string' || !/^[a-z]{1,12}$/.test(state.outline)) state.outline = defaults.outline;
  if (!isNumberInRange(state.plate, 0, 1)) state.plate = 0;
  if (!isNumberInRange(state.rpmComplementary, 0, 13000)) state.rpmComplementary = 0;
  if (!isNumberInRange(state.rpmYellow, 0, 13000)) state.rpmYellow = 0;
  if (!isNumberInRange(state.rpmRed, 0, 13000)) state.rpmRed = 0;
  state.show = Array.isArray(state.show)
    ? state.show.filter((id): id is string => typeof id === 'string' && PART_ID.test(id))
    : presets.Racing.slice();
  state.pos = cleanPositions(state.pos);
  state.wscale = cleanNumbers(state.wscale, 0.1, 10);
  state.style = cleanStyles(state.style);
  state.sec = cleanSections(state.sec);
}

export class LiveSettingsStore {
  readonly state: LiveSettings;

  constructor(private readonly presets: Record<string, string[]>) {
    this.state = {
      open: false,
      locked: false,
      x: null,
      y: null,
      w: 260,
      alpha: 0.6,
      columns: 1,
      fps: 'game',
      noSpeedo: false,
      v: 3,
      sec: { parts: true },
      show: presets.Racing.slice(),
      borderless: false,
      bare: false,
      outline: 'normal',
      plate: 0,
      free: false,
      reversed: false,
      rpmComplementary: 0,
      rpmYellow: 0,
      rpmRed: 0,
      pos: {},
      wscale: {},
      style: {},
      fitHint: true,
    };
    this.load();
    validateState(this.state, presets);
  }

  private load(): void {
    try {
      const parsed: unknown = JSON.parse(settingsStorage.getItem(STORE_KEY) ?? '');
      if (!isRecord(parsed)) return;
      const kept = parsed;
      if (!kept.v && Array.isArray(kept.show)) kept.show = ['delta', 'cue', ...kept.show];
      if (Number(kept.v ?? 0) < 3) {
        kept.fps = 'game';
        ['theme', 'against', 'runKey', 'sizeCheck', 'dTarget', 'dPick', 'dSave', 'lead'].forEach((key) => delete kept[key]);
        if (Array.isArray(kept.show)) kept.show = kept.show.filter((id) => id !== 'rec');
      }
      Object.assign(this.state, kept, { v: 3 });
    } catch {
      // Defaults.
    }
  }

  save = (): void => {
    try {
      settingsStorage.setItem(STORE_KEY, JSON.stringify(this.state));
    } catch {
      // Session only.
    }
  };

  /** Takes settings saved by another tab/window, keeping whether this overlay is open. */
  adopt = (text: string): boolean => {
    try {
      const parsed: unknown = JSON.parse(text);
      if (!isRecord(parsed)) return false;
      const next = Object.assign({}, this.state, parsed, { open: this.state.open, v: 3 }) as LiveSettings;
      validateState(next, this.presets);
      Object.assign(this.state, next);
      return true;
    } catch {
      return false;
    }
  };
}

export function loadState(presets: Record<string, string[]>): LiveSettingsStore {
  return new LiveSettingsStore(presets);
}
