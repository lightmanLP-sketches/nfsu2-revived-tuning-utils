// Host widget settings replace the recorder's localStorage options in the sandbox.
// `window.SLPTuningUtils_NFSU2Opts` is the existing seam the recorder already reads.
const THEMES = ['ug', 'map', 'min', 'retro', 'digi', 'claude'];

export function installWidgetSettings(ui: any): void {
  const api = (window as any).nfsu2Widget;
  if (!api || typeof api.on !== 'function') return;

  const apply = (settings: Record<string, any>): void => {
    const opts = ((window as any).SLPTuningUtils_NFSU2Opts ||= {});
    opts.autoStart = settings.auto_start === 'once' || settings.auto_start === 'always' ? settings.auto_start : 'off';
    opts.stopThrottle = Boolean(settings.stop_throttle);
    const seconds = Number(settings.stop_seconds);
    opts.stopSeconds = Number.isFinite(seconds) ? Math.min(60, Math.max(1, Math.round(seconds))) : 5;
    opts.saveFormat = settings.save_format === 'zip' || settings.save_format === 'jsonl' ? settings.save_format : 'csv';

    const theme = THEMES.includes(settings.theme) ? settings.theme : 'ug';
    const analyzerTheme = theme === 'map' ? 'menu' : theme;
    const common = (window as any).SLPTuningUtils_NFSU2Common;
    if (common && typeof common.set === 'function') {
      common.set('themeRec', theme);
      common.set('themeAnalyzer', analyzerTheme);
    } else {
      document.documentElement.setAttribute('data-bx-rec', theme);
    }
    window.dispatchEvent(new CustomEvent('nfsu2-blackbox-set-theme', {
      detail: { type: 'nfsu2-blackbox-set-theme', theme: analyzerTheme },
    }));

    const elements = ui && ui.elements;
    if (!elements) return;
    elements.stopCheckbox.checked = opts.stopThrottle;
    elements.stopSeconds.value = String(opts.stopSeconds);
    const radio = elements.autoRadios.find((el: HTMLInputElement) => el.value === opts.autoStart);
    if (radio && !radio.checked) radio.checked = true;
    if (typeof ui.updatePanel === 'function') ui.updatePanel();
  };

  apply(api.settings || {});
  api.on('settings', (settings: Record<string, any>) => apply(settings || {}));
}
