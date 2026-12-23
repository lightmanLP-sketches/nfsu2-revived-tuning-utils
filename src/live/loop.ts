// @ts-nocheck
// The draw loop: in step with the screen, but drawing only when a new message has arrived
// ('Match the game'), or at most 30 or 15 times a second. Parts that move by themselves
// (shift lights at the limiter, the graph scrolling) also count as new. It runs only
// while the overlay is open.

export function createLoop(ctx) {
  const { state } = ctx;
  const capOf = () => (state.fps === 'game' ? 0 : 1000 / (Number(state.fps) || 30) - 3);
  let lastDraw = 0;
  const stats = { draws: 0, ms: 0, looping: false };
  let timer = 0;
  let active = false;

  function schedule() {
    if (active && !timer) timer = requestAnimationFrame(frame);
  }

  function frame(now) {
    timer = 0;
    if (!active) { stats.looping = false; return; }
    // No reference frame can be shown before the game sends a car message, and a
    // hidden tab needs no drawing; stay idle until woken by a message or visibility.
    if (!state.open || !ctx.message || document.hidden) { stats.looping = false; return; }
    stats.looping = true;
    schedule();
    if (now - lastDraw < capOf()) return;
    if (!ctx.dirty) return;
    lastDraw = now;
    const t0 = performance.now();
    ctx.draw();
    stats.ms += performance.now() - t0;
    stats.draws++;
  }

  return {
    stats,
    start() { active = true; stats.looping = true; schedule(); },
    stop() { active = false; if (timer) cancelAnimationFrame(timer); timer = 0; stats.looping = false; },
    wake() { schedule(); },
    running: () => active,
  };
}
