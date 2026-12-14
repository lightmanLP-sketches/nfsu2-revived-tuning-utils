// Turns the game page's read-only car feed on and relays its messages to the
// tool's own scripts through a DOM CustomEvent. In the in-app widget sandbox the
// same events come from window.nfsu2Widget, so the rest of the tool never learns
// which host it is running in.
const FEED_KINDS = ['feed-ready', 'car', 'car-info', 'music'];
const RETRY_INTERVAL_MS = 2000;

export function connectCarFeed(relayEvent: string): void {
  const widget = (window as any).nfsu2Widget;
  if (widget && typeof widget.on === 'function') {
    for (const kind of ['car', 'car-info', 'music']) {
      widget.on(kind, (payload: any) => {
        const detail = payload && typeof payload === 'object'
          ? Object.assign({}, payload, { nfsu2: kind })
          : { nfsu2: kind };
        window.dispatchEvent(new CustomEvent(relayEvent, { detail }));
      });
    }
    return;
  }

  let feedReady = false;

  function requestCarFeed() {
    try {
      window.postMessage({ nfsu2: 'car-on' }, location.origin);
    } catch (_) {
      // The page may be sandboxed; the retry timer tries again.
    }
  }

  // The page answers on the same origin. Only its feed messages are relayed.
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;

    const message = event.data;
    if (!message || typeof message !== 'object') return;
    if (!FEED_KINDS.includes(message.nfsu2)) return;

    if (message.nfsu2 === 'feed-ready') {
      feedReady = Array.isArray(message.feeds) && message.feeds.includes('car');
    }

    window.dispatchEvent(new CustomEvent(relayEvent, { detail: message }));
  });

  // Ask until the page has a game loaded and confirms the car feed is live.
  requestCarFeed();
  const retryTimer = setInterval(() => {
    if (feedReady) {
      clearInterval(retryTimer);
      return;
    }
    requestCarFeed();
  }, RETRY_INTERVAL_MS);
}
