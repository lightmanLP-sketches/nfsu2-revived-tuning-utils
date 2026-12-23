// Shared BLACKBOX settings service: validates and stores settings, creates the
// sections, keeps open menus in sync and exposes window.SLPTuningUtils_NFSU2Common
// plus page bridge services for the live overlay and analyzer.
import { BlackboxSettingsContext } from './context';
import { SettingsRepository } from './store';
import { KeysSection } from './keys';
import { ThemeLook } from './theme-look';
import { ThemeMaker } from './theme-maker';
import { ThemeSection } from './theme-section';
import { DeltaSection } from './delta-section';
import { SizeCheckScheduler } from './size-check';
import { SettingsFileSection } from './settings-file';
import { SettingsMenu } from './menu';
import { menuEvent, publishService } from '../../common/page-api';
import { giveHeldLiveSettings } from './live-settings';
import type { ThemeDraft } from './contracts';

export class BlackboxSettingsService {
  install(): void {
    const panel = document.getElementById('nfsu2-blackbox');
    if (!panel || (window as any).SLPTuningUtils_NFSU2Common) return;

    const repository = new SettingsRepository();
    const context = new BlackboxSettingsContext(panel, repository.store, () => repository.save());
    const { store, save } = context;
    const delta = context.delta();
    if (delta) { delta.setSave(store.dSave !== false); delta.setTarget(store.dTarget, store.dPick); }

    const look = new ThemeLook(context);
    const maker = new ThemeMaker(context, look);
    const keys = new KeysSection(context);
    keys.installKeyboardCapture();
    const file = new SettingsFileSection(context);
    const menu = new SettingsMenu(context, {
      keys,
      themes: new ThemeSection(context, look),
      maker,
      deltaSection: new DeltaSection(context),
      file,
      look,
    });
    new SizeCheckScheduler(context).install();

    // A lap kept or a best set: an open Delta times list shows it once the page is idle.
    const whenIdle = (callback: () => void): void => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(callback, { timeout: 1500 });
      else setTimeout(callback, 0);
    };
    window.addEventListener('nfsu2-blackbox-lap', (event) => {
      if ((event as CustomEvent).detail?.phase === 'end') whenIdle(() => context.refreshAll());
    });

    // Reload BLACKBOX: drop an unfinished theme draft and redraw every open menu.
    window.addEventListener('nfsu2-blackbox-reload', () => {
      context.draft = null;
      keys.reset();
      look.themeSheet('');
      look.customCss();
      context.refreshAll();
      context.notify();
    });

    // Declutter: the menus' notes are hidden by the stylesheet (common/ui/panel.css).
    const applyDeclutter = (): void => {
      if (store.declutter) document.documentElement.setAttribute('data-bx-calm', '1');
      else document.documentElement.removeAttribute('data-bx-calm');
    };
    applyDeclutter();
    context.listeners.push(applyDeclutter);

    const common = {
      get: (key: string) => store[key],
      base: (part: 'rec' | 'live' | 'analyzer') => look.base(part),
      liveLook: () => {
        const theme = look.liveTheme();
        return theme ? look.liveLook(theme) : null;
      },
      set: (key: string, value: unknown) => { store[key] = value; context.changed(); },
      on: (listener: () => void) => context.listeners.push(listener),
      mount: menu.mount.bind(menu),
      refresh: () => context.refreshAll(),
      restyle: () => { look.customCss(); context.notify(); },
      exportAll: () => file.exportFile(),
    };
    (window as any).SLPTuningUtils_NFSU2Common = common;

    publishService('common', {
      get: (payload: any) => store[payload.key],
      giveLiveSettings: () => giveHeldLiveSettings(),
      base: (payload: any) => look.base(payload.part),
      liveLook: () => common.liveLook(),
      refresh: () => { context.refreshAll(); return true; },
      restyle: () => { look.customCss(); context.notify(); return true; },
      mount: (payload: any) => {
        const element = document.querySelector(payload.selector);
        if (!element) return false;
        menu.mount(element, payload.options, () => menuEvent(payload.selector));
        return true;
      },
    });
    publishService('theme', {
      refresh: () => { context.changed(); return true; },
    });

    look.installApi();
    panel.setAttribute('data-slp-common-ready', '1');
    look.customCss();
  }
}

export function installSettings(): void {
  new BlackboxSettingsService().install();
}
