// Settings compat: applies versioned migrations to saved analyzer settings.
import type { Settings } from '../../model';
import type { SavedSettings, SettingsMigration } from './SettingsMigration';

/** The newest settings-compat version; bump it when a migration is added. */
export const SETTINGS_COMPAT_VERSION = 1;

export interface SettingsCompatResult {
  settings: Partial<Settings>;
  changed: boolean;
}

export class SettingsCompatPipeline {
  constructor(private readonly migrations: readonly SettingsMigration[]) {}

  migrate(saved: unknown, defaults: Settings): SettingsCompatResult | null {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
    const settings: SavedSettings = { ...(saved as SavedSettings) };
    const savedVersion = this.versionOf(settings);
    let changed = false;
    for (const migration of [...this.migrations].sort((a, b) => a.version - b.version)) {
      if (migration.version <= savedVersion) continue;
      if (migration.apply(settings, defaults)) changed = true;
    }
    if (savedVersion !== SETTINGS_COMPAT_VERSION) {
      settings.settingsVersion = SETTINGS_COMPAT_VERSION;
      changed = true;
    }
    return { settings: settings as Partial<Settings>, changed };
  }

  private versionOf(settings: SavedSettings): number {
    const version = settings.settingsVersion;
    return typeof version === 'number' && Number.isFinite(version) ? version : 0;
  }
}
