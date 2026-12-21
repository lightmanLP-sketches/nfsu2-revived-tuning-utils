// Widget target: a small interactive overlay panel, host widget settings, and the
// analyzer in the widget's host-framed modal for the take recorded in this session.
import { installWidgetHost } from './host';
import { createAnalyzerHost } from './analyzer-host';
import { installWidgetSettings } from './settings';
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { startBlackbox } from '../../ui/start';

installWidgetHost();
loadInlineFonts();

const api = (window as any).nfsu2Widget;
const analyzerHost = createAnalyzerHost();

const ui = startBlackbox({
  downloadCsv: (text, fileName) => {
    (window as any).SLPTuningUtils_NFSU2DeliverCsv?.(text, fileName);
  },
  downloadZip: (bytes, fileName) => {
    (window as any).SLPTuningUtils_NFSU2DeliverFile?.(bytes, fileName);
  },
  downloadJsonl: (text, fileName) => {
    (window as any).SLPTuningUtils_NFSU2DeliverJsonl?.(text, fileName);
  },
  askFileName: (suggested) => suggested,
  openAnalyzer: (csv, name) => analyzerHost(csv, name),
}, { live: false, drag: false });

if (ui) {
  ui.panel.setAttribute('data-widget-interactive', '');
  installWidgetSettings(ui);
  api?.refreshInteractive?.();
}
