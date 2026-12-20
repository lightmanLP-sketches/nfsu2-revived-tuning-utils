import assert from 'node:assert/strict';
import test from 'node:test';

test('replay advances when requestAnimationFrame invokes its callback unbound', async () => {
  const raf = globalThis.requestAnimationFrame;
  let next: ((now: number) => void) | null = null;
  globalThis.requestAnimationFrame = ((cb: (now: number) => void) => {
    next = cb;
    return 1;
  }) as typeof requestAnimationFrame;
  try {
    const { ReplayController } = await import('../src/analyzer/app/replay');
    const seg: any = { key: '1:1', n: 2, t: [0, 2], x: [0, 100], c: {}, time: 2, complete: true };
    const clock = { clock: 0, rate: 1, leader: '1:1', follow: false };
    const controller = new ReplayController({
      scope: { $: () => null, add: () => {}, h: () => '', h3: () => '', opts: () => '', document: { addEventListener() {} } } as any,
      themeish: { look: () => ({}) } as any,
      V: {},
      selected: () => [seg],
      fit: () => [{}, 100] as any,
      text: () => 0 as any,
      label: () => 'x' as any,
      spd: () => '' as any,
      unit: () => '',
      fastest: () => seg as any,
      refState: () => '',
      moments: () => [],
      isTorn: () => false,
      view: { clip: null, tab: 'replay' } as any,
      sel: { S: {}, LEN: 100, REF: seg } as any,
      clock: clock as any,
      at: () => ({}) as any,
      drawLines: (() => {}) as any,
      diffChannel: () => [] as any,
      palette: () => [],
      isCircuit: () => false,
    });
    controller.playPause();
    assert.equal(typeof next, 'function', 'play did not schedule an animation frame');
    const first = next;
    next = null;
    const before = clock.clock;
    first((globalThis.performance?.now?.() || 0) + 100);
    assert.ok(clock.clock > before, 'the replay clock stayed frozen');
    assert.equal(typeof next, 'function', 'the next animation frame was not scheduled');
  } finally {
    globalThis.requestAnimationFrame = raf;
  }
});
