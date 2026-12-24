// REG-0023: the analyzer is a set of real ES/TS modules. PR 4.2 replaced it
// with shared-scope `parts/*.js` joined in one function by a custom plugin; that
// is not decomposition, so this guard fails if it ever returns.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createReportPage } from '../../analyzer/save/report-page';
import { PAGE_PARTS } from '../../analyzer/app/environment';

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

  const build = readFileSync('src/meta/scripts/build.mjs', 'utf8');
  assert.equal(build.includes('analyzer-parts'), false, 'build.mjs must not join analyzer parts in one scope');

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

test('the table producers receive every dependency app/index wires into TD()', () => {
  const data = readFileSync('src/analyzer/tables/data.ts', 'utf8');
  const index = readFileSync('src/analyzer/app/index.ts', 'utf8');
  const needed = new Set<string>();
  for (const m of data.matchAll(/(?<![\w.])d\.([A-Za-z_]\w*)/g)) needed.add(m[1]);
  const td = index.slice(index.indexOf('const TD = () => ({'));
  const body = td.slice(td.indexOf('({') + 2, td.indexOf('\n  });', td.indexOf('({')));
  const wired = new Set<string>();
  for (const line of body.split('\n')) {
    const m = line.match(/^\s*(?:get\s+)?([A-Za-z_]\w*)\s*[:,]?/);
    if (m) wired.add(m[1]);
  }
  const missing = [...needed].filter((k) => !wired.has(k));
  assert.deepEqual(missing, [], 'tables/data.ts reads TD() properties app/index does not supply');
});

test('a settings backup restores personal settings through the shared validator', async () => {
  const { createBackup } = await import('../../analyzer/save/backup');
  const { DEF } = await import('../../analyzer/settings/defaults');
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

test('replay keyboard shortcuts cover PR and the documented feature set', () => {
  const listeners = readFileSync('src/analyzer/ui/listeners.ts', 'utf8');
  for (const key of ["e.key === 'r'", "e.key === ','", "e.key === '.'", "e.key === 'c'", "e.key === '+'", "e.key === '='", "e.key === '-'"])
    assert.ok(listeners.includes(key), 'missing replay shortcut branch ' + key);
  const replay = readFileSync('src/analyzer/app/replay.ts', 'utf8');
  assert.match(replay, /cycleCam\(\): void/, 'ReplayController must expose camera cycling');
  assert.match(replay, /camZoom\(f: number\): void/, 'ReplayController must expose camera zoom');
  const settings = readFileSync('src/analyzer/screens/settings.ts', 'utf8');
  assert.match(settings, /R: back to the start/, 'Settings keyboard copy must mention R');
});

test('view presets and jump list match the feature document', () => {
  const frame = readFileSync('src/analyzer/ui/frame.ts', 'utf8');
  assert.equal(frame.includes('View: custom'), false, 'view preset must not contain an extra lowercase placeholder');
  const toolbar = readFileSync('src/analyzer/ui/toolbar.ts', 'utf8');
  assert.ok(toolbar.includes("'h2.part,h3,.card>b'"), 'jump list must include part headings');
  assert.ok(toolbar.includes("!e.closest('[hidden]')"), 'jump list must skip hidden sections');
  assert.ok(toolbar.includes("classList.contains('qi')"), 'jump labels must strip help marks');
  const listeners = readFileSync('src/analyzer/ui/listeners.ts', 'utf8');
  assert.ok(listeners.includes('this.deps.jumpHeads()'), 'jump selection must use the same filtered heading list');
});

test('the corner close-up draws selected lap lines and markers', async () => {
  const { createCornerCloseup } = await import('../../analyzer/report/corner-closeup');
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
