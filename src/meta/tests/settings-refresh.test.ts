// REG-0070: the open settings are redrawn after a change. REG-90000: Delta times are in one
// place, never in two.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BlackboxSettingsContext } from '@nfsu2/blackbox/settings/context';
import { SettingsMenu } from '@nfsu2/blackbox/settings/menu';

test('a change redraws the open settings, and only those', () => {
  const context = new BlackboxSettingsContext({} as HTMLElement, {} as never, () => {});
  const menu = new SettingsMenu(context, {} as never);
  const redrawn: unknown[] = [];
  menu.refresh = (element) => { redrawn.push(element); };
  const page = (isConnected: boolean, isInClosedWindow: boolean): HTMLElement =>
    ({ isConnected, closest: () => (isInClosedWindow ? {} : null) }) as unknown as HTMLElement;
  const open = page(true, false);
  context.mounts.push({ el: open }, { el: page(false, false) }, { el: page(true, true) });
  context.refreshAll();
  assert.deepEqual(redrawn, [open]);
});

test('Delta times are in the settings once, with the live overlay or without (REG-90000)', () => {
  const context = new BlackboxSettingsContext({} as HTMLElement, {} as never, () => {});
  const menu = new SettingsMenu(context, { deltaSection: { html: () => 'DELTA', refresh() {} }, file: { html: () => '' } } as never);
  const before = globalThis.window;
  globalThis.window = {} as never;
  try {
    assert.equal(menu.html({} as never).split('DELTA').length, 2);
  } finally { globalThis.window = before; }
  assert.doesNotMatch(readFileSync('src/live/menu.ts', 'utf8'), /delta-section|common\.mount/);
});
