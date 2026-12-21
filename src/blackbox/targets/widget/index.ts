// Widget target: recorder panel only (the host draws the dock), sandbox hooks,
// and the analyzer in the dock document itself.
import { installWidgetHost } from './host';
import { createAnalyzerHost } from './analyzer-host';
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { startBlackbox } from '../../ui/start';

installWidgetHost();
loadInlineFonts();

const analyzerHost = createAnalyzerHost();

startBlackbox({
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
