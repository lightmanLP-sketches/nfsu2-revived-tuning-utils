// Turns the game page's read-only car feed on and hands its messages to the
// extension's own scripts. The page is never touched beyond this - the only
// thing used is the documented window.postMessage feed.
(() => {
  'use strict';

  const RELAY = 'nfsu2-accel-feed'; // its own name, so the other extension's relay does not double it
  const KINDS = ['feed-ready', 'car', 'car-info', 'music'];
  let ready = false;

  const ask = () => {
    // The page only listens to messages posted on its own window.
    try { window.postMessage({ nfsu2: 'car-on' }, location.origin); } catch (_) { /* ignore */ }
  };

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
    const m = e.data;
    if (KINDS.indexOf(m.nfsu2) === -1) return;
    if (m.nfsu2 === 'feed-ready') ready = Array.isArray(m.feeds) && m.feeds.indexOf('car') !== -1;
    try {
      window.dispatchEvent(new CustomEvent(RELAY, { detail: m }));
    } catch (_) { /* ignore */ }
  });

  // 'car-on' is safe to repeat. Ask now, and again until the page answers.
  ask();
  const timer = setInterval(() => {
    if (ready) clearInterval(timer);
    else ask();
  }, 2000);
})();
