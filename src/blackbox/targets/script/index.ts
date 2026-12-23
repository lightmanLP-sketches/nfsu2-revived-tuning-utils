// Userscript target: panel + drag, CSP style adoption, Shadow DOM analyzer.
import cssText from '../../../common/ui/panel.css';
import { installStyleShim } from '../../../common/ui/csp-style-shim';
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { BrowserDownload } from '../../../common/io/BrowserDownload';
import { LIVE_KEYS, RECORDER_KEYS } from '../../../common/storage/keys';
import { settingsStorage } from '../../../common/storage/SettingsStorage';
import { startBlackbox } from '../../ui/start';
import { open as openAnalyzer } from './viewer';

installStyleShim();
loadInlineFonts();

// The site blocks <style> elements; the shim above adopts this one as a
// constructable stylesheet instead of adding it to the DOM.
const style = document.createElement('style');
style.textContent = cssText;
document.documentElement.appendChild(style);

function start(): void {
  startBlackbox({
    downloadCsv: (text, fileName) => { void new BrowserDownload().saveText(text, fileName, 'text/csv;charset=utf-8'); },
    downloadZip: (bytes, fileName) => { void new BrowserDownload().saveBytes(bytes, fileName, 'application/zip'); },
    saveTakeFile: (options) => new BrowserDownload().saveTake(options),
    askFileName: (suggested) => window.prompt('Enter a file name for the CSV:', suggested),
    openAnalyzer,
  });
}

// The recorder also takes the live overlay's settings of older releases, and hands them over.
void settingsStorage.open([...RECORDER_KEYS, ...LIVE_KEYS]).then(start);
