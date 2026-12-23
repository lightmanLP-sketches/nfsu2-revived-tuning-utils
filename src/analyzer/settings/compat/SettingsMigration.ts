// One versioned analyzer-settings migration. The saved settings carry the last
// applied settings version, so each step runs once and in version order.
import type { Settings } from '../../model';

export type SavedSettings = Record<string, unknown>;

export interface SettingsMigration {
  readonly version: number;
  readonly name: string;
  /** Rewrites the saved object in place; true when the step changed anything. */
  apply(settings: SavedSettings, defaults: Settings): boolean;
}
