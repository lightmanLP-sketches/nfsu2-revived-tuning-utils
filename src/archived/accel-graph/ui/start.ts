// The host-free startup every accel target runs: feed, meter, panel.
import { connectCarFeed } from '../../../common/feed';
import { createMeter, FEED_EVENT } from '../core/meter';
import { createAccelPanel, renderAccel, PANEL_ID } from './panel';

export function startAccel() {
  if (document.getElementById(PANEL_ID)) return null;
  const meter = createMeter();
  connectCarFeed(FEED_EVENT);
  window.addEventListener(FEED_EVENT, (event) => {
    const message = (event as CustomEvent).detail;
    if (!message || message.nfsu2 !== 'car') return;
    meter.handleCarMessage(message);
  });
  const parts = createAccelPanel();
  function mount(): void {
    (document.body || document.documentElement).appendChild(parts.panel);
    setInterval(() => { if (!document.hidden) renderAccel(parts.panel, meter, parts); }, 66);
    renderAccel(parts.panel, meter, parts);
  }
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
  return parts;
}
