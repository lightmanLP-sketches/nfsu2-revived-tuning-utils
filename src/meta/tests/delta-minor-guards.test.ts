import assert from 'node:assert/strict';
import test from 'node:test';
import { DeltaReferenceResolver } from '@nfsu2/delta/DeltaReferenceResolver';
import { DeltaFinishHandler } from '@nfsu2/delta/DeltaFinishHandler';
import { outlineFacts } from '@nfsu2/blackbox/recorder/TrackData';

test('an unclean picked lap is not warmed or hydrated', () => {
  const warmed: unknown[] = [];
  const picked = { id: 'bad', kind: 'lap', inv: true, time: 30, car: 'x', race: 'r' };
  const store = {
    target: { mode: 'pick', pick: 'bad' },
    refs: [picked],
    hot: () => false,
    sameRoute: () => true,
    startsHere: () => true,
    warm: (record: unknown) => warmed.push(record),
  };
  const run = { tag: 'best', car: 'x', race: 'r', raceKind: 'circuit', routeKey: '', rolling: true } as any;
  const ref = new DeltaReferenceResolver().find(store as any, {} as any, run);
  assert.equal(ref, null);
  assert.equal(warmed.length, 0);
  assert.equal(run.tag, 'best (picked lap was not clean)');
});

test('an unclean finish clears best/delta on the flash', () => {
  const flashes: any[] = [];
  let last: any = null;
  const host = {
    store: { keepLap() {}, typical: () => 0 },
    setFlash: (flash: any) => flashes.push(flash),
    tell: () => {},
    setLastRun: (run: any) => { last = run; },
  };
  const handler = new DeltaFinishHandler(host as any);
  const run = { uid: 'u1', race: 'circuit', model: 'x', rolling: true, pts: [], c: {} } as any;
  handler.finishUnclean(run, 30);
  assert.equal(flashes.length, 1);
  assert.equal(flashes[0].best, null);
  assert.equal(flashes[0].time, 30);
  assert.equal(last, run);
});

test('recorded outline sector shares stop before the trailing 1 finish share', () => {
  const facts = outlineFacts({ nfsu2: 'route', track: 4062, closed: true, points: [[0, 0], [1, 1]], sectorFracs: [0.3333, 0.6667, 1] }, 4062);
  assert.equal(facts['route.sectors'], '0.3333 0.6667');
});
