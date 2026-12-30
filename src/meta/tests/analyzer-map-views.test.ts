// Cutting a recording changes the route's stretch; maps must fit it again.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mapViewOf, resetMapViews } from '@nfsu2/analyzer/ui/map-zoom';

test('resetting a route forgets its map zoom and pan', () => {
  const key = 'route-a|overview|Track map';
  const view = mapViewOf(key);
  view.zoom = 3;
  view.x = 120;
  view.y = 80;
  resetMapViews('route-a');
  assert.deepEqual(mapViewOf(key), { zoom: 1, x: 0, y: 0 });
});
