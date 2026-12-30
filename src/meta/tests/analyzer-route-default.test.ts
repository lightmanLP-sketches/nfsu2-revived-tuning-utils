// Default route: the dropped batch picks its route, otherwise the biggest route wins.
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultRouteOf } from '@nfsu2/analyzer/routes';
import type { RouteGroup, Run } from '@nfsu2/analyzer/model';

const run = (id: string): Run => ({ id }) as unknown as Run;
const group = (id: string, runs: Run[]): RouteGroup => ({ id, runs }) as unknown as RouteGroup;

const a = run('a'), b = run('b'), c = run('c'), d = run('d'), e = run('e');
const small = group('small', [a, b]);
const big = group('big', [c, d, e]);
const routes = [small, big];

test('without a dropped batch the route with the most recordings is default', () => {
  assert.equal(defaultRouteOf([a, b, c, d, e], routes), big);
});

test('a single dropped recording picks its own route even when another route is bigger', () => {
  assert.equal(defaultRouteOf([a, b, c, d, e], routes, new Set(['a'])), small);
});

test('several dropped recordings pick the route with the most of them', () => {
  assert.equal(defaultRouteOf([a, b, c, d, e], routes, new Set(['a', 'b', 'c'])), small);
  assert.equal(defaultRouteOf([a, b, c, d, e], routes, new Set(['a', 'c', 'd'])), big);
});
