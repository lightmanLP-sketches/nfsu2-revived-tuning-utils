// One-time move of settings and saved delta records from the old userscript
// manager storage (GM_*) into the new IndexedDB store. The target records which
// migration version it has already applied, so this runs once per account even
// when newer releases add more settings: old keys are copied, new-only keys stay
// as they are, and the version marker stops later launches from repeating the
// move.
import { DELTA_RECORD_PREFIX, SETTINGS_KEYS } from '../keys';
import type { SettingsBackend, Values } from '../backends';

export const SETTINGS_MIGRATION_VERSION = 2;
export const SETTINGS_MIGRATION_KEY = 'nfsu2-blackbox-storage-version';

export interface LegacySettingsReader {
  load(keys: readonly string[]): Promise<Values>;
  loadAll?(prefix: string): Promise<Values>;
  write(key: string, value: string | null): Promise<void>;
}

export class UserscriptGmSettingsMigration {
  constructor(
    private readonly legacy: LegacySettingsReader | null,
    private readonly target: SettingsBackend,
    private readonly version = SETTINGS_MIGRATION_VERSION,
  ) {}

  async run(): Promise<void> {
    const current = await this.target.load([SETTINGS_MIGRATION_KEY]);
    const applied = Number(current[SETTINGS_MIGRATION_KEY] ?? 0);
    if (Number.isFinite(applied) && applied >= this.version) return;
    if (this.legacy) {
      let old: Values = {};
      try {
        old = await this.legacy.load(SETTINGS_KEYS);
      } catch (_) {
        old = {};
      }
      for (const key of SETTINGS_KEYS) {
        const value = old[key];
        if (typeof value !== 'string') continue;
        await this.target.write(key, value);
        try {
          await this.legacy.write(key, null);
        } catch (_) { /* The copy is done; an undeletable old key is harmless. */ }
      }
      if (typeof this.legacy.loadAll === 'function') {
        let oldDeltas: Values = {};
        try {
          oldDeltas = await this.legacy.loadAll(DELTA_RECORD_PREFIX);
        } catch (_) {
          oldDeltas = {};
        }
        for (const [key, value] of Object.entries(oldDeltas)) {
          if (typeof value !== 'string') continue;
          await this.target.write(key, value);
          try {
            await this.legacy.write(key, null);
          } catch (_) { /* The copy is done; an undeletable old key is harmless. */ }
        }
      }
    }
    await this.target.write(SETTINGS_MIGRATION_KEY, String(this.version));
  }
}
