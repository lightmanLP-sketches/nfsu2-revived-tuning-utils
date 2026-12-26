// 4.2 analyzer core: extra feed columns, full-row CSV (no compression), car facts,
// events Bump/Impact, balance, best possible, tunes, performance tests, gears,
// theme files and settings defaults.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRun } from '@nfsu2/analyzer/parse';
import { events, isHard, corners, allCorners, cornerName, detail, segment } from '@nfsu2/analyzer/stats';
import { gameName } from '@nfsu2/analyzer/routes';
import { balanceOf } from '@nfsu2/analyzer/analysis/balance';
import { createBestPossible } from '@nfsu2/analyzer/analysis/best-possible';
import { activeInfo, carFacts, evidence, labelChanges, labelsOf, tuneChanges, tuneKey, tuneName } from '@nfsu2/analyzer/analysis/tuning';
import { perfRun, perfSpecs } from '@nfsu2/analyzer/features/performance';
import { gearData, bestShift, interp } from '@nfsu2/analyzer/features/gears';
import { cleanTheme, themeTemplate, themeList, hex6 } from '@nfsu2/analyzer/theme/themes';
import { accentFor, paletteFor } from '@nfsu2/analyzer/theme/apply';
import { DEF, PAL, SETUP } from '@nfsu2/analyzer/settings/defaults';
import { applyCalibration, blankNumericToNull, inputKind } from '@nfsu2/analyzer/feed-columns';
import { at } from '@nfsu2/analyzer/routes';
import { matrixDataOf, matrixTableOf } from '@nfsu2/analyzer/tables/data';
import { createCharts } from '@nfsu2/analyzer/screens/charts';

function csv(head: string[], rows: string[][]): string {
  return [head.join(','), ...rows.map((r) => r.join(','))].join('\r\n') + '\r\n';
}

test('4.2 recorder columns: extras, full rows and optional car facts', () => {
  const head = [
    'time', 'speed', 'pos.0', 'pos.1',
    'race.name', 'race.reverse', 'track', 'map', 'district',
    'info_name', 'info_power', 'info_gear_ratios_0', 'info_gear_ratios_1', 'info_reverse_ratio', 'info_dyno_setup', 'info_dyno_custom', 'recorded_at',
  ];
  const rows = [
    ['0', '2', '0', '0', 'Test Race', 'true', '4014', 'bayview', 'City Core', '240SX', '150000', '3.2', '1.9', '3.2', 'circuit', 'true', '2026-12-14T23:30:05Z'],
    ['0.1', '4', '1', '0', 'Test Race', 'true', '4014', 'bayview', 'City Core', ...Array(8).fill('')],
    ['0.2', '6', '2', '0', 'Test Race', 'true', '4014', 'bayview', 'City Core', ...Array(8).fill('')],
  ];
  const r = makeRun({ id: 'r1', name: 'take.csv', text: csv(head, rows) });
  assert.equal(r.c.race_name[0], 'Test Race');
  assert.equal(r.c.race_name[1], 'Test Race', 'every row carries the race name');
  assert.equal(r.c.race_name[2], 'Test Race');
  assert.equal(r.c.race_reverse[0], 1);
  assert.equal(r.c.units, undefined, 'units is not a feed column');
  assert.equal(r.c.input_device, undefined, 'input.* is not a feed column');
  // optional car facts are lifted out of c; recordedAt is separate take metadata
  assert.ok(r.info, 'optional car info block present');
  assert.equal(r.info.power, 150000);
  assert.deepEqual(r.info.gear_ratios, [3.2, 1.9]);
  assert.equal(r.info.reverse_ratio, 3.2);
  assert.equal(r.info.name, undefined, 'info_name is not part of car info');
  assert.equal(r.info.dyno_setup, 'circuit');
  assert.equal(r.info.dyno_custom, true);
  assert.deepEqual(labelsOf(r), [['Dyno slot', 'circuit, custom']]);
  assert.equal(evidence(r).some(([k]) => k === 'Dyno slot'), false, 'Dyno slot is a label, not tune evidence');
  assert.equal(r.recorded_at, '2026-12-14T23:30:05Z');
  assert.equal(r.best_lap, null);
  assert.equal(Object.keys(r.c).some((k) => k.startsWith('info_')), false);
  assert.equal(r.when, Date.parse('2026-12-14T23:30:05Z'));
  assert.equal(typeof r.input.pedals, 'boolean');
  assert.ok(r.seen);
  // a take without car facts still has metadata, but info is null
  const bare = makeRun({
    id: 'bare', name: 'bare.csv',
    text: csv(['time', 'speed', 'pos.0', 'pos.1', 'recorded_at', 'info_name', 'info_stance_on'], [
      ['0', '2', '0', '0', '2026-12-14T23:30:05Z', '240SX', 'true'],
      ['0.1', '4', '1', '0', '', '', ''],
    ]),
  });
  assert.equal(bare.info, null);
  assert.equal(bare.recorded_at, '2026-12-14T23:30:05Z');
  assert.equal(bare.when, Date.parse('2026-12-14T23:30:05Z'));
  // game naming: race name and reverse, then free roam and district
  assert.equal(gameName(r), 'Test Race (reverse)');
  // localised reverse names from game tables already say reverse; no English suffix
  const localized = makeRun({
    id: 'r1b', name: 'localized.csv',
    text: csv(['time', 'speed', 'pos.0', 'pos.1', 'race.name', 'race.reverse', 'track'], [
      ['0', '2', '0', '0', 'Âíåøíåå êîëüöî (ðàçâîðîò)', 'true', '4001'],
      ['0.1', '4', '1', '0', 'Âíåøíåå êîëüöî (ðàçâîðîò)', 'true', '4001'],
    ]),
  });
  assert.equal(gameName(localized), 'Âíåøíåå êîëüöî (ðàçâîðîò)');
  const roam = makeRun({
    id: 'r2', name: 'roam.csv',
    text: csv(['time', 'speed', 'pos.0', 'pos.1', 'map', 'district'], [
      ['0', '2', '0', '0', 'bayview', 'City Core'],
      ['0.1', '4', '1', '0', '', ''],
    ]),
  });
  assert.equal(gameName(roam), 'Bayview free roam Â· City Core');
  const olympic = makeRun({
    id: 'r3', name: 'olympic.csv',
    text: csv(['time', 'speed', 'pos.0', 'pos.1', 'map', 'district'], [
      ['0', '2', '0', '0', 'ug1', ''],
      ['0.1', '4', '1', '0', '', ''],
    ]),
  });
  assert.equal(gameName(olympic), 'Olympic City free roam');
});

test('multiple car-info snapshots: row-scoped active tune in one take', () => {
  const head = ['time', 'speed', 'pos.0', 'pos.1', 'recorded_at', 'info_power', 'info_reverse_ratio', 'info_gear_ratios_0'];
  const text = csv(head, [
    ['0', '2', '0', '0', '2026-12-14T23:30:05Z', '150000', '3.2', '2.4'],
    ['0.1', '4', '1', '0', '', '', '', ''],
    ['0.2', '6', '2', '0', '', '250000', '3.2', '3.1'],
    ['0.3', '8', '3', '0', '', '', '', ''],
  ]);
  const r = makeRun({ id: 'multi', name: 'multi.csv', text });
  assert.equal(r.info_snapshots.length, 2);
  assert.equal(r.info_snapshots[0].at, 0);
  assert.equal(r.info_snapshots[1].at, 2);
  assert.equal(r.info.power, 150000);
  assert.equal(r.info_snapshots[1].info.power, 250000);
  assert.equal(r.info_snapshots[1].info.reverse_ratio, 3.2);
  const a: any = { run: r, i0: 0 };
  const b: any = { run: r, i0: 2 };
  assert.equal(activeInfo(a).power, 150000);
  assert.equal(activeInfo(b).power, 250000);
  assert.notEqual(tuneKey(a), tuneKey(b));
  assert.equal(tuneName(a, [r]), 'tune A');
  assert.equal(tuneName(b, [r]), 'tune B');
  assert.deepEqual(tuneChanges(a, b), ['Power 201 hp â†’ 335 hp', 'Gear ratios 2.40 â†’ 3.10']);
  assert.equal(carFacts(b).some(([k]) => k === 'Power'), true);
});

test('unused feed columns are dropped; only future finish state stays', () => {
  const head = ['time', 'speed', 'pos.0', 'pos.1', 'race.reverse', 'race.length', 'race.position',
    'state.race', 'state.finished', 'state.countdown', 'state.paused', 'state.driving'];
  const rows = [
    ['0', '2', '0', '0', 'true', '3000', '2', '1', '1', '0', '0', '0'],
    ['0.1', '4', '1', '0', '', '', '', '', '', '', '', ''],
  ];
  const r = makeRun({ id: 'drop', name: 'drop.csv', text: csv(head, rows) });
  assert.equal(r.c.race_reverse[0], 1);
  assert.equal(r.c.state_finished[0], 1, 'state.finished is kept for the future recorder merge');
  assert.equal(r.c.race_position[0], 2, 'race.position is read by the race story');
  for (const k of ['race_length', 'state_race', 'state_countdown', 'state_paused', 'state_driving'])
    assert.equal(r.c[k], undefined, k + ' is not kept by the analyzer');
  assert.equal(r.green, undefined);
});

test('calibration dead zones and top points clamp the controls', () => {
  const c: any = {
    throttle: [0, 0.01, 0.5, 0.998, 1],
    brake: [0, 0.01, 0.5, 1],
    steer: [0, 0.001, 0.5, 1, -1],
  };
  applyCalibration(c, { thrDead: 1.5, thrMax: 99.5, brkDead: 1.5, brkMax: 99.5, strDead: 0.4, strMax: 100 });
  assert.deepEqual(c.throttle, [0, 0, 0.5, 1, 1]);
  assert.deepEqual(c.brake, [0, 0, 0.5, 1]);
  assert.deepEqual(c.steer, [0, 0, 0.5, 1, -1]);
  assert.equal(inputKind({ throttle: [0.5, 0.5], brake: [0.5, 0.5], steer: [0.5, 0.5] }).pedals, true);
});

test('impact on the ground is a Bump; a wall hit is a hard Impact', () => {
  const c: any = {
    events_impacts: [0, 1, 2, 2],
    events_impact_dv: [0, 12, 8, 8],
    events_impact_with: ['', 'wall', '', ''],
    events_impact_dir_z: [0, 0, 0.8, 0.8],
    events_resets: [0, 0, 0, 0],
  };
  const s: any = { n: 4, t: [0, 1, 2, 3], x: [0, 10, 20, 30], c };
  const list = events(s);
  assert.equal(list.length, 2);
  assert.equal(list[0].label, 'Impact');
  assert.equal(list[0].info.includes('wall'), true);
  assert.equal(isHard(s, list[0], 5), true);
  assert.equal(list[1].label, 'Bump');
  assert.equal(isHard(s, list[1], 5), false);
});

test('event text follows units, including landing speed', () => {
  const s: any = {
    n: 2, t: [0, 1],
    c: {
      events_landings: [0, 1],
      events_landing_air: [0, 1],
      events_landing_speed: [0, 10],
    },
  };
  assert.match(events(s, 'kmh')[0].info, /36\.0 km\/h down/);
  assert.match(events(s, 'mph')[0].info, /22\.4 mph down/);
});

test('corners get a descriptive turn name and hand-picked corners stay after them', () => {
  const n = 200,
    d = Array.from({ length: n }, (_, i) => i * 2),
    t = Array.from({ length: n }, (_, i) => i / 30);
  const A: any = {
    n, t, d, kmh: new Array(n).fill(80),
    x: d,
    c: { ang_vel_z: new Array(n).fill(0.6) },
  };
  const list = corners(A, 400);
  assert.equal(list.length >= 1, true);
  assert.match(list[0].dir, /left/i);
  const all = allCorners(list, [{ a: 10, b: 60, name: 'My stretch', id: 'm1' }], 400);
  assert.equal(all.length, list.length + 1);
  const manual = all[all.length - 1];
  assert.equal(manual.manual, true);
  assert.equal(cornerName(manual), 'M1 My stretch Â· 0.01 km');
});

test('an S-bend with a straight piece between its halves stays a corner (REG-90002)', () => {
  // 60 m left, 60 m straight, 60 m right, off the throttle all along: one S-bend
  const n = 200,
    d = Array.from({ length: n }, (_, i) => i * 2),
    t = Array.from({ length: n }, (_, i) => i / 12);
  const turning = (at: number): number => (at >= 100 && at < 160 ? 0.9 : at >= 220 && at < 280 ? -0.9 : 0);
  const lap: any = {
    n, t, d, x: d, kmh: new Array(n).fill(80),
    c: { ang_vel_z: d.map(turning), throttle: new Array(n).fill(0) },
  };
  const found = corners(lap, 400);
  assert.equal(found.length, 1);
  assert.match(found[0].dir ?? '', /^S-bend L-R|^Chicane L-R/);
});

test('balance reports understeer when the front slips more than the rear', () => {
  const n = 150,
    dt = 1 / 60;
  const c: any = {
    ang_vel_z: new Array(n).fill(0.5),
    slip_deg: new Array(n).fill(0),
    steer: new Array(n).fill(-0.5),
    speed_mps: new Array(n).fill(20),
    throttle: new Array(n).fill(0),
    brake: new Array(n).fill(0),
    handbrake: new Array(n).fill(0),
    airborne: new Array(n).fill(0),
  };
  const s: any = {
    n, t: Array.from({ length: n }, (_, i) => i * dt),
    kmh: new Array(n).fill(72), x: Array.from({ length: n }, (_, i) => i),
    slipF: new Array(n).fill(2.5), slipR: new Array(n).fill(0.5),
    c,
  };
  const b = balanceOf(s, { overAngle: 6, underDeg: 4 });
  assert.ok(b);
  assert.ok(b!.q < 0, 'front slipping more should be understeer');
  assert.equal(b!.word, 'Understeer');
});

test('best possible needs two different laps and stitches faster pieces', () => {
  const mk = (id: string, t1: number[], time: number) => ({
    key: id, time, complete: true, avg: false, excluded: false, car: 'X',
    run: { id }, lap: 1, n: 3, x: [0, 50, 100], d: [0, 50, 100],
    t: [0, t1[0], t1[1]], kmh: [100, 100, 100],
    c: { pos_x: [0, 50, 100], pos_y: [0, 0, 0], events_resets: undefined },
    win: { a: 0, b: 100 },
  });
  const A = mk('a', [4, 10], 10);
  const B = mk('b', [5, 9], 9);
  const bp = createBestPossible({
    ref: () => A, len: () => 100, at, segment, corners: () => [], section: () => 50,
  });
  assert.equal(bp.theoretical([A], 'sections', false), null, 'one lap cannot make a best possible');
  assert.equal(bp.theoretical([A, A], 'sections', false), null, 'the same lap twice is not two laps');
  const line = bp.bestLine([A, B], 'sections', false);
  assert.ok(line);
  assert.equal(line!.time, 8, 'takes A first half (4) + B second half (4)');
  assert.equal(bp.theoretical([A, B], 'sections', false), 8, 'same DP result for summary theoretical');
});

test('tunes are told apart by optional car facts and typed setup', () => {
  const info = { drivetrain: 'RWD', power: 200000, mass: 1200, gear_ratios: [], final_drive: [], curve_rpm: [], curve_torque: [] };
  const base: any = { id: 'r1', car: '240SX', setup: {}, when: 1, info };
  const other: any = { ...base, id: 'r2', when: 2, info: { ...base.info, power: 250000 } };
  const bare: any = { ...base, id: 'r3', when: 3, info: null };
  assert.ok(carFacts(base).some(([k]) => k === 'Power'));
  assert.deepEqual(carFacts(bare), []);
  assert.notEqual(tuneKey(base), tuneKey(other));
  assert.equal(tuneName(base, [base, other]), 'tune A');
  assert.equal(tuneName(other, [base, other]), 'tune B');
  assert.equal(tuneName(bare, [base, bare]), 'tune unknown');
  assert.deepEqual(tuneChanges(base, other), ['Power 268 hp â†’ 335 hp']);
  assert.equal(evidence(base).some(([k]) => k === 'Dyno slot'), false);
  const labeled: any = { ...base, id: 'r4', when: 4, info: { ...base.info, dyno_setup: 'circuit', dyno_custom: true } };
  assert.deepEqual(labelsOf(labeled), [['Dyno slot', 'circuit, custom']]);
  assert.equal(carFacts(labeled).some(([k]) => k === 'Dyno slot'), true);
  assert.equal(evidence(labeled).some(([k]) => k === 'Dyno slot'), false);
  assert.equal(tuneKey(labeled), tuneKey(base), 'Dyno slot does not split a tune');
  assert.deepEqual(labelChanges(base, labeled), [], 'only compare labels when both recordings carry them');
  const relabeled: any = { ...labeled, id: 'r5', info: { ...labeled.info, dyno_setup: 'drag', dyno_custom: false } };
  assert.deepEqual(labelChanges(labeled, relabeled), ['Dyno slot circuit, custom â†’ drag']);
  assert.equal(tuneKey(relabeled), tuneKey(base), 'Dyno slot change is not a tune change');
});

test('performance tests find a 0â€“100 run and adapt names to units', () => {
  assert.equal(perfSpecs('kmh').from[0][0], '0â€“100');
  assert.equal(perfSpecs('mph').from[0][0], '0â€“60');
  const n = 80,
    dt = 0.05;
  const c: any = {
    time_s: Array.from({ length: n }, (_, i) => i * dt),
    speed_mps: Array.from({ length: n }, (_, i) => i * 0.6),
    brake: new Array(n).fill(0),
    handbrake: new Array(n).fill(0),
    nitrous_on: new Array(n).fill(0),
    throttle: new Array(n).fill(1),
    pos_z: new Array(n).fill(0),
  };
  const r: any = { id: 'p1', n, c, car: 'X', info: {} };
  const settings: any = { units: 'kmh', pedalOn: 5, brkDead: 1.5, thrDead: 1.5, perfNos: false, perfFlat: false };
  const runs = perfRun(r, settings);
  const run = runs.find((x) => x.name === '0â€“100');
  assert.ok(run, 'expected a 0â€“100 run');
  assert.ok(run!.t > 0);
});

test('performance tests respect an episode sample range', () => {
  const n = 160,
    dt = 0.05;
  const speed = Array.from({ length: n }, (_, i) => (i < 80 ? 0 : (i - 80) * 0.7));
  const c: any = {
    time_s: Array.from({ length: n }, (_, i) => i * dt),
    speed_mps: speed,
    brake: new Array(n).fill(0),
    handbrake: new Array(n).fill(0),
    nitrous_on: new Array(n).fill(0),
    throttle: new Array(n).fill(1),
    pos_z: new Array(n).fill(0),
  };
  const settings: any = { units: 'kmh', pedalOn: 5, brkDead: 1.5, thrDead: 1.5, perfNos: false, perfFlat: false };
  const r: any = { id: 'range', n, c, car: 'X', info: {} };
  assert.ok(perfRun(r, settings).some((x) => x.name === '0â€“100'));
  assert.equal(perfRun({ ...r, perfTo: 80 }, settings).some((x) => x.name === '0â€“100'), false);
  assert.ok(perfRun({ ...r, perfFrom: 80 }, settings).some((x) => x.name === '0â€“100'));
});

test('gears: interpolation and an engine-curve shift point', () => {
  assert.equal(interp([0, 10], [0, 100], 5), 50);
  const d: any = {
    info: { gear_ratios: [0, 3, 2], curve_rpm: [1000, 5000, 8000], curve_torque: [100, 200, 160], final_drive: [] },
    red: 8000, k: {}, curve: {},
  };
  const shift = bestShift(d, 1);
  assert.ok(shift);
  assert.equal(shift!.how, 'engine curve');
});

test('4.2.1: revs use the limiter (rpm_max), not the game red line', () => {
  const n = 30,
    c: any = {
      gear: new Array(n).fill(0),
      rpm: new Array(n).fill(5000),
      rpm_redline: [7000, ...new Array(n - 1).fill(7000)],
      rpm_max: [7500, ...new Array(n - 1).fill(7500)],
      speed_mps: new Array(n).fill(30),
    };
  const info = { gear_ratios: [3.2, 2.1, 1.5, 1.15], curve_rpm: [1000, 4000, 6000, 8000, 9000], curve_torque: [150, 300, 420, 260, 120], final_drive: [] };
  const d = gearData([{ n, c, info }] as any);
  assert.equal(d.red, 7000);
  assert.equal(d.max, 7500);
  assert.equal(d.info, info);
  const shift = bestShift({ info, red: 7000, max: 9000, k: {}, curve: {} }, 1);
  assert.ok(shift && shift.rpm > 6000 && shift.rpm < 9000, 'shift at ' + shift?.rpm);
  // without rpm_max the red line is still the fallback limit
  const old = bestShift({ info, red: 7000, max: 0, k: {}, curve: {} }, 1);
  assert.ok(old && old.rpm <= 7000, 'fallback shift at ' + old?.rpm);
});

test('theme files validate and the template carries the six examples', () => {
  const t = themeTemplate();
  assert.equal(t.kind, 'nfsu2-blackbox-theme');
  assert.deepEqual(Object.keys(t._examples), ['XYX', 'UG2', 'MINIMAL', 'RETRO', 'DIGITAL', 'CLAUDE']);
  const clean = cleanTheme(t);
  assert.equal(clean.name, 'My theme');
  assert.equal(clean.colors.accent, '#b6f12a');
  assert.throws(() => cleanTheme({ kind: 'nfsu2-blackbox-theme', colors: {} }), /colour "background"/);
  assert.equal(hex6('#f81'), '#ff8811');
  assert.equal(themeList().some(([id]) => id === 'claude'), true);
  assert.equal(themeList(clean).some(([id]) => id === 'custom'), true);
  // A theme's own accent applies while the user still has the default accent,
  // both to the CSS variable and to the canvas palette.
  const S = { accent: DEF.accent, theme: 'menu' };
  assert.equal(accentFor('menu', S), '#a6e322');
  assert.equal(paletteFor('menu', S).accent, '#a6e322');
  assert.equal(accentFor('menu', { ...S, accent: '#ff0000' }), '#ff0000');
});

test('settings defaults keep old keys and add the 4.2 ones', () => {
  assert.deepEqual(Object.keys(PAL).length, 12);
  assert.equal(SETUP.length, 14);
  assert.equal(DEF.units, 'kmh');
  assert.equal(DEF.overAngle, 6);
  assert.equal(DEF.underDeg, 4);
  assert.equal(DEF.pedalOn, 5);
  assert.equal(DEF.thrDead, 1.5);
});

test('a tight left-right-left sequence reads as Esses, not separate corners', () => {
  const n = 520,
    step = 2;
  const d = Array.from({ length: n }, (_, i) => i * step),
    t = Array.from({ length: n }, (_, i) => i / 60);
  // three yaw pieces, 120 m each, the driver off the throttle through all of them
  const w = Array.from({ length: n }, (_, i) => (i < 60 ? 0 : i < 120 ? 0.8 : i < 180 ? -0.8 : i < 240 ? 0.8 : 0));
  const A: any = {
    n,
    t,
    d,
    kmh: new Array(n).fill(80),
    x: d,
    c: { ang_vel_z: w, throttle: new Array(n).fill(0.2) },
  };
  const list = corners(A, 1040);
  assert.ok(list.length >= 1, 'no corner found');
  const named = list.find((c: any) => /Esses/.test(c.dir));
  assert.ok(named, 'expected an Esses corner, got: ' + list.map((c: any) => c.dir).join(' | '));
  assert.equal(named.dir, 'Esses (L-R-L)');
});


test('numeric columns that start part way through a take are null, not empty text', () => {
  const r = makeRun({
    id: 'late', name: 'late.csv',
    text: csv(['time', 'speed', 'pos.0', 'pos.1', 'rpm', 'race.name'], [
      ['0', '2', '0', '0', '', 'Late Race'],
      ['0.1', '4', '1', '0', '5000', ''],
      ['0.2', '6', '2', '0', '5500', ''],
    ]),
  });
  assert.equal(r.c.rpm[0], null);
  assert.equal(r.c.rpm[1], 5000);
  const c: any = { rpm: ['', 5000, 5500], name: ['', 'x', 'y'] };
  blankNumericToNull(c);
  assert.deepEqual(c.rpm, [null, 5000, 5500]);
  assert.deepEqual(c.name, ['', 'x', 'y']);
});


test('CSV rows are not compressed: blanks and ~ are not carried forward', () => {
  const r = makeRun({
    id: 'plain', name: 'plain.csv',
    text: csv(['time', 'speed', 'pos.0', 'pos.1', 'race.name', 'track'], [
      ['0', '2', '0', '0', 'Test Race', '4001'],
      ['0.1', '4', '1', '0', '', ''],
      ['0.2', '6', '2', '0', '~', '4001'],
    ]),
  });
  assert.deepEqual(r.c.race_name, ['Test Race', '', '~']);
  assert.deepEqual(r.c.track, [4001, null, 4001]);
});


test('calibration from settings reaches makeRun and changes parsed inputs', () => {
  const text = csv(['time', 'speed', 'pos.0', 'pos.1', 'throttle', 'brake', 'steer'], [
    ['0', '2', '0', '0', '0.05', '0.02', '0.03'],
    ['0.1', '4', '1', '0', '0.5', '0.5', '1'],
  ]);
  const plain = makeRun({ id: 'p', name: 'p.csv', text });
  assert.equal(plain.c.throttle[0], 0.05);
  const cal = { ...DEF, thrDead: 10, thrMax: 100, brkDead: 5, brkMax: 100, strDead: 5, strMax: 100 };
  const tuned = makeRun({ id: 't', name: 't.csv', text }, cal);
  assert.equal(tuned.c.throttle[0], 0);
  assert.equal(tuned.c.brake[0], 0);
  assert.equal(tuned.c.steer[0], 0);
  assert.equal(tuned.c.throttle[1], 0.5);
  assert.equal(tuned.c.steer[1], 1);
});

test('section matrix table honours matrix rows and corner start protection', () => {
  const s = (id, car, time, cells, extra = {}) => ({
    run: { id }, car, time, complete: true, excluded: false,
    cells, ...extra,
  });
  const segs = [
    s('r1', 'A', 10, { '0:100': 2, '100:200': 3 }),
    s('r2', 'A', 11, { '0:100': 4, '100:200': 5 }),
    s('r3', 'B', 12, { '0:100': 6, '100:200': 7 }),
  ];
  const d: any = {
    S: { matrixCols: 'sections', matrixRows: 'all' },
    VALID: segs,
    sections: () => [[0, 100], [100, 200]],
    gameTime: () => null,
    allCorners: () => [],
    cornerName: () => 'Corner',
    segment: (q, a, b) => (q.cells[a + ':' + b] != null ? { time: q.cells[a + ':' + b] } : null),
    startAffected: () => false,
    fastest: (rows) => rows.reduce((a, b) => (a.time <= b.time ? a : b)),
    tuneKey: (q) => q.car,
    km: (v) => v / 1000,
    label: (q) => q.run.id + '/L1',
  };
  const m = matrixDataOf(d);
  assert.deepEqual(m.vals, [[2, 3], [4, 5], [6, 7]]);
  assert.equal(m.fast.run.id, 'r1');
  d.S.matrixRows = 'car';
  assert.equal(matrixDataOf(d).rows.length, 2, 'one best row per car');
  d.S.matrixRows = 'all';
  d.S.matrixCols = 'corners';
  d.allCorners = () => [{ a: 0, b: 100, manual: false }];
  d.startAffected = (q) => q.run.id === 'r3';
  assert.equal(matrixDataOf(d).vals[2][0], null, 'standing-start corner is not compared');
  d.S.matrixCols = 'sections';
  d.S.matrixRows = 'all';
  const t = matrixTableOf(d);
  assert.equal(t.cols.length, 5);
  assert.equal(t.rows[0].cells[2], '10.000');
  assert.equal(t.rows[0].cells[3], '2.000');
});

test('lap-time bars follow lap order and view settings', () => {
  const laps = [
    { key: 'a', time: 52.54, color: 'L1', lap: 1, run: { id: 'r' }, d: [10, 100], n: 2 },
    { key: 'b', time: 50.21, color: 'L2', lap: 2, run: { id: 'r' }, d: [10, 100], n: 2 },
    { key: 'c', time: 49.5, color: 'L3', lap: 3, run: { id: 'r' }, d: [10, 100], n: 2 },
  ];
  const settings: any = { lapOrder: 'order', lapView: 'time', units: 'kmh' };
  const labels: string[] = [];
  const bars: { color: string; height: number }[] = [];
  const noop = () => {};
  const charts: any = createCharts({
    sel: { VALID: laps, S: settings },
    viewState: {},
    esc: String,
    fmtT: (v: number) => v.toFixed(2) + ' s',
    at: noop,
    label: String,
    card: noop,
    fit: noop,
    drawLines: noop,
    text: (_g: unknown, s: string) => labels.push(s),
    circuit: () => true,
    getTheme: () => ({ fg: '#fff', dim: '#aaa' }),
    onZoom: noop,
  } as any);
  const draw = () => {
    labels.length = 0;
    bars.length = 0;
    const ctx = {
      color: '',
      set fillStyle(v: string) { ctx.color = v; },
      fillRect(_x: number, _y: number, _w: number, h: number) { bars.push({ color: ctx.color, height: h }); },
    };
    charts.barsChart(ctx, 600, 210);
  };
  draw();
  assert.deepEqual(bars.map((b) => b.color), ['L1', 'L2', 'L3']);
  assert.deepEqual(labels.filter((s) => s.endsWith(' s')), ['52.54 s', '50.21 s', '49.50 s']);
  assert.ok(bars[2].height > bars[1].height && bars[1].height > bars[0].height);

  settings.lapOrder = 'time';
  draw();
  assert.deepEqual(bars.map((b) => b.color), ['L3', 'L2', 'L1']);
  assert.deepEqual(labels.filter((s) => s.endsWith(' s')), ['49.50 s', '50.21 s', '52.54 s']);

  settings.lapView = 'gap';
  draw();
  assert.deepEqual(labels.filter((s) => s.startsWith('+')), ['+0.00', '+0.71', '+3.04']);
  assert.ok(bars[2].height > bars[1].height && bars[1].height > bars[0].height);

  settings.lapView = 'avg';
  draw();
  assert.deepEqual(labels.filter((s) => /^\d/.test(s)), ['7.3', '7.2', '6.9']);
});
