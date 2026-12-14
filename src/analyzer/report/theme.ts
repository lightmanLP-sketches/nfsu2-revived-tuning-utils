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
  // the function itself, not an object around it: callers read
  // `const { withTheme } = ...` from the swap in some places and `withTheme(fn)`
  // in others, and the object shape silently made every share card and PDF throw
  return withTheme;
}
