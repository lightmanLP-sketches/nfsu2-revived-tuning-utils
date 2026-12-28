// Track names come from the English game table so a localized feed name does not
// leak into labels, file names or route identity; routeKey outranks the name.
import assert from 'node:assert/strict';
import test from 'node:test';
import { canonicalRouteName, canonicalTrackName, trackIdFromRouteKey } from '@nfsu2/common/telemetry/track-names';
import { DeltaRanking } from '@nfsu2/delta/DeltaRanking';
import { routeLabel } from '@nfsu2/delta/DeltaGeometry';

test('localized track names resolve to the game English name by track number or routeKey', () => {
  assert.equal(trackIdFromRouteKey('bayview:4705:f'), 4705);
  assert.equal(canonicalTrackName(4705), 'Bayview Speedway Track 5');
  assert.equal(canonicalRouteName('bayview:4705:f'), 'Bayview Speedway Track 5');
  assert.equal(canonicalTrackName(4001, true), 'Outer Ring Reverse');
  assert.equal(canonicalTrackName(4014, true, ' (reverse)'), 'Resort Loop (reverse)');
  assert.equal(canonicalTrackName(999999), null);
});

test('delta route identity prefers routeKey across languages and falls back to the old race name', () => {
  const ranking = new DeltaRanking();
  const localized = {
    car: '240sx', race: 'Трасса Бэйвью|f', rkey: 'bayview:4062:f', rk: 'circuit',
    x0: 0, y0: 0, dir: [1, 0], time: 60, pts: [],
  };
  const english = {
    car: '240sx', race: 'Bellavista|f', rkey: 'bayview:4062:f', rk: 'circuit',
    x0: 0, y0: 0, dir: [1, 0], time: 59, pts: [],
  };
  const old = {
    car: '240sx', race: 'Bellavista|f', rk: 'circuit',
    x0: 0, y0: 0, dir: [1, 0], time: 61, pts: [],
  };
  assert.equal(ranking.sameRoute(localized, english), true, 'same routeKey matches across languages');
  assert.equal(ranking.sameRoute(old, english), true, 'laps without routeKey still match by race name');
  assert.equal(ranking.sameRoute({ ...english, rkey: 'bayview:4061:f' }, localized), false);
  assert.equal(routeLabel(localized), 'Bellavista');
  assert.equal(routeLabel({ ...localized, race: undefined }), 'Bellavista');
});
