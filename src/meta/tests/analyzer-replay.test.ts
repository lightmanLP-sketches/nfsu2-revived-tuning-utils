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
    const { ReplayController } = await import('@nfsu2/analyzer/app/replay');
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

test('replay track zoom keeps the point under the cursor fixed', async () => {
  const raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (() => 1) as typeof requestAnimationFrame;
  try {
    const { ReplayController } = await import('@nfsu2/analyzer/app/replay');
    const { panForZoom } = await import('@nfsu2/analyzer/replay/zoom');
    const seg: any = { key: '1:1', n: 2, t: [0, 2], x: [0, 100], c: {}, time: 2, complete: true };
    const cv = { clientWidth: 600, clientHeight: 400 };
    const controller = new ReplayController({
      scope: {
        $: (id: string) => (id === 'ghost' ? cv : null),
        add: () => {}, h: () => '', h3: () => '', opts: () => '',
        document: { addEventListener() {} },
      } as any,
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
      clock: { clock: 0, rate: 1, leader: '1:1' } as any,
      at: () => ({}) as any,
      drawLines: (() => {}) as any,
      diffChannel: () => [] as any,
      palette: () => [],
      isCircuit: () => false,
    });
    controller.camZoom(1.15, { x: 420, y: 120 });
    const opts = controller.cameraOpts([seg], {}, {});
    assert.equal(opts.zoomMul, 1.15);
    const expected = panForZoom({ x: 0, y: 0 }, { x: 300, y: 200 }, { x: 420, y: 120 }, 1.15);
    assert.deepEqual({ x: opts.px, y: opts.py }, expected);
    assert.ok(expected.x !== 0 || expected.y !== 0, 'zoom away from the centre moved the pan');
  } finally {
    globalThis.requestAnimationFrame = raf;
  }
});
