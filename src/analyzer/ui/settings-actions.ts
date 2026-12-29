// The settings and theme actions: theme files, personal presets, settings
// import/export, and the full reset. They live apart from the view actions so
// each group stays small; app/index.ts spreads them into the same ACT table.
import { dialogs } from '@nfsu2/common/i18n/dialogs';
import type { Action, ElementLookup, Sel } from '../contracts';
import type { Settings } from '../model';
import { settingsFile, personalOf } from '../settings/personal';
import { cleanTheme, customBase, themeTemplate } from '../theme/themes';
import type { ThemeEditor } from '../theme/editor';

type SettingsActionsDeps = {
  $: ElementLookup;
  document: Document;
  sel: Sel;
  DEF: Settings;
  keep: Action;
  render: Action;
  refresh: (reset?: boolean) => void;
  applyLook: Action;
  /** tells the recorder of the theme; `all` asks it to use it for all three tools */
  announceTheme: (all?: boolean) => void;
  requestReload: Action;
  toast: (t: string) => void;
  msg: (t: string) => void;
  saveFile: (name: string, blob: Blob) => Promise<unknown>;
  stampName: (base: string, ext: string) => string;
  reparseAll: (then: () => void) => void;
  themeEditor: ThemeEditor;
};

function downloadJson(document: Document, name: string, data: unknown): void {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 2000);
}

export interface SettingsUi {
  click: (event: Event) => boolean;
}

export function createSettingsActions(deps: SettingsActionsDeps) {
  const { $, document, sel, DEF, keep, render, refresh, applyLook, announceTheme, requestReload, toast, msg, saveFile, stampName, reparseAll, themeEditor } =
    deps;

  function loadMine(name: string) {
    const q = sel.S.mine?.[name];
    if (!q) return;
    Object.assign(sel.S, JSON.parse(JSON.stringify(q)));
    keep();
    reparseAll(() => {
      refresh(true);
      render();
      toast('Preset “' + name + '” loaded.');
    });
  }

  const actions: Record<string, Action> = {
    thememake: () => {
      themeEditor.start();
      render();
    },
    'theme-all': () => {
      announceTheme(true);
      msg('Recorder and live telemetry switched to match.');
    },
    themesave: () => themeEditor.save(),
    themecancel: () => themeEditor.cancel(),
    themetpl: () => downloadJson(document, 'blackbox-theme-template.json', themeTemplate()),
    themeimp: () => {
      const i = document.createElement('input');
      i.type = 'file';
      i.accept = '.json,application/json';
      i.onchange = async () => {
        try {
          sel.S.custom = cleanTheme(JSON.parse(await i.files![0].text()));
          sel.S.theme = 'custom';
          keep();
          applyLook();
          render();
          announceTheme();
          msg('Theme “' + sel.S.custom.name + '” is on.');
        } catch (error) {
          const e = error as { message?: string };
          msg('That theme did not work: ' + (e.message || String(error)));
        }
      };
      i.click();
    },
    themeexp: () => {
      if (!sel.S.custom) return;
      const c = sel.S.custom;
      const slug =
        String(c.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'mine';
      downloadJson(document, 'blackbox-theme-' + slug + '.json', {
        kind: 'nfsu2-blackbox-theme',
        version: 1,
        name: c.name,
        base: c.base,
        colors: c.colors,
      });
    },
    themedel: () => {
      if (!sel.S.custom || !dialogs.confirm('Remove the theme “' + sel.S.custom.name + '”?')) return;
      const b = customBase(sel.S.custom);
      sel.S.custom = null;
      if (sel.S.theme === 'custom') sel.S.theme = b;
      keep();
      applyLook();
      render();
      announceTheme();
    },
    accentdef: () => {
      sel.S.accent = DEF.accent;
      keep();
      applyLook();
      render();
    },
    savemine: () => {
      const n = (dialogs.prompt('Name this preset:', 'My setup ' + (Object.keys(sel.S.mine || {}).length + 1)) || '')
        .trim()
        .slice(0, 30);
      if (!n) return;
      sel.S.mine = { ...(sel.S.mine || {}), [n]: personalOf(sel.S) };
      keep();
      render();
      toast('Saved “' + n + '”. It is under My presets.');
    },
    exportset: () =>
      saveFile(stampName('settings', 'json'), new Blob([JSON.stringify(settingsFile(sel.S), null, 1)], { type: 'application/json' })),
    importset: () => $('file').click(),
    reloadall: () => requestReload(),
    defaults: () => {
      if (!dialogs.confirm('Put every setting back to how it came? Recordings, groups and your presets are kept.')) return;
      const s = sel.S;
      const kept = {
        groups: s.groups,
        groupsAuto: s.groupsAuto,
        mine: s.mine,
        manual: s.manual,
        refs: s.refs,
        route: s.route,
        tab: s.tab,
        raceSheets: s.raceSheets,
      };
      sel.S = { ...DEF, ...kept };
      keep();
      reparseAll(() => {
        refresh(true);
        render();
      });
    },
  };

  return {
    actions,
    /** Click interlocks that only settings actions use. */
    click(e: Event): boolean {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-mine],[data-unmine]');
      if (!t) return false;
      const d = t.dataset;
      if (d.mine) {
        loadMine(d.mine);
        return true;
      }
      if (d.unmine) {
        if (dialogs.confirm('Delete the preset “' + d.unmine + '”?')) {
          const m = { ...(sel.S.mine || {}) };
          delete m[d.unmine];
          sel.S.mine = m;
          keep();
          render();
        }
        return true;
      }
      return false;
    },
  };
}
