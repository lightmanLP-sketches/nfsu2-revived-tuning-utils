// Userscript target: panel + drag, CSP style adoption, Shadow DOM analyzer.
import cssText from '../../ui/panel.css';
import { installStyleShim } from '../../../lib/csp-style-shim';
import { startBlackbox } from '../../ui/start';
import { installBlackboxPanelDrag } from '../../ui/panel-drag';
import { open as openAnalyzer } from './viewer';

installStyleShim();

// The View always opens with the take in hand. Restoring every saved recording
// from IndexedDB first made each open wait for the whole library, and the take
// was written back again; the extension's embedded analyzer does not store
// takes either. So keep this in-page copy read-only: one take, no database.
(window as any).NFSU2_NO_STORE = true;

// The site blocks <style> elements; the shim above adopts this one as a
// constructable stylesheet instead of adding it to the DOM.
const style = document.createElement('style');
style.textContent = cssText;
document.documentElement.appendChild(style);

function downloadCsv(text: string, fileName: string): void {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  (document.body || document.documentElement).appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

const ui = startBlackbox({
  downloadCsv,
  askFileName: (suggested) => window.prompt('Enter a file name for the CSV:', suggested),
  openAnalyzer,
});

if (ui) installBlackboxPanelDrag(ui.panel);
