import { profiler } from '@nfsu2/common/diag/Profiler';
import { FEED_EVENT } from './RecorderFields';
import type { Recorder } from './Recorder';
import type { FeedMessage } from '@nfsu2/common/bridge/FeedBridge';

/** What the game sends beside the car itself: every recorder keeps it, recording or not. */
export function takeFacts(recorder: Recorder, message: FeedMessage): void {
  if (message.nfsu2 === 'car-info') recorder.handleCarInfo(message);
  else if (message.nfsu2 === 'route') recorder.handleRoute(message);
  else if (message.nfsu2 === 'standings') recorder.handleStandings(message);
  else if (message.nfsu2 === 'sector') recorder.handleSector(message);
}

export function listenCarFeed(recorder: Recorder): void {
  window.addEventListener(FEED_EVENT, (event) => {
    const message = (event as CustomEvent).detail;
    if (!message) return;
    const handle = (): void => {
      if (message.nfsu2 === 'car') recorder.handleCarMessage(message);
      else takeFacts(recorder, message);
    };
    if (__PROFILE__) profiler.time('recorder.feed', handle);
    else handle();
  });
}
