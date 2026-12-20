import { FEED_EVENT } from './RecorderFields';
import type { Recorder } from './Recorder';

export function listenCarFeed(recorder: Recorder): void {
  window.addEventListener(FEED_EVENT, (event) => {
    const message = (event as CustomEvent).detail;
    if (!message) return;
    if (message.nfsu2 === 'car') recorder.handleCarMessage(message);
    else if (message.nfsu2 === 'car-info') recorder.handleCarInfo(message);
  });
}
