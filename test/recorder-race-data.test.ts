// Recorder: race and place columns written where they change, the car's facts
// on the first row, and file names that say where and what was driven. The
// analyzer must read such a take exactly like a plain one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { addCarFacts, createRecorder, notePlace, onlyChanges, suggestedName } from '../src/blackbox/core/recorder';
import { makeRun } from '../src/analyzer/parse';

test('race and place columns are written only where they change', () => {
  const columns = ['speed', 'race.name', 'district'];
  const rows = [
    ['1', 'Olympic Square', 'City Core'],
    ['2', 'Olympic Square', 'City Core'],
    ['3', '', 'City Core'],
    ['4', '', 'Beacon Hill'],
  ];
  onlyChanges(columns, rows);
  assert.deepEqual(rows, [
    ['1', 'Olympic Square', 'City Core'],
    ['2', '', ''],
    ['3', '~', ''],
    ['4', '', 'Beacon Hill'],
  ]);
});

test('car facts go on the first row only, at the end', () => {
  const columns = ['speed'];
  const rows = [['1'], ['2']];
  addCarFacts(columns, rows, { carKey: 7, power: 150000, gearRatios: [3, 2], dyno: { setup: 'circuit', custom: true }, police: 'x' }, '2026-12-15T08:00:00.000Z');
  assert.deepEqual(columns, ['speed', 'info.recordedAt', 'info.power', 'info.gearRatios.0', 'info.gearRatios.1', 'info.dyno.setup', 'info.dyno.custom']);
  assert.deepEqual(rows[0], ['1', '2026-12-15T08:00:00.000Z', '150000', '3', '2', 'circuit', 'true']);
  assert.deepEqual(rows[1], ['2', '', '', '', '', '', '']);
});

test('suggested file names say where and what was driven', () => {
  const d = new Date(2026, 11, 14, 23, 30, 5);
  const p = { place: '', roam: false, car: '' };
  assert.equal(suggestedName(p, d), 'nfsu2-blackbox-2026-12-14_23-30-05');
  notePlace(p, { district: 'City Core', carModel: '240SX' });
  assert.equal(suggestedName(p, d), 'City Core free roam - 240SX 2026-12-14_23-30-05');
  notePlace(p, { race: { kind: 'circuit', name: 'Olympic Square', reverse: true }, carModel: '240SX' });
  assert.equal(suggestedName(p, d), 'Olympic Square reverse - 240SX 2026-12-14_23-30-05');
  // a race, once known, is not replaced by the district of a later message
  notePlace(p, { race: { kind: 'none' }, district: 'Beacon Hill' });
  assert.equal(p.place, 'Olympic Square reverse');
  notePlace(p, { race: { kind: 'sprint', name: 'A/B: "x"' } });
  assert.equal(suggestedName(p, d), 'A B x - 240SX 2026-12-14_23-30-05');
});

/** The rows of a real take, turned back into feed messages with a race around them. */
function messagesOf(file: string, count: number) {
  const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const out: any[] = [];
  for (const line of lines.slice(1, count + 1)) {
    const cells = line.split(',');
    const m: any = { nfsu2: 'car' };
    head.forEach((h, i) => {
      const v = cells[i];
      if (v === undefined || v === '') return;
      const value = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v;
      const parts = h.split('.');
      let o = m;
      parts.slice(0, -1).forEach((k, j) => { o[k] = o[k] || (/^\d+$/.test(parts[j + 1]) ? [] : {}); o = o[k]; });
      o[parts[parts.length - 1]] = value;
    });
    m.race = { kind: 'sprint', name: 'Test Run', reverse: false, laps: 1, length: 3000, lap: 1, position: 1 };
    m.district = 'City Core';
    m.units = 'kmh';
    m.input = { device: 'keyboard', family: 'keyboard' };
    m.state = { driving: true, race: true, countdown: false, finished: false, paused: false, replay: false };
    out.push(m);
  }
  return out;
}

test('a take with race and car data reads the same in the analyzer', () => {
  const msgs = messagesOf('dataset/tests/blackbox.csv', 3000);
  const rec = createRecorder({ checked: false });
  rec.handleCarInfo({ nfsu2: 'car-info', carKey: msgs[0].carKey, power: 150000, mass: 1100, gearRatios: [3, 2, 1.5], finalDrive: [3.4, 3.4], dyno: { setup: 'circuit', custom: true } });
  rec.start();
  msgs.forEach((m) => rec.handleCarMessage(m));
  rec.stop();
  const csv = rec.state.csv;
  const lines = csv.trim().split('\r\n');
  const head = lines[0].split(',');
  // the race name on the first row only, the car facts at the end of the first row
  const at = head.indexOf('race.name');
  assert.ok(at > 0);
  assert.equal(lines[1].split(',')[at], 'Test Run');
  assert.equal(lines[2].split(',')[at], '');
  assert.equal(lines[1].split(',')[head.indexOf('info.power')], '150000');
  assert.equal(lines[1].split(',')[head.indexOf('info.dyno.setup')], 'circuit');
  assert.equal(lines.length, msgs.length + 1);
  assert.ok(rec.state.fileName.startsWith('Test Run - '));
  // every original column keeps its values
  const plain = createRecorder({ checked: false });
  plain.start();
  msgs.forEach((m) => { const { race, district, units, input, state, ...rest } = m; plain.handleCarMessage(Object.assign(rest, { state: { driving: true } })); });
  plain.stop();
  const a = makeRun({ id: 'a', name: 'with race data', text: csv });
  const b = makeRun({ id: 'b', name: 'plain', text: plain.state.csv });
  assert.equal(a.n, b.n);
  assert.equal(a.car, b.car);
  assert.deepEqual(a.c.time_s, b.c.time_s);
  assert.deepEqual(a.c.speed_mps, b.c.speed_mps);
  assert.equal(Math.round(a.d[a.n - 1]), Math.round(b.d[b.n - 1]));
});

test('a name with a comma does not add a column', () => {
  const msgs = messagesOf('dataset/tests/blackbox.csv', 20).map((m) => Object.assign(m, { race: Object.assign(m.race, { name: 'Test, Run' }) }));
  const rec = createRecorder({ checked: false });
  rec.start();
  msgs.forEach((m) => rec.handleCarMessage(m));
  rec.stop();
  const lines = rec.state.csv.trim().split('\r\n');
  const width = lines[0].split(',').length;
  lines.forEach((l) => assert.equal(l.split(',').length, width));
  assert.equal(lines[1].split(',')[lines[0].split(',').indexOf('race.name')], 'Test Run');
});

test('car-info of another car is never written into the take', () => {
  const msgs = messagesOf('dataset/tests/blackbox.csv', 50);
  const rec = createRecorder({ checked: false });
  rec.handleCarInfo({ nfsu2: 'car-info', carKey: 'someone-else', power: 1 });
  rec.start();
  msgs.forEach((m) => rec.handleCarMessage(m));
  rec.stop();
  const head = rec.state.csv.split('\r\n')[0].split(',');
  assert.ok(head.includes('info.recordedAt'));
  assert.ok(!head.includes('info.power'));
});
