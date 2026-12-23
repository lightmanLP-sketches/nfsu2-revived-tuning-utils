// Loading saved analyzer settings across releases. The visual defaults belong
// to the app, not to an old recording of them: when a release changes its look,
// old saved looks are migrated once while the rest of the user's setup stays.
import type { Settings } from '../model';
import { DEF } from './defaults';
import { SettingsCompatPipeline } from './compat/SettingsCompatPipeline';
import { formerSettingNamesV1 } from './compat/versions/v1/FormerSettingNamesV1';

export const settingsCompat = new SettingsCompatPipeline([formerSettingNamesV1]);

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
  const compat = settingsCompat.migrate(saved, defaults);
  if (!compat) return null;
  const migrated: Record<string, unknown> = { ...compat.settings };
  const version =
    typeof migrated.skin === 'number' && Number.isFinite(migrated.skin) ? migrated.skin : 0;
  const targetVersion = defaults.skin;
  let changed = compat.changed;
  if (version < targetVersion) {
    delete migrated.theme;
    if (migrated.accent === OLD_DEFAULT_ACCENT) delete migrated.accent;
    migrated.skin = targetVersion;
    changed = true;
  }
  return { settings: migrated as Partial<Settings>, changed };
}
