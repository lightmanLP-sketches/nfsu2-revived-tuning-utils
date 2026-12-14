// The host-free startup every Blackbox target runs: feed, recorder, panel.
import { connectCarFeed } from '../../lib/feed';
import { createRecorder, FEED_EVENT, listenCarFeed, type AutoStart } from '../core/recorder';
import { createBlackboxUi, type BlackboxActions } from './control';

export function startBlackbox(actions: BlackboxActions) {
  if (document.getElementById('nfsu2-blackbox')) return null;
  const autoStart: AutoStart = { checked: false };
  const recorder = createRecorder(autoStart);
  connectCarFeed(FEED_EVENT);
  listenCarFeed(recorder);
  const ui = createBlackboxUi(recorder, actions, autoStart);
  ui.mount();
  return ui;
}
