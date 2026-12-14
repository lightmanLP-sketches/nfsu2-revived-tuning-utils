// Run a report or image builder with the export theme, then put the screen theme
// back. The palette binding is swapped, so callers must pass a getter and a setter.
export function createThemeSwap(deps) {
  const { theme, look, setTheme, pdf } = deps;
  /* run fn with the export theme, then put the screen theme back */
  function withTheme(fn) {
    const keepTH = theme();
    look(pdf() === 'light' ? 'light' : 'dark');
    try {
      return fn();
    } finally {
      setTheme(keepTH);
    }
  }
  return { withTheme };
}
