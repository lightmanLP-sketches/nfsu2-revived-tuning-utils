// Once, when the stacked overlay is taller than the screen: a hint says how to fit it.
// Checked once a second, only while the overlay is open (started and stopped with it).
import type { LiveFitHint, LiveRuntime } from './types';

export function createFitHint(ctx: LiveRuntime): LiveFitHint {
  const { box, canvas, state } = ctx;
  const hint = document.createElement('div');
  hint.className = 'bxl-hint';
  hint.hidden = true;
  hint.innerHTML = '<span>Taller than your screen. Scroll over the overlay to make it smaller, or use Two columns or the free layout (the ⚙ on the Live button → Layout and look).</span><button type="button" tabindex="-1" title="Got it">✕</button>';
  box.insertBefore(hint, canvas);
  hint.querySelector('button')?.addEventListener('click', () => {
    hint.hidden = true;
    state.fitHint = false;
    ctx.save();
  });
  let timer = 0;
  const check = (): void => {
    if (!state.open || state.free || state.fitHint === false) {
      hint.hidden = true;
      return;
    }
    const tooTall = box.getBoundingClientRect().height > window.innerHeight - 12;
    if (tooTall && hint.hidden) hint.hidden = false;
  };
  return {
    start(): void {
      timer = window.setInterval(check, 1000);
    },
    stop(): void {
      clearInterval(timer);
      timer = 0;
    },
    running(): boolean {
      return Boolean(timer);
    },
  };
}
