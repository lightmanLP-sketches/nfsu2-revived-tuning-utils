// Widget target: recorder panel only (the host draws the dock), sandbox hooks,
// and the analyzer in the dock document itself.
import { installWidgetHost } from './host';
import { createAnalyzerHost } from './analyzer-host';
import { startBlackbox } from '../../ui/start';

installWidgetHost();

const analyzerHost = createAnalyzerHost();

startBlackbox({
  downloadCsv: (text, fileName) => {
    (window as any).NFSU2DeliverCsv?.(text, fileName);
  },
  askFileName: (suggested) => suggested,
  openAnalyzer: (csv, name) => analyzerHost(csv, name),
});
