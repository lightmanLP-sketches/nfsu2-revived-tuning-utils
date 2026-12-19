// The theme swap is called as a function (`withTheme(() => …)`) by the report and
// the share card, and its return value was an object around one: every PNG and
// PDF threw 'is not a function' before drawing the first pixel.
// context/history/analyzer-start-alignment.md, 'along the way'.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createThemeSwap } from '../src/analyzer/report/theme';

test('the theme swap returns the function, and puts the screen theme back', () => {
  let theme = 'dark';
  const seen: string[] = [];
  const withTheme = createThemeSwap({
    theme: () => theme,
    look: (v: string) => {
      seen.push(v);
      theme = v;
    },
    setTheme: (v: string) => (theme = v),
    pdf: () => 'light',
  });
  assert.equal(typeof withTheme, 'function', 'callers use the return value as a function');
  const out = withTheme(() => {
    assert.equal(theme, 'light', 'the export theme is the one asked for in the settings');
    return 42;
  });
  assert.equal(out, 42, 'the value of the callback comes back');
  assert.equal(theme, 'dark', 'the screen theme is restored');
  assert.deepEqual(seen, ['light'], 'the screen look was never painted over');
});

test('a throwing builder still restores the screen theme', () => {
  let theme = 'dark';
  const withTheme = createThemeSwap({
    theme: () => theme,
    look: (v: string) => (theme = v),
    setTheme: (v: string) => (theme = v),
    pdf: () => 'light',
  });
  assert.throws(() => withTheme(() => {
    throw new Error('boom');
  }));
  assert.equal(theme, 'dark');
});
