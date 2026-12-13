// Turns the game page's read-only car feed on and relays its messages to the
// extension's own scripts through a DOM event. Nothing else on the page is
// read or changed.
(() => {
  'use strict';

  // One event name per product: the other extension relays on its own name, so
  // a page message is never delivered twice when both are installed.
  const FEED_EVENT = 'nfsu2-blackbox-feed';
  const FEED_MESSAGE_KINDS = ['feed-ready', 'car', 'car-info', 'music'];
  const RETRY_INTERVAL_MS = 2000;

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
    if (!FEED_MESSAGE_KINDS.includes(message.nfsu2)) return;

    if (message.nfsu2 === 'feed-ready') {
      feedReady = Array.isArray(message.feeds) && message.feeds.includes('car');
    }

    window.dispatchEvent(new CustomEvent(FEED_EVENT, { detail: message }));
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

  // Shared with blackbox.js, which listens for the relayed messages.
  window.NFSU2Feed = { eventName: FEED_EVENT };
})();
