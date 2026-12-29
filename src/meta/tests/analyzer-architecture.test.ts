// REG-0023: the analyzer is a set of real ES/TS modules. PR 4.2 replaced it
// with shared-scope `parts/*.js` joined in one function by a custom plugin; that
// is not decomposition, so this guard fails if it ever returns.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createReportPage } from '@nfsu2/analyzer/export/report-page';
import { PAGE_PARTS } from '@nfsu2/analyzer/app/environment';
import { LEVELS } from '@nfsu2/analyzer/settings/levels';
import { createToolbar } from '@nfsu2/analyzer/ui/toolbar';
import { AppListeners } from '@nfsu2/analyzer/ui/listeners';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

test('the analyzer keeps real module boundaries (no shared-scope parts join)', () => {
  assert.equal(
    existsSync('src/meta/scripts/analyzer-parts.mjs'),
    false,
    'src/meta/scripts/analyzer-parts.mjs concatenates analyzer parts into one shared scope',
  );
  assert.equal(existsSync('src/analyzer/parts'), false, 'src/analyzer/parts is a shared-scope part tree');

  const files = walk('src/analyzer').filter(
    (f) => /\.(ts|js)$/.test(f) && !f.endsWith('.d.ts') && !f.endsWith('.test.ts'),
  );
  assert.ok(files.length > 20, 'expected the analyzer modules to exist, found ' + files.length);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    assert.match(
      text,
      /^\s*(import|export)\b/m,
      path.relative('.', file) + ' has no import/export: it is not a module',
    );
  }
});

test('analyzer module layers keep their dependency direction', () => {
  const files = walk('src/analyzer').filter((f) => /\\.ts$/.test(f) && !f.endsWith('.test.ts'));
  const imports = (file: string): string[] => {
    const text = readFileSync(file, 'utf8');
    return [...text.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => path.resolve(path.dirname(file), m[1]));
  };
  for (const file of files) {
    const rel = path.relative('src/analyzer', file).replaceAll('\\', '/');
    const targets = imports(file);
    if (rel.startsWith('tables/') || rel.startsWith('analysis/')) {
      for (const target of targets) {
        const targetRel = path.relative(path.resolve('src/analyzer'), target);
        assert.equal(
          targetRel.startsWith('app') || targetRel.startsWith('ui') || targetRel.startsWith('screens'),
          false,
          rel + ' must stay independent of app/ui/screens, imports ' + targetRel,
        );
      }
    }
    if (/^blackbox\/version$/.test(rel) === false) {
      for (const target of targets) {
        const targetRel = path.relative(path.resolve('src/analyzer'), target).replaceAll('\\', '/');
        assert.equal(
          targetRel.startsWith('../live') || targetRel.startsWith('../delta'),
          false,
          rel + ' must not import live/delta directly: ' + targetRel,
        );
      }
    }
  }
});

test('analyzer tables and analysis do not reach into the app composition root', () => {
  const data = readFileSync('src/analyzer/tables/data.ts', 'utf8');
  assert.doesNotMatch(data, /from\s+['"][^'"]*app\/index['"]/, 'table data must not import app/index');
  assert.ok(/export function brakeTableOf\b/.test(data), 'brakeTableOf is an explicit table producer export');
});

test('a settings backup restores personal settings through the shared validator', async () => {
  const { createBackup } = await import('@nfsu2/analyzer/export/backup');
  const { DEF } = await import('@nfsu2/analyzer/settings/defaults');
  const S: any = { units: 'kmh', theme: 'ug', thrDead: 1 };
  let kept = false;
  const backup = createBackup({
    groups: () => [],
    all: () => [],
    keep: () => (kept = true),
    saveFile: () => {},
    stampName: (b: string, e: string) => b + '.' + e,
    makeZip: async () => new Blob(),
    record: (r: any) => r,
    settings: () => S,
    DEF,
    onSettings: () => {},
  });
  const runs = backup.fromBackup(
    JSON.stringify({
      app: 'blackbox-analyzer',
      kind: 'settings',
      version: 1,
      settings: { units: 'mph', theme: 'custom', thrDead: 'not-a-number', custom: { name: 'Mine', colors: {} }, mine: {} },
      mine: { A: { units: 'mph' } },
    }),
  );
  assert.deepEqual(runs, []);
  assert.equal(S.units, 'mph');
  assert.equal(S.theme, 'custom', 'a valid theme choice is applied');
  assert.equal(S.thrDead, 1, 'a wrong type is ignored by takeSettings');
  assert.equal(kept, true);
});

test('replay keyboard shortcuts trigger the replay controller actions', () => {
  const document = {
    addEventListener(type: string, handler: (event: any) => void) {
      if (type === 'keydown') keydown = handler;
    },
    querySelectorAll: () => [],
    createElement: () => ({}),
    documentElement: { style: {} },
  } as any;
  let keydown: ((event: any) => void) | null = null;
  const calls: string[] = [];
  const clock = { clock: 10 };
  const sel: any = { SEGS: [{}], S: { theme: 'dark', manual: {} }, library: [], routeId: '', carSel: 0 };
  const view: any = { tab: 'replay', lapsOpen: false, jobStop: null };
  const element = (id: string) => ({ id, open: false, hidden: false, style: {}, addEventListener() {}, querySelectorAll: () => [], classList: { add() {}, remove() {} } });
  const deps: any = {
    document,
    $: element,
    addEventListener: () => {},
    sel,
    view,
    clock,
    visibleTabs: () => [['replay', 'Replay']],
    corners: () => [],
    span: () => 20,
    selected: () => [{}],
    replaySeek: (t: number) => calls.push('seek:' + t),
    replayCycleCam: () => calls.push('cam'),
    replayZoom: (f: number) => calls.push('zoom:' + f),
    stop: () => calls.push('stop'),
    playPause: () => calls.push('play'),
    replayFrame: () => calls.push('frame'),
    tables: { onToggle() {}, pointerDown() {}, pointerMove() {}, pointerUp() {} },
    options: {}, lapsPanel: {}, settingsUI: {}, clearPanel: {},
  };
  (globalThis as any).innerWidth = 1200;
  try { new AppListeners(deps); } finally { delete (globalThis as any).innerWidth; }
  assert.ok(keydown, 'keydown listener installed');
  const press = (key: string) => keydown!({ key, ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} });
  press('r'); press('c'); press('+'); press('='); press('-'); press(','); press('.'); press(' ');
  assert.deepEqual(calls, [
    'seek:0', 'cam', 'zoom:1.3', 'zoom:1.3', 'zoom:' + (1 / 1.3), 'seek:' + (10 - 1 / 60), 'seek:' + (10 + 1 / 60), 'play',
  ]);
  assert.equal(clock.clock, 10);
});

test('the jump list is built from visible headings and skips hidden sections and help marks', () => {
  class FakeElement {
    classList = { contains: () => true };
    textContent = '?';
  }
  class FakeText {
    constructor(readonly data: string) {}
  }
  Object.assign(globalThis, { Element: FakeElement, Text: FakeText });
  try {
  const heads = [
    { name: 'Overview', hidden: false, text: 'Overview' },
    { name: 'Braking', hidden: false, text: 'Braking ?' },
    { name: 'Exit', hidden: false, text: 'Exit' },
    { name: 'Hidden', hidden: true, text: 'Hidden' },
  ].map(({ name, hidden, text }) => ({
    matches: (selector: string) => selector === 'h2',
    closest: () => (hidden ? {} : null),
    childNodes: [new FakeText(text), Object.assign(new FakeElement(), { textContent: '?' })],
    textContent: text,
    classList: { contains: () => false },
  }));
  const dock = { innerHTML: '', offsetHeight: 20 };
  const dockzoom = { hidden: false, textContent: '', offsetHeight: 10 };
  const document = {
    documentElement: { style: { setProperty() {}, getPropertyValue: () => '' } },
  } as any;
  const toolbar = createToolbar({
    document,
    $: ((id: string) => (id === 'dock' ? dock : id === 'dockzoom' ? dockzoom : { hidden: false, offsetHeight: 0 })) as any,
    scroll: { to() {}, y: 0 },
    view: () => ({ querySelectorAll: () => heads } as any),
    selected: () => [],
    opts: () => '',
    esc: (text: string) => text,
    km: (value: number) => String(value),
    groupPair: () => null,
    refSelect: () => '',
    countMenu: () => '',
    dispMenu: () => '',
    sel: { SEGS: [], S: { groups: [] } } as any,
    viewState: { tab: 'overview', va: '', vb: '', zoom: null, linked: [] } as any,
  });
  toolbar.renderDock();
  assert.equal(toolbar.jumpHeads().length, 3);
  assert.match(dock.innerHTML, /data.*jump|id="jump"/);
  assert.match(dock.innerHTML, /Overview/);
  assert.doesNotMatch(dock.innerHTML, /Hidden/);
  assert.match(dock.innerHTML, /Exit/);
  } finally { delete (globalThis as any).Element; delete (globalThis as any).Text; }
});

test('view level names stay within the documented presets', () => {
  assert.equal(Object.values(LEVELS).some((level) => level.name === 'custom'), false, 'no lowercase custom placeholder');
  assert.ok(Object.keys(LEVELS).length >= 3);
});

test('the corner close-up draws selected lap lines and markers', async () => {
  const { createCornerCloseup } = await import('@nfsu2/analyzer/report/corner-closeup');
  const calls: string[] = [];
  const g = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 0,
    beginPath() {
      calls.push('begin');
    },
    moveTo() {
      calls.push('move');
    },
    lineTo() {
      calls.push('line');
    },
    stroke() {
      calls.push('stroke');
    },
    arc() {
      calls.push('arc');
    },
    rect() {
      calls.push('rect');
    },
    fill() {
      calls.push('fill');
    },
  };
  const closeup = createCornerCloseup({
    at: (_s, v, x) => (Array.isArray(v) ? v[Math.round(x)] ?? null : null),
    projector: (pts) => (_x: number, _y: number) => [pts[0][2], pts[0][2]],
    text: () => calls.push('text'),
    theme: () => ({ fg: '#fff' }),
    detail: () => ({ brake: 1, full: 2 }),
  });
  const lap = { color: '#f00', c: { pos_x: [0, 1, 2, 3, 4, 5, 6], pos_y: [0, 1, 2, 3, 4, 5, 6] } };
  closeup(g, 0, 0, 100, 100, { a: 0, b: 6 }, [lap]);
  assert.ok(calls.includes('stroke'));
  assert.ok(calls.includes('rect'), 'braking marker drawn');
  assert.ok(calls.includes('arc'), 'full-throttle marker drawn');
  assert.ok(calls.includes('text'), 'entry label drawn');
});

test('a saved report carries every part of the page (REG-0055)', () => {
  const page = readFileSync('src/analyzer/index.html', 'utf8').split('<body>')[1].split('<script')[0];
  // only what stands directly in the body: the indented parts are inside #layout
  const parts = [...page.matchAll(/^<(?:div|dialog|label|button)\b[^>]*\bid="([^"]+)"/gm)].map(([, id]) => `#${id}`);
  const inside = ['#dock', '#view'];
  assert.ok(parts.includes('#cropper') && parts.includes('#layout'));
  assert.deepEqual(parts.filter((part) => !PAGE_PARTS.includes(part) && !inside.includes(part)), []);
});

test('a saved report gives its recordings back (REG-0055)', async () => {
  const elements: Record<string, { textContent: string }> = { css: { textContent: 'body{}' }, app: { textContent: 'run()' } };
  let saved = '';
  const { saveReport, readEmbedded } = createReportPage({
    $: (id: string) => elements[id],
    SHELL: '<header></header>',
    record: (run: object) => run,
    all: () => [{ id: 7, name: 'lap', text: 'x\n1.23456789' }],
    routeId: () => 'route',
    settings: () => ({ units: 'mph', driverName: 'Rachel' }),
    saveFile: async (_name: string, file: Blob) => { saved = await file.text(); },
    stampName: () => 'report.html',
  });
  await saveReport();
  elements.embedded = { textContent: saved.split('id="embedded" type="text/plain">')[1].split('</script>')[0] };
  const back = await readEmbedded();
  assert.equal(back.route, 'route');
  assert.deepEqual(back.runs, [{ id: 7, name: 'lap', text: 'x\n1.2346' }]);
  assert.equal(back.settings.driverName, '', 'your name stays with you');
});
