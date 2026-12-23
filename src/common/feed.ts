// Compatibility facade over the shared car-feed bridge.
import { feedBridge, FEED_BUS_EVENT } from './bridge/FeedBridge';

export const FEED_BUS = FEED_BUS_EVENT;

export function connectCarFeed(relayEvent: string): void {
  feedBridge.connect(relayEvent);
}

export function listenCarFeed(handler: (message: any) => void): void {
  feedBridge.listen(handler);
}
