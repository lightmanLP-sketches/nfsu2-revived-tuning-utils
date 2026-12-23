// Updates: once each time BLACKBOX starts (the extension only; Tampermonkey keeps the
// userscript up to date itself), the version on the official GitHub page is compared
// with this one. When GitHub has a newer one, a row on the recorder says so, with the
// download and what to do with it. A browser extension cannot replace its own files, so
// installing stays two steps: unzip over the blackbox folder, then the ⟳ on the
// extension's card in chrome://extensions. Off with "Check for updates on launch"
// (the recorder's ⚙, under Reload BLACKBOX). Nothing is sent: it only reads two public files.
import { settingsStorage } from '../../common/storage/SettingsStorage';

export const REPO = 'lightmanLP-sketches/nfsu2-revived-tuning-utils';
const MANIFEST_URL = `https://raw.githubusercontent.com/${REPO}/master/src/blackbox/manifest.json`;
export const DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/nfsu2-blackbox-extension.zip`;
export const PAGE_URL = `https://github.com/${REPO}/releases/latest`;

/** -1, 0 or 1: "4.1.0" against "4.10" and so on, number by number */
export function compareVersions(a: string, b: string): number {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

const VERSION_RE = /^\d{1,4}(\.\d{1,4}){0,3}$/;

export class UpdateBanner {
  private readonly panel: HTMLElement;
  private readonly currentVersion: string;

  constructor(panel: HTMLElement, currentVersion: string) {
    this.panel = panel;
    this.currentVersion = currentVersion;
  }

  install(): void {
    if (this.panel.querySelector('.bx-updrow')) return;
    const row = document.createElement('div');
    row.className = 'bx-updrow';
    row.hidden = true;
    row.addEventListener('mousedown', (event) => event.preventDefault());
    this.panel.appendChild(row);
    this.row = row;
    // once, shortly after the game page has settled
    setTimeout(() => { void this.check(); }, 4000);
  }

  private row: HTMLElement | null = null;

  private show(latest: string): void {
    const row = this.row;
    if (!row) return;
    const common = window.SLPTuningUtils_NFSU2Common;
    // add-ons this build has (the official download has none)
    const addons: string[] = Array.isArray(window.SLPTuningUtils_NFSU2Addons) ? window.SLPTuningUtils_NFSU2Addons : [];
    row.innerHTML = '';
    const text = document.createElement('div');
    text.className = 'bxu-text';
    const heading = document.createElement('b');
    heading.textContent = `⬆ BLACKBOX ${latest} is out`;
    const version = document.createElement('span');
    version.textContent = ` (you have ${this.currentVersion})`;
    const steps = document.createElement('i');
    steps.textContent = `Back up → Download → unzip over your blackbox folder → ⟳ in chrome://extensions${addons.length ? ` (it has no ${addons.join(', ')}: add ${addons.length > 1 ? 'them' : 'it'} again after)` : ''}`;
    text.append(heading, version, steps);

    const buttons = document.createElement('div');
    buttons.className = 'bx-row bxu-buttons';
    const addButton = (label: string, title: string, action: () => void): void => {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.textContent = label;
      button.title = title;
      button.addEventListener('click', action);
      buttons.appendChild(button);
    };
    if (common && common.exportAll) {
      addButton('Back up', 'First: save every setting, your themes and all your delta times to one file (Settings file → Export), in case something goes wrong; Import brings it all back', () => { common.exportAll(); });
    }
    addButton('Download', 'The new version as a zip, from the official GitHub page', () => { window.open(DOWNLOAD_URL, '_blank', 'noopener'); });
    addButton("What's new", 'The release on GitHub', () => { window.open(PAGE_URL, '_blank', 'noopener'); });
    addButton('Later', 'Hide this until BLACKBOX starts again', () => this.hide());
    addButton('Skip', `Do not tell me about ${latest} again`, () => {
      try { settingsStorage.setItem('nfsu2-blackbox-skip-version', latest); } catch (_) { /* this time only */ }
      this.hide();
    });
    row.append(text, buttons);
    row.hidden = false;
    this.panel.dispatchEvent(new CustomEvent('bx-refit'));
  }

  private hide(): void {
    if (this.row) this.row.hidden = true;
    this.panel.dispatchEvent(new CustomEvent('bx-refit'));
  }

  private async check(): Promise<void> {
    const common = window.SLPTuningUtils_NFSU2Common;
    if (common && common.get('autoUpdate') === false) return;
    try {
      const response = await fetch(MANIFEST_URL, { cache: 'no-store', credentials: 'omit' });
      if (!response.ok) return;
      const manifest = await response.json();
      const latest = manifest && typeof manifest.version === 'string' && VERSION_RE.test(manifest.version) ? manifest.version : '';
      if (!latest || compareVersions(latest, this.currentVersion) <= 0) return;
      let skipped = '';
      try { skipped = settingsStorage.getItem('nfsu2-blackbox-skip-version') || ''; } catch (_) { /* none */ }
      if (skipped === latest) return;
      this.show(latest);
    } catch (_) { /* offline, or GitHub is away: next launch */ }
  }
}

export function installUpdater(): void {
  const panel = document.getElementById('nfsu2-blackbox') as HTMLElement | null;
  if (!panel) return;
  let currentVersion = '';
  try { currentVersion = chrome.runtime.getManifest().version; } catch (_) { return; }   // not the extension
  new UpdateBanner(panel, currentVersion).install();
}
