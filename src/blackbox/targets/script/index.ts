// Userscript target: panel + drag, CSP style adoption, Shadow DOM analyzer.
import cssText from '../../../common/ui/panel.css';
import { installStyleShim } from '../../../common/ui/csp-style-shim';
import { loadInlineFonts } from '../../../common/ui/fonts-inline';
import { BrowserDownload } from '../../../common/io/BrowserDownload';
import { startBlackbox } from '../../ui/start';
import { open as openAnalyzer } from './viewer';

installStyleShim();
loadInlineFonts();

// The View always opens with the take in hand. Restoring every saved recording
// from IndexedDB first made each open wait for the whole library, and the take
// was written back again; the extension's embedded analyzer does not store
// takes either. So keep this in-page copy read-only: one take, no database.
(window as any).SLPTuningUtils_NFSU2_NO_STORE = true;

// The site blocks <style> elements; the shim above adopts this one as a
// constructable stylesheet instead of adding it to the DOM.
const style = document.createElement('style');
style.textContent = cssText;
document.documentElement.appendChild(style);


const ui = startBlackbox({
  downloadCsv: (text, fileName) => { void new BrowserDownload().saveText(text, fileName, 'text/csv;charset=utf-8'); },
  downloadZip: (bytes, fileName) => { void new BrowserDownload().saveBytes(bytes, fileName, 'application/zip'); },
  saveTakeFile: (options) => new BrowserDownload().saveTake(options),
  askFileName: (suggested) => window.prompt('Enter a file name for the CSV:', suggested),
  openAnalyzer,
});

