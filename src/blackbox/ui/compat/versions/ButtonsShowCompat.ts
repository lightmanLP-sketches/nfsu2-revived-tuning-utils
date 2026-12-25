import type { SavedRecorderOptions } from '../RecorderOptionsMigration';

/** The saved show flags are the old three-button Buttons preset. */
export function hasButtonsShowCompat(options: SavedRecorderOptions): boolean {
  const show = options.show;
  if (!show || typeof show !== 'object' || Array.isArray(show)) return false;
  const flags = show as Record<string, unknown>;
  return flags.csv === true && flags.view === true && flags.live === true
    && !flags.stats && !flags.car && !flags.autos;
}
