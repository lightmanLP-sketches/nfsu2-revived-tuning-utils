// Power on the road (ISSUE-0007): a drive made of known forces has to give them back, and what is no
// clean pull must not be counted.
import assert from 'node:assert/strict';
import test from 'node:test';
import { roadPower } from '@nfsu2/analyzer/analysis/road-power';
import type { Run } from '@nfsu2/analyzer/model';

const MASS = 1200;
const RPM_PER_MPS = 120;
const AIR = 0.6;
const CURVE = { rpm: [1000, 3000, 5000, 7000, 9000], torque: [300, 400, 450, 420, 350] };

interface Drive {
  climb?: number;
  extra?: (i: number) => Record<string, unknown>;
  id?: string;
  mass?: number;
}

/** Two pulls in one gear from 30 to 70 m/s with 60 samples a second; the road gets what the air leaves. */
function drive({ climb = 0, extra = () => ({}), id = 'a', mass = MASS }: Drive = {}): Run {
  const rows: Record<string, unknown>[] = [];
  let [time, height] = [0, 0];
  for (const pull of [0, 1]) {
    let speed = 30;
    while (speed < 70) {
      const rpm = speed * RPM_PER_MPS;
      const force = (torqueAt(rpm) * rpm * 2 * Math.PI) / 60 / speed - AIR * speed ** 2 - mass * 9.81 * climb;
      rows.push({ time_s: time, speed_mps: speed, rpm, gear: 3, throttle: 1, brake: 0, pos_z: height, ang_vel_z: 0, wheel_slip_long_0: 0, events_impacts: 0, ...extra(rows.length) });
      speed += (force / mass) / 60;
      height += speed * climb / 60;
      time += 1 / 60;
    }
    rows.push({ time_s: time, speed_mps: speed, rpm: 1000, gear: 3, throttle: 0, brake: 1, pos_z: height, ang_vel_z: 0, wheel_slip_long_0: 0, events_impacts: pull });
    time += 1;
  }
  const c = Object.fromEntries(Object.keys(rows[0]).map((name) => [name, rows.map((row) => row[name])]));
  return { id, n: rows.length, c, info: { mass, curve_rpm: CURVE.rpm, curve_torque: CURVE.torque } } as unknown as Run;
}

function torqueAt(rpm: number): number {
  const i = Math.min(CURVE.rpm.length - 1, CURVE.rpm.findIndex((each) => rpm <= each));
  if (i < 1) return CURVE.torque[0];
  return CURVE.torque[i - 1] + ((CURVE.torque[i] - CURVE.torque[i - 1]) * (rpm - CURVE.rpm[i - 1])) / (CURVE.rpm[i] - CURVE.rpm[i - 1]);
}

const pointsOf = (runs: Run[]) => roadPower(runs, 0.95)?.gears.flatMap(({ points }) => points) ?? [];

test('the road gets the engine less the air, on the flat and uphill', () => {
  for (const climb of [0, 0.05, -0.05]) {
    const points = pointsOf([drive({ climb })]);
    assert.ok(points.length >= 5, `${points.length} rpm ranges at a climb of ${climb}`);
    for (const { rpm, power, engine } of points) {
      const speed = rpm / RPM_PER_MPS;
      const expected = engine - AIR * speed ** 3;
      assert.ok(Math.abs(power - expected) < 0.02 * engine, `${Math.round(rpm)} rpm: ${Math.round(power)} W, not ${Math.round(expected)} W`);
    }
  }
});

test('a pull with nitrous, wheelspin, a bend, a lifted foot or dirt under a wheel is no measurement', () => {
  for (const spoiled of [{ nitrous_on: 1 }, { wheel_slip_long_0: 4 }, { ang_vel_z: 0.2 }, { throttle: 0.8 }, { wheel_surface_0: 'DIRT' }, { clutch: 0.5 }, { airborne: 1 }])
    assert.equal(roadPower([drive({ extra: () => spoiled })], 0.95), null, JSON.stringify(spoiled));
});

test('one pull is not enough, and pulls that do not agree are left out', () => {
  const once = drive();
  const half = Math.floor(once.n / 2);
  assert.equal(roadPower([{ ...once, n: half } as Run], 0.95), null);
  const shaky = drive({ extra: (i) => (i > half ? { speed_mps: 30 + ((i - half) / half) * 8 } : {}) });
  assert.ok(pointsOf([shaky]).length < pointsOf([once]).length);
});

test('only recordings with the weight and engine of the newest are put together', () => {
  const measured = roadPower([drive({ id: 'a', mass: 1300 }), drive({ id: 'b' })], 0.95);
  assert.deepEqual([measured?.used, measured?.of, measured?.mass], [1, 2, MASS]);
  assert.equal(roadPower([{ ...drive(), info: null } as unknown as Run], 0.95), null, 'no weight, nothing to show');
});
