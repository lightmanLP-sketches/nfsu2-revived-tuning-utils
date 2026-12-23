// @ts-nocheck
// Once, when the stacked overlay is taller than the screen: a hint says how to fit it.
// Checked once a second, only while the overlay is open (started and stopped with it).

export function createFitHint(ctx) {
  const { box, canvas, state } = ctx;
  const fitHint = document.createElement('div');
  fitHint.className = 'bxl-hint';
  fitHint.hidden = true;
  fitHint.innerHTML = '<span>Taller than your screen. Scroll over the overlay to make it smaller, or use Two columns or the free layout (the ⚙ in the recorder\'s Live button → Layout and look).</span><button type="button" tabindex="-1" title="Got it">✕</button>';
  box.insertBefore(fitHint, canvas);
  fitHint.querySelector('button').addEventListener('click', () => { fitHint.hidden = true; state.fitHint = false; ctx.save(); });
  let fitTimer = 0;
  const fitCheck = () => {
    if (!state.open || state.free || state.fitHint === false) { fitHint.hidden = true; return; }
    const tooTall = box.getBoundingClientRect().height > window.innerHeight - 12;
    if (tooTall && fitHint.hidden) fitHint.hidden = false;
  };
  return {
    start() { fitTimer = setInterval(() => fitCheck(), 1000); },
    stop() { clearInterval(fitTimer); fitTimer = 0; },
    running: () => Boolean(fitTimer),
  };
}
