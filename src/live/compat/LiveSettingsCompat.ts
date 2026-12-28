// Brings overlay settings saved by an older version to the current one, step by step.
// Used for the stored settings and for settings that arrive from another tab or an import.

export const LIVE_SETTINGS_VERSION = 4;

const DROPPED_BEFORE_V3 = ['theme', 'against', 'runKey', 'sizeCheck', 'dTarget', 'dPick', 'dSave', 'lead'];
const OLD_BACKGROUND = 0.6;

const share = (value: unknown, fallback: number): number =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : fallback;

function toV3(settings: Record<string, unknown>): void {
  if (!settings.v && Array.isArray(settings.show)) settings.show = ['delta', 'cue', ...settings.show];
  settings.fps = 'game';
  DROPPED_BEFORE_V3.forEach((key) => delete settings[key]);
  if (Array.isArray(settings.show)) settings.show = settings.show.filter((id) => id !== 'rec');
}

/**
 * See-through (`alpha`) and Backing (`plate`) both darkened the background, one layer over the
 * other. `backing` is what the two made together; `opacity` now fades the whole widget.
 */
function toV4(settings: Record<string, unknown>): void {
  if (settings.alpha !== undefined || settings.plate !== undefined) {
    const together = 1 - (1 - share(settings.alpha, OLD_BACKGROUND)) * (1 - share(settings.plate, 0));
    settings.backing = Math.round(together * 20) / 20;
    settings.opacity = 1;
  }
  delete settings.alpha;
  delete settings.plate;
}

export function upgradeLiveSettings(saved: Record<string, unknown>): Record<string, unknown> {
  const settings = { ...saved };
  const version = Number(settings.v ?? 0);
  if (version < 3) toV3(settings);
  if (version < 4) toV4(settings);
  settings.v = LIVE_SETTINGS_VERSION;
  return settings;
}
