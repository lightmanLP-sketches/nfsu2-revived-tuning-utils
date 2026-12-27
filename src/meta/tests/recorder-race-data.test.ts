// Recorder: the approved fields from the field-coverage table are written on
// every row, file names say where and what was driven, and the analyzer reads
// such a take exactly like a plain one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createRecorder } from '@nfsu2/blackbox/recorder/Recorder';
import { notePlace, suggestedName } from '@nfsu2/blackbox/recorder/PlaceFormatter';
import { makeRun } from '@nfsu2/analyzer/parse';

test('only the approved table fields are added, and every row carries them', () => {
  const msgs = messagesOf('dataset/tests/blackbox.csv', 5);
  const rec = createRecorder({ checked: false });
  rec.start();
  msgs.forEach((m) => rec.handleCarMessage(m));
  rec.stop();
  const lines = rec.state.csv.trim().split('\r\n');
  const head = lines[0].split(',');
  const has = (name: string) => head.includes(name);

  // the additions marked in sketches/field-coverage.csv
  for (const name of ['drift_score', 'race_kind', 'lap', 'lap_time_s', 'race_name', 'progress', 'track', 'map', 'district', 'hydraulics_state', 'hydraulics_mode', 'state_finished', 'race_lap_time', 'race_time_s'])
    assert.ok(has(name), 'missing approved column ' + name);
  // the site's newer race fields the v3 format takes in (0018-compat-format-design.md)
  for (const name of ['race_reverse', 'race_laps', 'race_position'])
    assert.ok(has(name), 'missing v3 race column ' + name);
  // fields the field decisions leave out
  for (const name of ['race_length_m', 'units', 'input_device', 'input_family', 'state_race', 'state_countdown', 'state_paused', 'state_driving', 'state_replay', 'race.racers', 'race.bestLap', 'race.driftPending', 'race.driftMultiplier', 'info_power'])
    assert.ok(!has(name), 'unapproved column written: ' + name);
  const infoAt = head.indexOf('recorded_at');
  assert.ok(infoAt >= 0, 'take metadata column written');

  // every row holds the values: no blanking of unchanged columns, no '~'
  const nameAt = head.indexOf('race_name');
  const stateAt = head.indexOf('hydraulics_state');
  const modeAt = head.indexOf('hydraulics_mode');
  lines.slice(1).forEach((line, rowIndex) => {
    const cells = line.split(',');
    assert.equal(cells.length, head.length);
    assert.equal(cells[nameAt], 'Test Run');
    assert.equal(cells[stateAt], 'ready');
    assert.equal(cells[modeAt], 'bounce');
    assert.equal(cells[infoAt], rowIndex === 0 ? cells[infoAt] : '');
    if (rowIndex === 0) assert.ok(cells[infoAt].length > 0);
    assert.ok(!cells.includes('~'));
  });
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
  // a game-localised reverse name already says reverse; do not append English
  notePlace(p, { track: 4001, race: { kind: 'circuit', name: 'Внешнее кольцо (разворот)', reverse: true }, carModel: '240SX' });
  assert.equal(suggestedName(p, d), 'Внешнее кольцо (разворот) - 240SX 2026-12-14_23-30-05');
  notePlace(p, { race: { kind: 'sprint', name: 'A/B: "x"' } });
  assert.equal(suggestedName(p, d), 'A B x - 240SX 2026-12-14_23-30-05');
});

/** The rows of a real take, turned back into feed messages with the extra fields around them. */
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
    m.race = {
      kind: 'sprint', name: 'Test Run', reverse: false, lap: 1, laps: 1, position: 1,
      racers: 4, lapTime: 1.5, lastLap: 2.5, bestLap: 2.5, raceTime: 3.5,
      length: 3000, progress: 0.5, driftScore: 0, driftPending: 0, driftMultiplier: 1,
    };
    m.track = 4001;
    m.map = 'bayview';
    m.district = 'City Core';
    m.units = 'kmh';
    m.input = { device: 'keyboard', family: 'keyboard' };
    m.state = { driving: true, race: true, countdown: false, finished: false, paused: false, replay: false };
    m.hydraulics = { state: 'ready', mode: 'bounce' };
    out.push(m);
  }
  return out;
}

test('a take with race and hydraulics data reads the same in the analyzer', () => {
  const msgs = messagesOf('dataset/tests/blackbox.csv', 3000);
  const rec = createRecorder({ checked: false });
  rec.start();
  msgs.forEach((m) => rec.handleCarMessage(m));
  rec.stop();
  const csv = rec.state.csv;
  const lines = csv.trim().split('\r\n');
  const head = lines[0].split(',');
  assert.ok(head.includes('race_name'));
  assert.equal(lines[1].split(',')[head.indexOf('race_name')], 'Test Run');
  assert.equal(lines[2].split(',')[head.indexOf('race_name')], 'Test Run');
  assert.equal(lines.length, msgs.length + 1);
  assert.ok(rec.state.fileName.startsWith('Test Run - '));

  // every original column keeps its values
  const plain = createRecorder({ checked: false });
  plain.start();
  msgs.forEach((m) => {
    const { race, track, hydraulics, ...rest } = m;
    plain.handleCarMessage(rest);
  });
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
  const at = lines[0].split(',').indexOf('race_name');
  lines.slice(1).forEach((l) => {
    assert.equal(l.split(',').length, width);
    assert.equal(l.split(',')[at], 'Test Run');
  });
});


test('the previous take keeps its name and puts the prev marker at the end', () => {
  const rec = createRecorder({ checked: false });
  rec.state.fileName = 'Olympic Square reverse - 240SX 2026-12-14_23-30-05.csv';
  assert.equal(rec.outputFileName(), 'Olympic Square reverse - 240SX 2026-12-14_23-30-05.csv');
  rec.start();
  assert.equal(rec.outputFileName(), 'Olympic Square reverse - 240SX 2026-12-14_23-30-05 - previous.csv');
  rec.stop();
  rec.state.fileName = 'nfsu2-blackbox-2026-12-14_23-30-05.csv';
  rec.start();
  assert.equal(rec.outputFileName(), 'nfsu2-blackbox-2026-12-14_23-30-05-prev.csv');
});
