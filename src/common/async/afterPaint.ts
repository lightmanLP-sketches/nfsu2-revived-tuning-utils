// Let the browser present the current frame before mounting heavy UI.
export function afterPaint(): Promise<void> {
  return new Promise((resolve) => {
    const raf = globalThis.requestAnimationFrame;
    const hidden = typeof document !== 'undefined' && document.hidden;
    const timer = (): void => {
      setTimeout(resolve, 0);
    };
    if (typeof raf === 'function' && !hidden) raf(timer);
    else timer();
  });
}
