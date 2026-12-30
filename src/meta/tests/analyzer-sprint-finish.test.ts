// Auto sprint finish: an impact marks the road end, not the common finish.
import assert from 'node:assert/strict';
import test from 'node:test';
import { sprintFinish } from '@nfsu2/analyzer/routes';

function run(id: string, length: number, impactAt?: number): any {
  const n = 41;
  const d = Array.from({ length: n }, (_, i) => (length * i) / (n - 1));
  const impacts = Array.from({ length: n }, () => 0);
  const impactDv = Array.from({ length: n }, () => 0);
  if (impactAt != null) {
    const i = d.findIndex((v) => v >= impactAt);
    if (i > 0 && i < n) {
      impacts[i] = impacts[i - 1] + 1;
      impactDv[i] = 50;
    }
  }
  return {
    id,
    name: id,
    i0: 0,
    n,
    d,
    c: { events_impacts: impacts, events_impact_dv: impactDv },
  };
}

test('the auto sprint finish is the shortest full run, not a late impact', () => {
  const longest = run('long', 7600, 7550);
  const normal = [run('a', 7380), run('b', 7260), run('partial', 1250)];
  const route: any = { runs: [longest, ...normal], rep: longest };
  assert.equal(sprintFinish(route), 7260, 'the impact past the others must not become the shared finish');
});

test('a short partial run does not drag the common finish down', () => {
  const longest = run('long', 7600);
  const route: any = { runs: [longest, run('a', 7380), run('b', 7260), run('partial', 1250)], rep: longest };
  assert.equal(sprintFinish(route), 7260);
});

test('a saved manual finish still wins and a single run ends at its own end', () => {
  const only = run('long', 7600, 7550);
  assert.equal(sprintFinish({ runs: [only], rep: only } as any), 7600);
  only.fin = 7000;
  assert.equal(sprintFinish({ runs: [only], rep: only } as any), 7000);
});
