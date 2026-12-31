// Userscript target: panel + drag, CSP style adoption, Shadow DOM analyzer.
import PACKED_LOCALES from 'virtual:locales';
import { packedMessages } from '@nfsu2/common/i18n/packed';
import cssText from '@nfsu2/common/ui/panel.css';
import { installStyleShim } from '@nfsu2/common/ui/csp-style-shim';
import { loadInlineFonts } from '@nfsu2/common/ui/fonts-inline';
import { askTakeName, BrowserDownload } from '@nfsu2/common/io/BrowserDownload';
import { LIVE_KEYS, RECORDER_KEYS } from '@nfsu2/common/storage/keys';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { userscriptHostBackend } from '@nfsu2/common/storage/host/userscript';
import { installProfiler } from '@nfsu2/common/diag/ProfilerMonitor';
import { startBlackbox } from '../../ui/start';
import { open as openAnalyzer } from './viewer';

document.documentElement.setAttribute('data-slp-blackbox', '1');
installStyleShim();
loadInlineFonts();
if (__PROFILE__) installProfiler('blackbox');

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
    askFileName: askTakeName,
    openAnalyzer,
  }, { loadMessages: packedMessages(PACKED_LOCALES) });
}

// The recorder also takes the live overlay's settings of older releases, and hands them over.
void settingsStorage.open([...RECORDER_KEYS, ...LIVE_KEYS], userscriptHostBackend()).then(start);
