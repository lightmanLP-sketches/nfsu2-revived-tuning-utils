// What the newer features add to the Ask Claude data.
import assert from 'node:assert/strict';
import test from 'node:test';
import { adviceLines, sectorLines, steeringNote, tuneDataNote } from '@nfsu2/analyzer/features/ask-data';
import type { SetupAdvice } from '@nfsu2/analyzer/features/setup-advice';
import type { Segment } from '@nfsu2/analyzer/model';

const lapWithSteering = (steer: number[] | undefined): Segment => ({ c: { steer } }) as unknown as Segment;

test('keyboard steering is said, a wheel or an unrecorded steering is not', () => {
  assert.match(steeringNote([lapWithSteering([0, 1, 1, -1, 0, 0])]), /keyboard/);
  assert.equal(steeringNote([lapWithSteering([0.1, 0.4, -0.3, 0.2])]), '');
  assert.equal(steeringNote([lapWithSteering(undefined)]), '');
});

test('the sector consistency is a table, and nothing without sector times', () => {
  assert.equal(sectorLines(null), '');
  const sector = { sector: 1, best: 50, typical: 50.5, spread: 0.4, toGain: 0.5, laps: 3 };
  assert.equal(sectorLines({ sectors: [sector], possible: 50, typical: 50.5, weakest: sector }).split('\n')[1], 'S1 | 50.000 | 50.500 | 0.40 | 0.50');
});

test('setup advice goes along with its certainty and what was left out, as plain text', () => {
  const text = adviceLines({
    items: [{ area: 'Brakes', title: 'Rear lock-up', why: '<b>1.4 s</b> of lock-up.', moves: [{ text: 'bias forward' }], dropped: ['softer springs'], confidence: 'medium', source: 'both' }],
  } as unknown as SetupAdvice);
  assert.equal(text, '- Brakes, Rear lock-up [Likely]: 1.4 s of lock-up. Try: bias forward. Left out: softer springs.');
  assert.equal(adviceLines({ items: [] } as unknown as SetupAdvice), 'Nothing stands out.');
});

test('the data says how the game uses its sliders, and what the player may have typed', () => {
  const note = tuneDataNote(['Springs front']);
  assert.match(note, /values the player sees on the game's Dyno.*labels are swapped.*Springs front\.$/);
});
