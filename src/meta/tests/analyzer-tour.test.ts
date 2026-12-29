// The guided tour (ISSUE-0014) points at screens and controls by name: they have to be there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { TOUR_STEPS } from '@nfsu2/analyzer/help/tour-steps';
import { LEVELS } from '@nfsu2/analyzer/settings/levels';
import { TABS } from '@nfsu2/analyzer/screens/nav';
import { DEF } from '@nfsu2/analyzer/settings/defaults';
import { tellWhatsNew } from '@nfsu2/analyzer/ui/whats-new';
import type { Sel } from '@nfsu2/analyzer/contracts';

test('every step of the tour points at a screen and a part of the page that exist', () => {
  const page = readFileSync('src/analyzer/index.html', 'utf8');
  const ids = new Set([...page.matchAll(/ id="([\w-]+)"/g)].map(([, id]) => id));
  // drawn by the replay screen
  ids.add('ghost');
  for (const { tab, target, title, text } of TOUR_STEPS) {
    if (tab) assert.ok(TABS.some(([id]) => id === tab), `${title}: no screen "${tab}"`);
    for (const [, id] of target.matchAll(/#([\w-]+)/g)) assert.ok(ids.has(id), `${title}: no #${id} on the page`);
    assert.ok(text.length < 260, `${title}: a card, not a page`);
  }
});

test('every view has a tour that starts and ends on the page itself, over its own screens', () => {
  for (const { name, tabs } of Object.values(LEVELS)) {
    const steps = TOUR_STEPS.filter(({ tab }) => !tab || !tabs || tabs.includes(tab));
    assert.ok(steps.length >= 8, `${name}: ${steps.length} steps`);
    assert.equal(steps[0].tab, undefined);
    assert.equal(steps.at(-1)?.tab, undefined);
  }
});

test('the tour is offered to someone new, never after an update', () => {
  const start = (recordings: number, seen: string): string => {
    const sel = { S: { ...DEF, seen }, ALL: Array.from({ length: recordings }) } as unknown as Sel;
    tellWhatsNew(sel, () => undefined, () => undefined);
    return sel.S.tour;
  };
  assert.equal(start(0, ''), 'new');
  assert.equal(start(0, '5.8.0'), '');
  assert.equal(start(3, ''), '');
});
