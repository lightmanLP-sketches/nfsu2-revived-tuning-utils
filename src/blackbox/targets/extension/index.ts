// Extension target: panel, drag/minimize, iframe analyzer viewer.
import { messageFiles } from '@nfsu2/common/i18n/files';
import { loadFonts } from '@nfsu2/common/ui/fonts';
import { LIVE_KEYS, RECORDER_KEYS } from '@nfsu2/common/storage/keys';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { extensionHostBackend } from '@nfsu2/common/storage/host/extension';
import { askTakeName, BrowserDownload } from '@nfsu2/common/io/BrowserDownload';
import { startBlackbox } from '../../ui/start';
import { installUpdater } from '../../ui/updater';
import { createExtensionViewer } from './viewer';
import { buildRecorderTelemetryViewAsync } from '../../recorder/RecorderTelemetry';


document.documentElement.setAttribute('data-slp-blackbox', '1');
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
    openAnalyzer: (prepare, name) => viewer?.open({ prepare, name }),
  }, { updater: installUpdater, loadMessages: messageFiles((path) => chrome.runtime.getURL(path)) });

  if (ui) {
    viewer = createExtensionViewer(ui.panel, () => {
      const take = ui.recorder.takeSnapshot();
      const name = ui.recorder.outputFileName();
      return {
        prepare: take ? () => buildRecorderTelemetryViewAsync(take, name || 'take.csv') : null,
        name,
      };
    });
  }
}

// The recorder also takes the live overlay's settings of older releases, and hands them over.
void settingsStorage.open([...RECORDER_KEYS, ...LIVE_KEYS], extensionHostBackend()).then(start);
