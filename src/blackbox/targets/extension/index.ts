// Extension target: panel, drag/minimize, iframe analyzer viewer.
import { loadFonts } from '../../../common/ui/fonts';
import { BrowserDownload } from '../../../common/io/BrowserDownload';
import { startBlackbox } from '../../ui/start';
import { createExtensionViewer } from './viewer';


// The fonts ship with the extension as files.
loadFonts((weight) =>
  fetch(chrome.runtime.getURL(`fonts/saira-semi-condensed-latin-${weight}-normal.woff2`)).then((r) => r.arrayBuffer())
);

let viewer: ReturnType<typeof createExtensionViewer> | null = null;

const ui = startBlackbox({
  downloadCsv: (text, fileName) => { void new BrowserDownload().saveText(text, fileName, 'text/csv;charset=utf-8'); },
  downloadZip: (bytes, fileName) => { void new BrowserDownload().saveBytes(bytes, fileName, 'application/zip'); },
  saveTakeFile: (options) => new BrowserDownload().saveTake(options),
  askFileName: (suggested) => window.prompt('Enter a file name for the CSV:', suggested),
  openAnalyzer: (csv, name) => viewer?.open({ csv, name }),
});

if (ui) {
  viewer = createExtensionViewer(ui.panel, () => ({
    csv: ui.recorder.state.csv,
    name: ui.recorder.outputFileName(),
  }));
}
