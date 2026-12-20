// Recorder 4.2 core: auto-start modes, idle stop, pause capture, dynamic
// columns, and optional car-info snapshots written on every fact change.
import assert from 'node:assert/strict';
import test from 'node:test';
import { autoMode, createRecorder, type AutoStart } from '../src/blackbox/recorder/Recorder';

const car = (n: number, time: number, extra: any = {}) => ({
  nfsu2: 'car', car: true, carKey: 1, time, speed: 20, throttle: 1,
  carModel: '240SX', state: { driving: true }, ...extra,
});

test('auto-start modes: old checkbox maps to once; once switches off; always rearms after standing still', () => {
  assert.equal(autoMode({}), 'off');
  assert.equal(autoMode({ checked: false }), 'off');
  assert.equal(autoMode({ checked: true }), 'once');
  assert.equal(autoMode({ mode: 'always', checked: false }), 'always');
  assert.equal(autoMode({ mode: 'off', checked: true }), 'off');

  const seen: string[] = [];
  const auto: AutoStart = { mode: 'once' };
  const rec = createRecorder(auto, { onAutoChange: (m) => seen.push(m) });
  let t = 0;
  rec.handleCarMessage(car(0, t, { speed: 0 }));
  rec.handleCarMessage(car(0, (t += 1 / 60), { speed: 20 }));
  assert.equal(rec.state.recording, true);
  assert.equal(auto.mode, 'off');
  assert.deepEqual(seen, ['off']);
  rec.stop();
  rec.handleCarMessage(car(0, (t += 1 / 60), { speed: 20 }));
  assert.equal(rec.state.recording, false);

  const always = createRecorder({ mode: 'always' });
  t = 0;
  always.handleCarMessage(car(0, t, { speed: 0 }));
  always.handleCarMessage(car(0, (t += 1 / 60), { speed: 20 }));
  assert.equal(always.state.recording, true);
  always.stop();
  always.handleCarMessage(car(0, (t += 1 / 60), { speed: 20 }));
  assert.equal(always.state.recording, false, 'no restart while rolling');
  always.handleCarMessage(car(0, (t += 1 / 60), { speed: 0 }));
  always.handleCarMessage(car(0, (t += 1 / 60), { speed: 20 }));
  assert.equal(always.state.recording, true, 'rearms after standstill');
});

test('pause capture: no rows while state.paused, and idle stop obeys hooks', () => {
  let hold = false;
  let stopped = 0;
  const rec = createRecorder({ mode: 'off' }, {
    idleStopSeconds: () => 1,
    holdIdleStop: () => hold,
    onIdleStop: () => stopped++,
  });
  rec.start();
  let t = 0;
  rec.handleCarMessage(car(0, (t += 1 / 60), { throttle: 1 }));
  rec.handleCarMessage(car(0, (t += 1 / 60), { throttle: 0, state: { driving: true, paused: true } }));
  assert.equal(rec.state.rows.length, 1, 'paused frame is not recorded');
  hold = true;
  for (let i = 0; i < 90; i++) rec.handleCarMessage(car(0, (t += 1 / 60), { throttle: 0 }));
  assert.equal(rec.state.recording, true, 'held by hook');
  hold = false;
  for (let i = 0; i < 90; i++) rec.handleCarMessage(car(0, (t += 1 / 60), { throttle: 0 }));
  assert.equal(rec.state.recording, false);
  assert.equal(stopped, 1);
});

test('dynamic columns: fields appearing later are added and earlier rows are padded', () => {
  const rec = createRecorder({ mode: 'off' });
  rec.start();
  let t = 0;
  rec.handleCarMessage({ nfsu2: 'car', car: true, carKey: 1, time: t, speed: 20, throttle: 1, district: 'City Core', state: { driving: true } });
  rec.handleCarMessage(car(0, (t += 0.1), { race: { kind: 'circuit', name: 'Olympic Square', reverse: true, lap: 1 }, state: { driving: true, race: true } }));
  rec.stop();
  const lines = rec.state.csv.trim().split('\r\n');
  const head = lines[0].split(',');
  const nameAt = head.indexOf('race.name');
  assert.ok(nameAt >= 0);
  assert.equal(lines[1].split(',').length, head.length);
  assert.equal(lines[1].split(',')[nameAt], '');
  assert.equal(lines[2].split(',')[nameAt], 'Olympic Square');
});

test('optional car-info writes a full snapshot on every fact change and blanks between', () => {
  const rec = createRecorder({ mode: 'off' });
  rec.handleCarInfo({ nfsu2: 'car-info', carKey: 1, power: 150000, mass: 1100, gearRatios: [3, 2], dyno: { setup: 'circuit', custom: false }, name: 'x', rating: 9, stance: { camber: 1 } });
  rec.start();
  let t = 0;
  rec.handleCarMessage(car(0, (t += 0.1)));
  rec.handleCarMessage(car(0, (t += 0.1)));
  rec.handleCarInfo({ nfsu2: 'car-info', carKey: 1, power: 160000, mass: 1100, gearRatios: [3, 2], dyno: { setup: 'circuit', custom: true } });
  rec.handleCarMessage(car(0, (t += 0.1)));
  rec.handleCarMessage(car(0, (t += 0.1)));
  // car change uses its own car-info and triggers another snapshot
  rec.handleCarInfo({ nfsu2: 'car-info', carKey: 2, power: 200000, mass: 1200 });
  rec.handleCarMessage(car(0, (t += 0.1), { carKey: 2 }));
  rec.handleCarMessage(car(0, (t += 0.1), { carKey: 2 }));
  rec.stop();

  const lines = rec.state.csv.trim().split('\r\n');
  const head = lines[0].split(',');
  const at = (name: string) => head.indexOf(name);
  for (const bad of ['info.name', 'info.rating', 'info.stance.camber']) assert.equal(at(bad), -1);
  assert.ok(at('info.recordedAt') >= 0);
  assert.ok(at('info.power') >= 0);

  const value = (line: string, name: string) => line.split(',')[at(name)];
  assert.equal(value(lines[1], 'info.power'), '150000');
  assert.equal(value(lines[1], 'info.mass'), '1100');
  assert.equal(value(lines[1], 'info.dyno.setup'), 'circuit');
  assert.equal(value(lines[1], 'info.recordedAt').length > 0, true);
  assert.equal(value(lines[2], 'info.power'), '');
  assert.equal(value(lines[2], 'info.recordedAt'), '');
  assert.equal(value(lines[3], 'info.power'), '160000');
  assert.equal(value(lines[3], 'info.dyno.custom'), 'true');
  assert.equal(value(lines[4], 'info.power'), '');
  assert.equal(value(lines[5], 'info.power'), '200000');
  assert.equal(value(lines[5], 'info.mass'), '1200');
  assert.equal(value(lines[6], 'info.power'), '');
});
