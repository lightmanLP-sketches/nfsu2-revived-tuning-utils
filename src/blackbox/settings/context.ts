// What every settings module works with: the store, where the pages are ("mounts"),
// the theme being made by hand, and what to do after a change.
import { notifyCommon } from '@nfsu2/common/page-api';
import type { DeltaApi, SettingsContext, SettingsMount, SettingsStore, ThemeDraft } from './contracts';

export class BlackboxSettingsContext implements SettingsContext {
  readonly listeners: Array<() => void> = [];
  readonly mounts: SettingsMount[] = [];
  draft: ThemeDraft | null = null;
  customCss = (): void => {};
  refresh = (_el: HTMLElement): void => {};

  constructor(
    readonly panel: HTMLElement,
    readonly store: SettingsStore,
    readonly save: () => void,
  ) {}

  delta(): DeltaApi | null {
    return (window as any).SLPTuningUtils_NFSU2Delta || null;
  }

  notify(): void {
    this.listeners.forEach((listener) => {
      try { listener(); } catch (_) { /* Keep notifying other listeners. */ }
    });
    notifyCommon();
  }

  refreshAll(): void {
    this.mounts.forEach(({ el }) => {
      // a closed settings window stays in the page; it is redrawn as it opens
      if (el.isConnected && !el.closest('[hidden]')) this.refresh(el);
    });
  }

  /** After any change: save, restyle, show it in the settings, tell the listeners. */
  changed(): void {
    this.save();
    this.customCss();
    this.refreshAll();
    this.notify();
  }
}
