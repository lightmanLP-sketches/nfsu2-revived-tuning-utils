// Widget target: a small interactive overlay panel, host widget settings, and the
// analyzer in the widget's host-framed modal for the take recorded in this session.
import { LazyWidgetAnalyzerHost } from './analyzer-loader';
import { installWidgetHost } from './host';
import { installWidgetSettings } from './settings';
import { installLapDeltaView } from './lap-delta-view';
import { loadInlineFonts } from '@nfsu2/common/ui/fonts-inline';
import { packedMessages } from '@nfsu2/common/i18n/packed';
import { followSiteLanguage } from '@nfsu2/common/i18n/widget-language';
import { widgetApi } from '@nfsu2/common/widget-api';
import { startBlackbox } from '../../ui/start';

installWidgetHost();
loadInlineFonts();

const api = widgetApi();
// a chunk of its own: only a site in another language reads it
const language = followSiteLanguage(api, async (language) => packedMessages((await import('virtual:locales')).default)(language));
const analyzerHost = new LazyWidgetAnalyzerHost();

const ui = startBlackbox({
  downloadCsv: (text, fileName) => {
    window.SLPTuningUtils_NFSU2DeliverCsv?.(text, fileName);
  },
  downloadZip: (bytes, fileName) => {
    window.SLPTuningUtils_NFSU2DeliverFile?.(bytes, fileName);
  },
  downloadJsonl: (text, fileName) => {
    window.SLPTuningUtils_NFSU2DeliverJsonl?.(text, fileName);
  },
  askFileName: (suggested) => suggested,
  openAnalyzer: (prepare, name) => analyzerHost.open(prepare, name),
}, { live: false, drag: false, optionsMenu: false });

if (ui) {
  // The attribute is only measured again when the style, class or hidden changes. This panel
  // also grows by itself (its fonts arrive, the stats and the ticks fill in), which left the
  // site with a box smaller than the panel: observing it follows the size too (REG-90008).
  if (api?.observeInteractive) api.observeInteractive(ui.panel);
  else ui.panel.setAttribute('data-widget-interactive', '');
  const lapDeltaView = installLapDeltaView(ui.panel);
  installWidgetSettings(ui, language, () => lapDeltaView.refresh());
  // Recording ticks must not keep keyboard focus away from the game: blur after
  // a click and hand focus back to the host canvas.
  const releaseFocus = (): void => api?.releaseFocus?.();
  ui.panel.querySelectorAll<HTMLInputElement>('.bx-auto input').forEach((input) => {
    input.addEventListener('change', releaseFocus);
    input.addEventListener('click', releaseFocus);
  });
  api?.refreshInteractive?.();
  void document.fonts?.ready.then(() => api?.refreshInteractive?.());
}
