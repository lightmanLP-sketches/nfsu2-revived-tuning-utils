// Delta times by the game's own word: a lap the game calls unclean is listed but never a
// best or a target, a race quit before the finish does not count its lap, the game's
// standing or rolling start is used, and its route key keeps two layouts named alike apart.
// Same synthetic circle track as delta-targets.test.ts.
// @ts-nocheck
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { installDelta } from '@nfsu2/delta/DeltaRuntime';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { extensionHostBackend } from '@nfsu2/common/storage/host/extension';
import { SETTINGS_KEYS } from '@nfsu2/common/storage/keys';

const R = 100;
let activeDelta: any = null;
const tick = async () => {
  if (activeDelta?.whenIdle) await activeDelta.whenIdle();
  await settingsStorage.settled();
  await new Promise((r) => setTimeout(r, 0));
};
afterEach(async () => { await tick(); activeDelta = null; });

function world(firstCar: any = 'miata') {
  const store = {};
  const ls = {};
  let T = 0, ang = 0, lap = 1, car = firstCar;
  async function boot() {
    const listeners = [];
    globalThis.localStorage = { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } };
    globalThis.chrome = { storage: { local: {
      get: (k, cb) => setTimeout(() => cb(JSON.parse(JSON.stringify(store))), 0),
      set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); if (cb) cb(); },
      remove: (ks, cb) => { (Array.isArray(ks) ? ks : [ks]).forEach((k) => delete store[k]); if (cb) cb(); },
      getBytesInUse: (ks, cb) => cb(0),
    } } };
    globalThis.document = { documentElement: { setAttribute() {} } };
    globalThis.window = { addEventListener: (n, f) => listeners.push(f), SLPTuningUtils_NFSU2Feed: null };
    await settingsStorage.open([...SETTINGS_KEYS], extensionHostBackend());
    installDelta();
    const D = window.SLPTuningUtils_NFSU2Delta;
    activeDelta = D;
    return { D, send: (m) => listeners.forEach((f) => f({ detail: m })) };
  }
  // Laps at the given speeds (m/s); `seen` gets what the delta says half way round.
  function drive(send, D, speeds, seen?, swapTo?, race?) {
    const msg = (v) => ({ nfsu2: 'car', carKey: car, time: T, speed: v, brake: 0, pos: [R * Math.cos(ang), R * Math.sin(ang), 0], race: Object.assign({ kind: 'circuit', name: 'Test Track', laps: 99, lap }, race ? race(lap, ang) : {}), state: {} });
    for (let i = 0; i < 30; i++) { T += 1 / 60; send(msg(0)); }
    // a speed per lap, or [first half, second half] of the lap
    for (const sv of speeds) {
      let done = false, noted = false;
      while (!done) {
        const v = Array.isArray(sv) ? (ang < Math.PI ? sv[0] : sv[1]) : sv;
        T += 1 / 60; ang += v / 60 / R;
        if (ang >= 2 * Math.PI) { ang -= 2 * Math.PI; lap++; done = true; }
        send(msg(v));
        if (seen && !noted && ang > Math.PI) { noted = true; seen.push(D.read()); }
        if (swapTo && ang > Math.PI) { car = swapTo; swapTo = undefined; }
      }
    }
    for (let i = 0; i < 30; i++) { T += 1 / 60; send(msg(0)); }
  }
  return { store, boot, drive };
}

test('a lap the game calls not clean is listed, marked, and never a best or a target', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  // lap 1 standing, lap 2 flying at 30, lap 3 much faster but with a reset on the way
  w.drive(send, D, [30, 30, 40], undefined, undefined, (lap, ang) => (lap === 3 && ang > 1 && ang < 2 ? { lapValid: false } : { lapValid: true }));
  const laps = D.list().filter((r) => r.lap);
  const bad = laps.filter((r) => r.inv);
  assert.equal(bad.length, 1, 'the unclean lap is kept and marked');
  const best = D.list().find((r) => !r.lap && !r.ss);
  assert.ok(best.time > bad[0].time + 1, 'the faster unclean lap is not the best');
  D.setTarget('newest');
  const seen = [];
  w.drive(send, D, [31], seen, undefined, () => ({ lapValid: true }));
  const mid = seen.find((r) => r.status === 'ok');
  assert.equal(mid.tag, 'newest');
  assert.ok(Math.abs(mid.best - bad[0].time) > 1, 'newest skips the unclean lap');
  D.setTarget('pick', bad[0].id);
  const seen2 = [];
  w.drive(send, D, [31], seen2, undefined, () => ({ lapValid: true }));
  assert.ok(seen2.every((r) => r.tag !== 'picked'), 'an unclean lap cannot be raced against');
});

test('a race quit before the finish: the lap under way is not counted', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30, 30, 30], undefined, undefined, (lap, ang) => (lap === 3 && ang > 3 ? { aborted: true } : {}));
  const laps = D.list().filter((r) => r.lap);
  assert.equal(laps.length, 2, 'the two laps before are kept, the quit one is not: ' + laps.length);
});

test("the game's own start: a rolling first lap is no standing start, a standing grid is", async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30], undefined, undefined, () => ({ standingStart: false }));
  assert.equal(D.list().filter((r) => r.lap && r.ss).length, 0, 'set off from rest, but the game says rolling');
  const w2 = world();
  const b = await w2.boot();
  await tick();
  w2.drive(b.send, b.D, [30, 30], undefined, undefined, () => ({ standingStart: true }));
  const laps = b.D.list().filter((r) => r.lap);
  assert.equal(laps.filter((r) => r.ss).length, 1, 'only the first lap of a standing-grid race is a standing start');
});

test("the game's route key: two layouts with one name are kept apart, older laps still match", async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30, 30], undefined, undefined, () => ({ routeKey: 'm1:4062:f' }));
  const seen = [];
  w.drive(send, D, [30], seen, undefined, () => ({ routeKey: 'm1:4099:f' }));
  assert.ok(seen.every((r) => r.status !== 'ok'), 'nothing to race on the other layout');
  const seen2 = [];
  w.drive(send, D, [30], seen2, undefined, () => ({ routeKey: 'm1:4062:f' }));
  assert.ok(seen2.some((r) => r.status === 'ok'), 'raced against its own layout');
  // a lap saved before route keys existed matches any layout of that name
  const w3 = world();
  const c = await w3.boot();
  await tick();
  w3.drive(c.send, c.D, [30, 30]);
  const seen3 = [];
  w3.drive(c.send, c.D, [30], seen3, undefined, () => ({ routeKey: 'm1:4062:f' }));
  assert.ok(seen3.some((r) => r.status === 'ok'), 'an older lap without a key still counts');
});
