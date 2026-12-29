// The host-free startup every Blackbox target runs: feed, recorder, panel,
// drag/minimize and the recorder options menu. Live telemetry is a separate module
// installed alongside Blackbox; the recorder only shows its Live button when that
// module is present. Hosts that cannot draw it pass { live: false } and keep no button.
import { connectCarFeed } from '@nfsu2/common/feed';
import { returnKeyboardToGame } from '@nfsu2/common/ui/keyboard-return';
import { pageMount } from '@nfsu2/common/ui/page-mount';
import { installDelta } from '@nfsu2/delta/DeltaRuntime';
import { installBestLap } from '../recorder/BestLapRecorder';
import { installBestOffer } from './best-offer';
import { FEED_EVENT, type AutoStart } from '../recorder/Recorder';
import { listenCarFeed } from '../recorder/RecorderFeed';
import { createBlackboxUi, type BlackboxActions, type BlackboxUi } from './control';
import { installBlackboxPanelDrag } from './panel-drag';
import { installOptions } from './options';
import { installSettings } from '../settings';
import { installLanguage } from './language';
import type { LoadMessages } from '@nfsu2/common/i18n/Translator';

export interface StartOptions {
  /** keep the Live button (not in the in-app widget, which has no live button) */
  live?: boolean;
  /** the panel can be dragged and minimized (not in the widget dock) */
  drag?: boolean;
  /** the recorder options cog, its hotkeys and announce toast (the sandboxed widget owns settings through the host) */
  optionsMenu?: boolean;
  /** where the languages are; a widget follows the site by itself */
  loadMessages?: LoadMessages;
  /** target hook for the extension's launch update check */
  updater?: () => void;
}

export class BlackboxApplication {
  private readonly autoStart: AutoStart = { mode: 'off' };
  private ui: BlackboxUi | null = null;

  constructor(
    private readonly actions: BlackboxActions,
    private readonly options: StartOptions = {},
  ) {}

  start(): BlackboxUi | null {
    if (document.getElementById('nfsu2-blackbox')) return null;
    const ui = createBlackboxUi(this.actions, this.autoStart);
    this.ui = ui;
    installDelta();
    installBestLap();
    // the page's answer to the feed request also names its container for extensions
    window.addEventListener(FEED_EVENT, (event) => pageMount.take((event as CustomEvent).detail));
    connectCarFeed(FEED_EVENT);
    listenCarFeed(ui.recorder);
    ui.mount();
    returnKeyboardToGame();
    if (this.options.drag !== false) installBlackboxPanelDrag();
    if (this.options.live === false) (window as any).SLPTuningUtils_NFSU2_NO_LIVE = true;
    installSettings();
    if (this.options.live === false) {
      ui.elements.liveButton.remove();
    } else if (!(window as any).SLPTuningUtils_NFSU2Live && !ui.panel.hasAttribute('data-slp-live')) {
      // The button is part of the panel markup, but only a separately installed
      // live telemetry module makes it visible.
      ui.panel.classList.add('bx-no-live');
    }
    installBestOffer();
    if (this.options.optionsMenu !== false) installOptions();
    if (this.options.loadMessages) installLanguage(ui.panel, this.options.loadMessages);
    this.options.updater?.();
    ui.updatePanel();
    return ui;
  }
}

export function startBlackbox(actions: BlackboxActions, options: StartOptions = {}): BlackboxUi | null {
  return new BlackboxApplication(actions, options).start();
}
