// Best-lap offer: a race best is captured as a CSV with best_lap, kept for
// the recorder row, and can be taken out of delta times as a glitch.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installBestLap } from '@nfsu2/blackbox/recorder/BestLapRecorder';
import { buildRecorderCsvAsync } from '@nfsu2/blackbox/recorder/RecorderCsv';
import { CooperativeWork } from '@nfsu2/common/async/CooperativeWork';

async function withWindow<T>(win: any, fn: () => T | Promise<T>): Promise<T> {
  const previous = (globalThis as any).window;
  (globalThis as any).window = win;
  try { return await fn(); } finally { (globalThis as any).window = previous; }
}

test('a new best lap is captured with best_lap and its offer metadata', async () => {
  const listeners: Record<string, Array<(event: any) => void>> = {};
  const win: any = {
    addEventListener(type: string, fn: (event: any) => void) { (listeners[type] ||= []).push(fn); },
    SLPTuningUtils_NFSU2Common: { get: (k: string) => (k === 'bestCsv' ? true : undefined) },
  };
  const emit = (type: string, detail: any) => (listeners[type] || []).forEach((fn) => fn({ detail }));
  await withWindow(win, async () => {
    installBestLap();
    const best = win.SLPTuningUtils_NFSU2BestLap;
    emit('nfsu2-blackbox-feed', { nfsu2: 'route', track: 7, closed: true, points: [[0, 0], [50, 0], [50, 50]] });
    emit('nfsu2-blackbox-lap', { phase: 'start', race: 'Track 1|f' });
    let t = 0;
    for (let i = 0; i < 70; i++) {
      t += 1 / 60;
      if (i === 30) emit('nfsu2-blackbox-feed', { nfsu2: 'sector', lap: 1, sector: 1, sectorCount: 3, sectorTimeMs: 10000, valid: true });
      emit('nfsu2-blackbox-feed', {
        nfsu2: 'car', carKey: 'miata', carModel: 'MX-5', speed: 30,
        pos: [i * 0.5, 0, 0], time: t, throttle: 1, brake: 0, handbrake: 0,
        race: { kind: 'circuit', name: 'Track 1', laps: 3, lap: 1, reverse: false },
        state: { paused: false },
      });
    }
    emit('nfsu2-blackbox-lap', { phase: 'end', best: true, time: 30.123, race: 'Track 1|f', model: 'MX-5', run: 'r1', standing: false, gain: -0.25 });
    assert.equal(best.list().length, 1);
    const p = best.pending();
    assert.equal(p.time, 30.123);
    assert.equal(p.race, 'Track 1');
    assert.match(p.name, /Track 1 best lap 0m30\.12s/);
    assert.ok(p.take, 'the lap rows are kept as a take, not serialized at the finish line');
    const csv = await buildRecorderCsvAsync(p.take, new CooperativeWork({ budgetMs: 0 }));
    assert.ok(csv.includes('best_lap'));
    assert.ok(csv.includes('30.123'));
    // like any take: without the outline there is no game road and no ideal line (REG-0072)
    assert.match(csv, /info_route_points/);
    assert.match(csv, /sector_crossings/);
    assert.equal(p.saved, false);

    // "Not a real lap" removes the run from delta times and drops the offer.
    let removed = '';
    win.SLPTuningUtils_NFSU2Delta = { removeRun: (run: string) => { removed = run; } };
    best.glitch(p.id);
    assert.equal(removed, 'r1');
    assert.equal(best.list().length, 0);
  });
});

test('a canyon run in free roam is offered under its own name, not the district (ISSUE-0028)', async () => {
  const listeners: Record<string, Array<(event: any) => void>> = {};
  const win: any = {
    addEventListener(type: string, fn: (event: any) => void) { (listeners[type] ||= []).push(fn); },
    SLPTuningUtils_NFSU2Common: { get: (key: string) => (key === 'bestCsv' ? true : undefined) },
  };
  const emit = (type: string, detail: any) => (listeners[type] || []).forEach((fn) => fn({ detail }));
  await withWindow(win, () => {
    installBestLap();
    emit('nfsu2-blackbox-lap', { phase: 'start', race: 'Deadfall Junction downhill|f' });
    for (let step = 0; step < 70; step++) {
      emit('nfsu2-blackbox-feed', {
        nfsu2: 'car', carKey: 'miata', carModel: 'MX-5', speed: 30, district: 'City Core',
        pos: [step * 0.5, 0, 0], time: step / 60, race: { kind: 'none', name: '' }, state: { paused: false },
      });
    }
    emit('nfsu2-blackbox-lap', { phase: 'end', best: true, time: 136.88, race: 'Deadfall Junction downhill|f', routeKey: 'canyon:7007:down', run: 'r1' });
    const offer = win.SLPTuningUtils_NFSU2BestLap.pending();
    assert.equal(offer.race, 'Deadfall Junction downhill');
    assert.match(offer.name, /^Deadfall Junction downhill best lap /);
  });
});

test('best-lap capture and offer are wired into Blackbox startup', () => {
  const start = readFileSync('src/blackbox/ui/start.ts', 'utf8');
  const lap = start.indexOf('installBestLap()');
  const offer = start.indexOf('installBestOffer()');
  assert.ok(lap >= 0 && offer >= 0);
  assert.ok(lap < start.indexOf('connectCarFeed(FEED_EVENT)'));
  assert.ok(offer > start.indexOf('installSettings()'));
  assert.ok(offer < start.indexOf('installOptions()'));
  assert.ok(start.indexOf('this.options.updater?.()') > start.indexOf('installOptions()'));
  assert.match(readFileSync('src/blackbox/targets/extension/index.ts', 'utf8'), /updater: installUpdater/);
  const css = readFileSync('src/common/ui/panel.css', 'utf8');
  assert.match(css, /\.bx-bestrow/);
  assert.match(readFileSync('src/blackbox/ui/best-offer.ts', 'utf8'), /Not a real lap/);
  assert.match(readFileSync('src/blackbox/settings/delta-section.ts', 'utf8'), /bestAuto/);
  const two = readFileSync('src/blackbox/settings/delta-section.ts', 'utf8');
  assert.match(two, /bestFormat/);
  assert.match(readFileSync('src/blackbox/ui/best-offer.ts', 'utf8'), /Save/);
  assert.doesNotMatch(readFileSync('src/blackbox/ui/best-offer.ts', 'utf8'), /Save CSV/);
  const widget = JSON.parse(readFileSync('src/blackbox/targets/widget/widget.json', 'utf8'));
  const bestFormat = widget.settings.find((item: { key: string }) => item.key === 'best_format');
  assert.equal(bestFormat.default, 'auto');
  assert.deepEqual(bestFormat.options.map((option: { value: string }) => option.value), ['auto', 'csv', 'zip', 'jsonl']);
  assert.match(readFileSync('src/blackbox/ui/updater.ts', 'utf8'), /compareVersions/);
});
