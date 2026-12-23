// Loading saved analyzer settings across releases. The visual defaults belong
// to the app, not to an old recording of them: when a release changes its look,
// old saved looks are migrated once while the rest of the user's setup stays.
import type { Settings } from '../model';
import { DEF } from './defaults';
import { underPresentNames } from './former-names';

/** The old analyzer's default accent, replaced by the theme's own accent. */
const OLD_DEFAULT_ACCENT = '#6f8cf0';

export interface SettingsMigration {
  settings: Partial<Settings>;
  /** True when an old visual version was reset and should be written back. */
  changed: boolean;
}

/**
 * Turn the raw `bbx-settings` JSON into settings for the current release.
 * `skin` is the persisted visual-settings version (see `DEF.skin`): a missing
 * or older version drops the saved theme and the old default accent so the
 * new look takes over, while a user-picked accent and custom theme survive.
 */
export function migrateSavedSettings(
  saved: unknown,
  defaults: Settings = DEF,
): SettingsMigration | null {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
  const source = saved as Record<string, unknown>;
  const version =
    typeof source.skin === 'number' && Number.isFinite(source.skin) ? source.skin : 0;
  const targetVersion = defaults.skin;
  const changed = version < targetVersion;
  const migrated = underPresentNames(source, defaults.cornerPlayer);
  if (changed) {
    delete migrated.theme;
    if (migrated.accent === OLD_DEFAULT_ACCENT) delete migrated.accent;
    migrated.skin = targetVersion;
  }
  return { settings: migrated as Partial<Settings>, changed };
}
