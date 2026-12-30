// Clear stays available while saved recordings are still being read, and clearing
// recordings stops that reading pass.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { ClearPanel } from '@nfsu2/analyzer/ui/clear-panel';
import type { Run, Settings } from '@nfsu2/analyzer/model';
import type { Sel } from '@nfsu2/analyzer/contracts';
import type { SaveShelf } from '@nfsu2/analyzer/features/save-shelf';

test('clearing recordings during startup stops the unfinished reading pass', async () => {
  const calls: string[] = [];
  const viewState = { tab: 'overview', loadingRecords: true } as ClearPanel['deps']['viewState'];
  const run = { id: 'a', name: 'take', notes: '', why: '', setup: {} } as unknown as Run;
  const sel = {
    ALL: [run],
    S: { raceSheets: [], groups: [], manual: {}, refs: {}, seen: {}, groupsAuto: {} },
    routeId: 'a',
    carSel: 'all',
  } as unknown as Sel;
  const panel = new ClearPanel({
    $: (() => ({})) as unknown as ClearPanel['deps']['$'],
    sel,
    shelf: { saves: [], replace: () => undefined } as unknown as SaveShelf,
    viewState,
    DEF: {} as Settings,
    getAnswers: () => [],
    setAnswers: () => undefined,
    emptyStore: async () => calls.push('emptyStore'),
    saveRun: async () => undefined,
    applyLook: () => undefined,
    keep: () => undefined,
    refresh: () => undefined,
    render: () => undefined,
    toast: () => undefined,
  });
  await panel.clear(['recordings']);
  assert.equal(viewState.loadingRecords, false);
  assert.equal(sel.ALL.length, 0);
  assert.deepEqual(calls, ['emptyStore']);
});

test('the frame keeps Clear while records load and the start stops when loading is cancelled', () => {
  const frame = readFileSync('src/analyzer/ui/frame.ts', 'utf8');
  const start = readFileSync('src/analyzer/ui/start.ts', 'utf8');
  const clear = readFileSync('src/analyzer/ui/clear-panel.ts', 'utf8');
  assert.match(frame, /!this\.viewState\.loadingRecords/);
  assert.match(start, /viewState\.loadingRecords = true/);
  assert.match(start, /!viewState\.loadingRecords/);
  assert.match(clear, /viewState\.loadingRecords = false/);
});
