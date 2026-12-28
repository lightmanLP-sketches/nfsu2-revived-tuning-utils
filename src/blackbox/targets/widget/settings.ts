// Host widget settings replace the recorder's own stored options in the sandbox.
// `window.SLPTuningUtils_NFSU2Opts` is the existing seam the recorder already reads.
import type { BlackboxUi } from '../../ui/control';
import { widgetApi } from '@nfsu2/common/widget-api';
import { isWidgetCorner, placeInCorner } from '@nfsu2/common/ui/widget-corner';

const THEMES = ['ug', 'map', 'min', 'retro', 'digi', 'claude'];

function settingsRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

export function installWidgetSettings(ui: BlackboxUi): void {
  const api = widgetApi();
  if (!api || typeof api.on !== 'function') return;

  const apply = (input: unknown): void => {
    const settings = settingsRecord(input);
    placeInCorner(ui.panel, isWidgetCorner(settings.corner) ? settings.corner : 'top-left');
    const options = (window.SLPTuningUtils_NFSU2Opts ||= {});
    options.autoStart = settings.auto_start === 'once' || settings.auto_start === 'always' ? settings.auto_start : 'off';
    options.stopThrottle = Boolean(settings.stop_throttle);
    const seconds = Number(settings.stop_seconds);
    options.stopSeconds = Number.isFinite(seconds) ? Math.min(60, Math.max(1, Math.round(seconds))) : 5;
    options.saveFormat = settings.save_format === 'csv' || settings.save_format === 'jsonl' ? settings.save_format : 'zip';
    const bestFormat = settings.best_format === 'csv' || settings.best_format === 'zip' || settings.best_format === 'jsonl'
      ? settings.best_format : 'auto';

    const wantedTheme = typeof settings.theme === 'string' ? settings.theme : '';
    const theme = THEMES.includes(wantedTheme) ? wantedTheme : 'ug';
    const analyzerTheme = theme === 'map' ? 'menu' : theme;
    const common = window.SLPTuningUtils_NFSU2Common;
    if (common && typeof common.set === 'function') {
      common.set('themeRec', theme);
      common.set('themeAnalyzer', analyzerTheme);
      if (common.get('bestFormat') !== bestFormat) common.set('bestFormat', bestFormat);
    } else {
      document.documentElement.setAttribute('data-bx-rec', theme);
    }
    window.dispatchEvent(new CustomEvent('nfsu2-blackbox-set-theme', {
      detail: { type: 'nfsu2-blackbox-set-theme', theme: analyzerTheme },
    }));

    const elements = ui.elements;
    elements.stopCheckbox.checked = Boolean(options.stopThrottle);
    elements.stopSeconds.value = String(options.stopSeconds ?? 5);
    const radio = elements.autoRadios.find((element) => element.value === options.autoStart);
    if (radio && !radio.checked) radio.checked = true;
    ui.updatePanel();
  };

  apply(api.settings);
  api.on('settings', (settings) => apply(settings));
}
