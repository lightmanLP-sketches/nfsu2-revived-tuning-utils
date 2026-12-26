// REG-0070: the open settings menus are redrawn after a change. REG-90000: Delta times are
// in one menu, never in two.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BlackboxSettingsContext } from '@nfsu2/blackbox/settings/context';
import { SettingsMenu } from '@nfsu2/blackbox/settings/menu';

test('a change redraws every open menu', () => {
  const context = new BlackboxSettingsContext({} as HTMLElement, {} as never, () => {});
  const menu = new SettingsMenu(context, {} as never);
  const redrawn: unknown[] = [];
  menu.refresh = (element) => { redrawn.push(element); };
  const open = { isConnected: true } as HTMLElement;
  context.mounts.push({ el: open }, { el: { isConnected: false } as HTMLElement });
  context.refreshAll();
  assert.deepEqual(redrawn, [open]);
});

test('Delta times leave the recorder menu once the live overlay has them (REG-90000)', () => {
  const context = new BlackboxSettingsContext({} as HTMLElement, { sec: {} } as never, () => {});
  const section = { html: () => 'DELTA', refresh() {} };
  const menu = new SettingsMenu(context, { deltaSection: section, file: { html: () => '' } } as never);
  const before = globalThis.window;
  globalThis.window = {} as never;
  try {
    assert.match(menu.html({} as never), /DELTA/, 'without the overlay they stay reachable');
    let isRemoved = false;
    context.mounts.push({ el: { querySelector: () => ({ remove() { isRemoved = true; } }) } as never });
    try { menu.mount({} as never, { delta: true } as never); } catch { /* no DOM here: the section moves first */ }
    assert.ok(isRemoved);
    assert.doesNotMatch(menu.html({} as never), /DELTA/);
    assert.match(menu.html({ delta: true } as never), /DELTA/);
  } finally { globalThis.window = before; }
});
