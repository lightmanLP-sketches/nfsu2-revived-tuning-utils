// The Settings file section of the recorder's menu: Export (every setting, custom
// themes and saved delta times in one file), Import and Reset all.
import type { SettingsContext, MenuClassNames } from './contracts';
import { settingsStorage } from '../../common/storage/SettingsStorage';
import { isLiveKey, liveSettings, setLiveSetting } from './live-settings';
import { STORE_KEY } from './store';
import { say, pickJson } from './util';
import { lapOk } from '../recorder/LapRecordGuard';

// Settings kept under their own keys that Reset all puts back as they came.
export const RESET_KEYS = [
  'nfsu2-blackbox-opts', 'nfsu2-blackbox-live', 'nfsu2-blackbox-panel',
  'nfsu2-blackbox-view', 'nfsu2-blackbox-autostop', 'nfsu2-blackbox-hello',
  'nfsu2-blackbox-braking', 'bbx-settings', STORE_KEY,
];

/** A setting goes to the tool it belongs to; null removes it. */
function setSetting(key: string, value: string | null): void {
  if (isLiveKey(key)) setLiveSetting(key, value);
  else if (value === null) settingsStorage.removeItem(key);
  else settingsStorage.setItem(key, value);
}

export class SettingsFileSection {
  constructor(private readonly ctx: SettingsContext) {}

  html(classes: MenuClassNames, section: (id: string, title: string, body: string) => string): string {
    return section('file', 'Settings file', `
        <div class="${classes.note}"><b>Export</b> saves everything BLACKBOX keeps in one file: the recorder's settings and position, the whole live telemetry setup (parts, looks, layout, free-layout positions and sizes), keys, themes (your own too), the braking point setting, delta time settings and your saved delta times. <b>Import</b> loads such a file, on this or another computer. <b>Reset all</b> puts every setting back as it came; your saved delta times and themes are kept. Recordings and CSV files are never in it.</div>
        <div class="${classes.row}"><button type="button" data-ca="export" title="Every recorder and live overlay setting, your themes and saved delta times, in one file">Export</button><button type="button" data-ca="import" title="Load a settings file made with Export">Import</button><button type="button" data-ca="factory" title="Back to how the extension came">Reset all</button></div>`);
  }

  async exportFile(): Promise<void> {
    const all: Record<string, string | null> = liveSettings();
    for (const key of settingsStorage.keys()) {
      if ((key.startsWith('nfsu2-blackbox') || key === 'bbx-settings') && !key.startsWith('nfsu2-blackbox-sizecheck')) all[key] = settingsStorage.getItem(key);
    }
    const bests = await new Promise<any[]>((resolve) => {
      try {
        chrome.storage.local.get(null, (result: Record<string, any>) => resolve(
          Object.entries(result || {}).filter(([key]) => key.startsWith('b:')).map(([, value]) => value),
        ));
      } catch (_) { resolve([]); }
    });
    const blob = new Blob([
      JSON.stringify({ kind: 'nfsu2-blackbox-settings', version: 3, saved: new Date().toISOString(), data: all, bests }, null, 1),
    ], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'blackbox-settings-' + new Date().toISOString().slice(0, 10) + '.json';
    (document.body || document.documentElement).appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 2000);
    say('SETTINGS SAVED TO A FILE');
  }

  importFile(): void {
    pickJson(async (file) => {
      try {
        const data = JSON.parse(await file.text());
        if (!data || data.kind !== 'nfsu2-blackbox-settings' || typeof data.data !== 'object') {
          throw new Error('not a Blackbox settings file');
        }
        // A file from before the shared settings store: rebuild it from the tools' own settings.
        if (!data.data[STORE_KEY]) settingsStorage.removeItem(STORE_KEY);
        const allowed = new Set([...RESET_KEYS, 'nfsu2-blackbox-delta-save', 'nfsu2-blackbox-best']);
        Object.entries(data.data).forEach(([key, value]) => {
          if (!allowed.has(key) || typeof value !== 'string' || value.length > 20e6) return;
          try { JSON.parse(value); } catch (_) { return; }
          setSetting(key, value);
        });
        if (Array.isArray(data.bests)) {
          const laps = data.bests.filter((lap: unknown) => lapOk(lap)).slice(0, 20000);
          await new Promise<void>((resolve) => {
            try {
              chrome.storage.local.set(Object.fromEntries(laps.map((lap: any) => ['b:' + lap.id, lap])), resolve);
            } catch (_) { resolve(); }
          });
        }
        await settingsStorage.settled();
        say('SETTINGS LOADED · RELOADING');
        setTimeout(() => location.reload(), 900);
      } catch (error: any) {
        say('THAT FILE DID NOT WORK: ' + String(error.message || error).toUpperCase());
      }
    });
  }

  factoryReset(): void {
    if (!window.confirm('Reset every recorder and live overlay setting? Your saved delta times and your own themes are kept.')) return;
    RESET_KEYS.forEach((key) => setSetting(key, null));
    settingsStorage.setItem(STORE_KEY, JSON.stringify({ customThemes: this.ctx.store.customThemes }));
    void settingsStorage.settled().then(() => location.reload());
  }

  /** 'done' when the button was this section's, else ''. */
  click(button: HTMLButtonElement): string {
    if (button.dataset.ca === 'export') { void this.exportFile(); return 'done'; }
    if (button.dataset.ca === 'import') { this.importFile(); return 'done'; }
    if (button.dataset.ca === 'factory') { this.factoryReset(); return 'done'; }
    return '';
  }
}
