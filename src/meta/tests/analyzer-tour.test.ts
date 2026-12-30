// The guided tour (ISSUE-0014) points at screens and controls by name: they have to be there.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { TOUR_STEPS } from '@nfsu2/analyzer/help/tour-steps';
import { LOCAL_GUIDES, offersForTab } from '@nfsu2/analyzer/help/local-guides';
import { LEVELS } from '@nfsu2/analyzer/settings/levels';
import { TABS } from '@nfsu2/analyzer/screens/nav';
import { DEF } from '@nfsu2/analyzer/settings/defaults';
import { tellWhatsNew } from '@nfsu2/analyzer/ui/whats-new';
import type { Sel } from '@nfsu2/analyzer/contracts';
import { takeSettings, personalOf } from '@nfsu2/analyzer/settings/personal';
import { beside, tourPlacement } from '@nfsu2/analyzer/ui/tour';

test('every step of the tour points at a screen and a part of the page that exist', () => {
  const page = readFileSync('src/analyzer/index.html', 'utf8');
  const ids = new Set([...page.matchAll(/ id="([\w-]+)"/g)].map(([, id]) => id));
  // drawn by screens (not static in index.html)
  for (const id of [
    'ghost', 'refsel', 'matrixCols', 'secView', 'va', 'versuspair', 'closeup', 'avgmode', 'corner-manual',
    'part-technique', 'part-gears-shifting', 'part-car-grip', 'part-start', 'part-nitrous',
    'tune-advice', 'tune-changes', 'tune-planner', 'tune-records',
  ]) ids.add(id);
  for (const { tab, target, title, text } of TOUR_STEPS) {
    if (tab) assert.ok(TABS.some(([id]) => id === tab), `${title}: no screen "${tab}"`);
    for (const [, id] of target.matchAll(/#([\w-]+)/g)) assert.ok(ids.has(id), `${title}: no #${id} on the page`);
    assert.ok(text.length < 260, `${title}: a card, not a page`);
  }
});

test('every local guide points at existing controls and has a real action where it asks for one', () => {
  const page = readFileSync('src/analyzer/index.html', 'utf8');
  const ids = new Set([...page.matchAll(/ id="([\w-]+)"/g)].map(([, id]) => id));
  for (const id of ['ghost', 'refsel', 'matrixCols', 'secView', 'va', 'versuspair', 'closeup', 'avgmode', 'corner-manual', 'part-technique', 'part-gears-shifting', 'part-car-grip', 'part-start', 'part-nitrous', 'tune-advice', 'tune-changes', 'tune-planner', 'tune-records']) ids.add(id);
  assert.equal(new Set(LOCAL_GUIDES.map((guide) => guide.id)).size, LOCAL_GUIDES.length, 'guide ids are unique');
  for (const guide of LOCAL_GUIDES) {
    assert.ok(guide.steps.length >= 4, `${guide.id}: a short guide`);
    for (const { target, title, text, action } of guide.steps) {
      for (const [, id] of target.matchAll(/#([\w-]+)/g)) assert.ok(ids.has(id), `${guide.id} / ${title}: no #${id}`);
      assert.ok(text.length < 300, `${guide.id} / ${title}: a card, not a page`);
      if (action) {
        assert.ok(['click', 'change', 'input'].includes(action.event), `${title}: known action event`);
        assert.ok(action.selector.length > 0, `${title}: action selector`);
        if (action.event !== 'click') assert.ok(action.value === undefined || typeof action.value === 'string');
      }
    }
  }
});

test('local guides are offered only when their data is ready and page guides come first', () => {
  const ctx = (valid: number, complete = valid, runs: object[] = [], hasSave = false) => ({
    tab: 'laps', segments: [], valid: Array.from({ length: valid }, () => ({})), complete, runs, hasSave,
  });
  const laps = LOCAL_GUIDES.find((guide) => guide.id === 'laps')!;
  assert.equal(laps.ready(ctx(1) as never), false);
  assert.equal(laps.ready(ctx(2) as never), true);
  assert.equal(offersForTab('laps')[0].id, 'laps');
  const cut = LOCAL_GUIDES.find((guide) => guide.id === 'start-finish')!;
  assert.equal(cut.ready({ tab: 'laps', segments: [], valid: [], runs: [{ id: 'a', fin: null, trim: null }, { id: 'b', fin: null, trim: null }], hasSave: false } as never), false);
  assert.equal(cut.ready({ tab: 'laps', segments: [], valid: [], runs: [{ id: 'a', fin: null, trim: null }, { id: 'b', fin: null, trim: { from: 1 } }], hasSave: false } as never), true);
  const tuning = LOCAL_GUIDES.find((guide) => guide.id === 'tuning')!;
  assert.equal(tuning.ready({ tab: 'tuning', segments: [], valid: [], runs: [], hasSave: true } as never), true);
});

test('every view has a tour that starts and ends on the page itself, over its own screens', () => {
  for (const { name, tabs } of Object.values(LEVELS)) {
    const steps = TOUR_STEPS.filter(({ tab }) => !tab || !tabs || tabs.includes(tab));
    assert.ok(steps.length >= 8, `${name}: ${steps.length} steps`);
    assert.equal(steps[0].tab, undefined);
    assert.equal(steps.at(-1)?.tab, undefined);
  }
});

test('guide progress and the global guide switch travel with personal settings', () => {
  const S = { ...DEF, guides: {}, guidesOff: false };
  takeSettings(S, { guides: { laps: 'done', versus: 'skipped' }, guidesOff: true }, DEF);
  assert.deepEqual(S.guides, { laps: 'done', versus: 'skipped' });
  assert.equal(S.guidesOff, true);
  const personal = personalOf(S);
  assert.deepEqual(personal.guides, S.guides);
  assert.equal(personal.guidesOff, true);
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

test('guide cards keep clear of open dock menus and the frame goes behind them (REG-90028, REG-90029)', () => {
  const room = { left: 0, top: 0, right: 1280, bottom: 800 };
  const dockMenu = { left: 1080, top: 300, right: 1200, bottom: 330 };
  assert.deepEqual(tourPlacement(false, true, true), { preferSide: true, frameZ: '7' });
  assert.deepEqual(tourPlacement(false, true, false), { preferSide: false, frameZ: '7' });
  assert.deepEqual(tourPlacement(false, false, true), { preferSide: false, frameZ: '' });
  const leftOfMenu = beside(dockMenu, room, 240, 120, tourPlacement(false, true, true).preferSide);
  assert.deepEqual(leftOfMenu, { left: 826, top: 300 }, 'card goes left of an open dock menu, never below it');
});
