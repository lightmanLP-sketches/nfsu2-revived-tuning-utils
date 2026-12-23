// Run a report or image builder with the export theme, then put the screen theme
// back. The palette binding is swapped, so callers must pass a getter and a setter.

/** Pictures and PDFs come in the look of the analyzer, or light for printing. Without a look of its own: the BLACKBOX one. */
const EXPORT_LOOKS = ['menu', 'min', 'retro', 'digi', 'claude', 'custom'];
export const exportLook = (theme: string, style: string | null): string =>
  style === 'light' ? 'light' : EXPORT_LOOKS.includes(theme) ? theme : 'ug';

export function createThemeSwap(deps) {
  const { theme, look, setTheme, pdf, picked } = deps;
  /* run fn with the export theme, then put the screen theme back */
  function withTheme(fn) {
    const keepTH = theme();
    look(exportLook(picked(), pdf()));
    try {
      return fn();
    } finally {
      setTheme(keepTH);
    }
  }
  // the function itself, not an object around it: callers read
  // `const { withTheme } = ...` from the swap in some places and `withTheme(fn)`
  // in others, and the object shape silently made every share card and PDF throw
  return withTheme;
}
