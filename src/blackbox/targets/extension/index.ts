// Extension target: panel, drag/minimize, iframe analyzer viewer.
import { loadFonts } from '@nfsu2/common/ui/fonts';
import { LIVE_KEYS, RECORDER_KEYS } from '@nfsu2/common/storage/keys';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { askTakeName, BrowserDownload } from '@nfsu2/common/io/BrowserDownload';
import { startBlackbox } from '../../ui/start';
import { createExtensionViewer } from './viewer';


// The fonts ship with the extension as files.
loadFonts((weight) =>
  fetch(chrome.runtime.getURL(`fonts/saira-semi-condensed-latin-${weight}-normal.woff2`)).then((r) => r.arrayBuffer())
);

let viewer: ReturnType<typeof createExtensionViewer> | null = null;

function start(): void {
  const ui = startBlackbox({
    downloadCsv: (text, fileName) => { void new BrowserDownload().saveText(text, fileName, 'text/csv;charset=utf-8'); },
    downloadZip: (bytes, fileName) => { void new BrowserDownload().saveBytes(bytes, fileName, 'application/zip'); },
    saveTakeFile: (options) => new BrowserDownload().saveTake(options),
    askFileName: askTakeName,
    openAnalyzer: (csv, name) => viewer?.open({ csv, name }),
  });

  if (ui) {
    viewer = createExtensionViewer(ui.panel, () => ({
      csv: ui.recorder.state.csv,
      name: ui.recorder.outputFileName(),
    }));
  }
}

// The recorder also takes the live overlay's settings of older releases, and hands them over.
void settingsStorage.open([...RECORDER_KEYS, ...LIVE_KEYS]).then(start);
