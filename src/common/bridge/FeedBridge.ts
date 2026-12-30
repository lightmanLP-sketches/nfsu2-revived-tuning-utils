// Relays the game page's read-only car feed without binding the recorder and
// the live telemetry overlay to one JavaScript world. Same-world listeners use
// the relay window event; the separate live module receives the same message
// through the shared document bus.
// 'route' (the game's track outline) and 'sector' (its sector lines) come with
// the standings feed, asked for beside the car feed. Standings are kept off the
// shared document bus (same-world listeners, including the recorder, still see the relay).
import { drivingGate } from '../async/DrivingGate';
import { profiler } from '../diag/Profiler';
import { widgetApi } from '../widget-api';

const GAME_KINDS = ['car', 'car-info', 'music', 'standings', 'route', 'sector'];
const RECORDER_ONLY = 'standings';
const FEED_KINDS = ['feed-ready', ...GAME_KINDS];
const RETRY_INTERVAL_MS = 2000;
export const FEED_BUS_EVENT = 'SLPTuningUtils_NFSU2Feed';

export interface FeedMessage {
  nfsu2: string;
  [key: string]: unknown;
}

export class FeedBridge {
  private relayEvent: string | null = null;

  private liveListening(): boolean {
    try {
      return Boolean(document.querySelector('[data-slp-live]'));
    } catch (_) {
      return false;
    }
  }

  private publishNow(relayEvent: string, detail: FeedMessage): void {
    if (detail.nfsu2 === 'car') drivingGate.take(detail);
    const dispatch = (): void => { window.dispatchEvent(new CustomEvent(relayEvent, { detail })); };
    if (__PROFILE__) profiler.time('feed.dispatch', dispatch);
    else dispatch();
    // Only the separately installed live overlay listens on the shared document bus.
    // Do not stringify and dispatch every car message when it is not present.
    if (__TARGET__ === 'widget') return;
    if (detail.nfsu2 === RECORDER_ONLY) return;
    if (!this.liveListening()) return;
    const send = (): void => {
      try {
        document.dispatchEvent(new CustomEvent(FEED_BUS_EVENT, { detail: JSON.stringify(detail) }));
      } catch (_) {
        // A message that cannot be serialised is not useful to the overlay.
      }
    };
    if (__PROFILE__) profiler.time('feed.live.bus', send);
    else send();
  }

  private publish(relayEvent: string, detail: FeedMessage): void {
    if (__PROFILE__) {
      profiler.time('feed.publish', () => {
        profiler.count('feed.publish.' + detail.nfsu2);
        this.publishNow(relayEvent, detail);
      });
      return;
    }
    this.publishNow(relayEvent, detail);
  }

  connect(relayEvent: string): void {
    this.relayEvent = relayEvent;
    if (__TARGET__ === 'widget') {
      const widget = widgetApi();
      if (widget && typeof widget.on === 'function') {
        for (const kind of GAME_KINDS) {
          widget.on(kind, (payload: unknown) => {
            const fields = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
            this.publish(relayEvent, { ...fields, nfsu2: kind });
          });
        }
      }
      return;
    }
    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof CustomEvent !== 'function') return;
    let feedReady = false;
    const requestCarFeed = (): void => {
      try {
        window.postMessage({ nfsu2: 'car-on' }, location.origin);
        window.postMessage({ nfsu2: 'standings-on' }, location.origin);
      } catch (_) {
        // The page may be sandboxed; the retry timer tries again.
      }
    };

    window.addEventListener('message', (event) => {
      if (event.origin !== location.origin) return;
      const message = event.data;
      if (!message || typeof message !== 'object') return;
      if (!FEED_KINDS.includes(message.nfsu2)) return;
      if (message.nfsu2 === 'feed-ready') {
        feedReady = Array.isArray(message.feeds) && message.feeds.includes('car');
      }
      this.publish(relayEvent, message);
    });

    requestCarFeed();
    const retryTimer = setInterval(() => {
      if (feedReady) {
        clearInterval(retryTimer);
        return;
      }
      requestCarFeed();
    }, RETRY_INTERVAL_MS);
  }

  listen(handler: (message: FeedMessage) => void): void {
    const accept = (detail: unknown): void => {
      let message: unknown = detail;
      if (typeof detail === 'string') {
        try {
          message = JSON.parse(detail);
        } catch {
          return;
        }
      }
      if (!message || typeof message !== 'object') return;
      const feedMessage = message as FeedMessage;
      if (feedMessage.nfsu2 === 'car') drivingGate.take(feedMessage);
      handler(feedMessage);
    };
    if (__TARGET__ === 'widget') {
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function' || !this.relayEvent) return;
      window.addEventListener(this.relayEvent, (event) => accept((event as CustomEvent).detail));
      return;
    }
    if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
    document.addEventListener(FEED_BUS_EVENT, (event) => accept((event as CustomEvent).detail));
  }
}

export const feedBridge = new FeedBridge();
