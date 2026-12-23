// REG-0048: the open settings menus are redrawn after a change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BlackboxSettingsContext } from '../../blackbox/settings/context';
import { SettingsMenu } from '../../blackbox/settings/menu';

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
