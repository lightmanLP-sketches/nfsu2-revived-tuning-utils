// Delta times: what a race lap is compared with (best, newest, a picked lap), how
// many laps are kept, and saving that can be turned off for a session. Driven by a
// synthetic circle track, with the extension's storage faked in memory.
// @ts-nocheck
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { installDelta } from '@nfsu2/delta/DeltaRuntime';
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { extensionHostBackend } from '@nfsu2/common/storage/host/extension';
import { SETTINGS_KEYS } from '@nfsu2/common/storage/keys';

const R = 100;
const lapTime = (v) => (2 * Math.PI * R) / v;
let activeDelta: any = null;
const tick = async () => {
  if (activeDelta?.whenIdle) await activeDelta.whenIdle();
  await settingsStorage.settled();
  await new Promise((r) => setTimeout(r, 0));
};
afterEach(async () => { await tick(); activeDelta = null; });
const lapKeys = (store) => Object.keys(store).filter((key) => key.startsWith('kv:record:delta:lap:'));

function world(firstCar: any = 'miata', routeKey?: string) {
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
  function drive(send, D, speeds, seen?, swapTo?) {
    const msg = (v) => ({ nfsu2: 'car', carKey: car, time: T, speed: v, brake: 0, pos: [R * Math.cos(ang), R * Math.sin(ang), 0], race: { kind: 'circuit', name: 'Test Track', laps: 99, lap, routeKey }, state: {} });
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

test('best, newest and a picked lap as the target; every lap kept, Keep 10 fastest', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30, 32, 28, 31]);
  let list = D.list();
  assert.equal(list.filter((r) => r.lap).length, 4, 'every race lap is kept');
  assert.equal(list.filter((r) => !r.lap && !r.ss).length, 1, 'one best per route (flying)');
  assert.ok(list.filter((r) => !r.lap && r.ss).length <= 1, 'one best per route (standing)');

  D.setTarget('newest');
  const seen = [];
  w.drive(send, D, [29], seen);
  const mid = seen.find((r) => r.status === 'ok');
  assert.equal(mid.tag, 'newest');
  assert.ok(Math.abs(mid.best - lapTime(31)) < 0.3, 'newest is the lap just before');

  const slow = D.list().filter((r) => r.lap).sort((a, b) => b.time - a.time)[0];
  D.setTarget('pick', slow.id);
  await tick(); // (a lap kept in storage only is read back first)
  const seen2 = [];
  w.drive(send, D, [30], seen2);
  const m2 = seen2.find((r) => r.status === 'ok');
  assert.equal(m2.tag, 'picked');
  assert.ok(Math.abs(m2.best - slow.time) < 0.01);

  w.drive(send, D, Array(10).fill(30));
  list = D.list();
  // (a lap that set off from a standstill part-way round is too short to count)
  const kept = list.filter((r) => r.lap).length;
  assert.ok(kept >= 16, 'every full lap is kept: ' + kept);
  const gone = D.keepFastest(10, [slow.id]);
  list = D.list();
  assert.equal(gone, kept - 11, 'Keep 10 fastest deletes the rest');
  assert.equal(list.filter((r) => r.lap).length, 11, 'ten fastest, plus the picked one');
  assert.ok(list.some((r) => r.id === slow.id), 'the picked lap is never dropped');
  await tick(); // (laps are written once the page is idle)
  assert.equal(lapKeys(w.store).length, list.length, 'storage mirrors the list');
});

test('a car change on the move: that lap is dropped, the next lap line starts timing again', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30, 31]);
  // the car changes half way round, without stopping: no standstill to start from
  w.drive(send, D, [30, 32, 29], undefined, 'skyline');
  const laps = D.list().filter((r) => r.lap);
  assert.equal(laps.filter((r) => r.car === 'miata').length, 2, 'the first car keeps its two laps');
  assert.equal(laps.filter((r) => r.car === 'skyline').length, 2, 'the lap with the change is dropped; the next two are timed');
  // the first lap of each drive starts from a standstill; laps begun over the line are flying
  const miata = laps.filter((r) => r.car === 'miata');
  assert.equal(miata.filter((r) => r.ss).length, 1, 'the standing start is flagged, the flying lap is not');
  assert.ok(laps.filter((r) => r.car === 'skyline').every((r) => !r.ss), 'laps begun at the lap line after a change are flying');
});

test('separate bests: a standing-start lap and a flying lap are only compared with their own kind', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  const bests = () => D.list().filter((r) => !r.lap && !r.named);
  const flying = () => bests().find((r) => !r.ss);
  const standing = () => bests().find((r) => r.ss);
  // the first lap starts from a standstill (fast here); the second is flying but slower
  w.drive(send, D, [40, 30]);
  assert.equal(bests().length, 2, 'a standing best and a flying best');
  assert.ok(standing().time < flying().time, 'the slower flying lap did not replace the faster standing one: it is the flying best');
  const s0 = standing().time, f0 = flying().time;
  // a slower standing start and a faster flying lap
  w.drive(send, D, [30, 33]);
  assert.equal(standing().time, s0, 'a slower standing lap is no new standing best');
  assert.ok(flying().time < f0, 'a faster flying lap is the new flying best');
  // a faster standing start: a new standing best, the flying best untouched
  const f1 = flying().time;
  w.drive(send, D, [45]);
  assert.ok(standing().time < s0, 'a faster standing start is the new standing best');
  assert.equal(flying().time, f1);
});

for (const routeKey of [undefined, 'bayview:4001:f']) test(`ideal lap: the fastest half of each lap, stitched together (${routeKey ?? 'without a route key'})`, async () => {
  const w = world('miata', routeKey); // the game gives every race one (REG-90025)
  const { D, send } = await w.boot();
  await tick();
  // lap A fast in the first half, lap B fast in the second: neither alone is the ideal
  w.drive(send, D, [30, [36, 28], [28, 36]]);
  const laps = D.list().filter((r) => r.lap && !r.ss);
  const fastest = Math.min(...laps.map((r) => r.time));
  D.setTarget('ideal', '');
  const seen = [];
  w.drive(send, D, [30, 30], seen);   // the first lap here makes the ideal, the second races it
  await tick();
  w.drive(send, D, [30], seen);
  const ok = seen.filter((r) => r.status === 'ok');
  const last = ok[ok.length - 1];
  assert.equal(last.tag, 'ideal', 'raced against the ideal lap');
  assert.ok(last.best < fastest - 0.5, `the ideal (${last.best}) beats every single lap (${fastest})`);
  const both = 2 * Math.PI * R / 36; // both halves at 36 m/s
  assert.ok(Math.abs(last.best - both) < 1.2, `about two fast halves (${last.best} vs ${both.toFixed(2)})`);
});

test('a lap can be named and deleted; deleting the best lap makes the next fastest lap of its kind the best', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30, 28, 32]);
  let laps = D.list().filter((r) => r.lap).sort((a, b) => a.time - b.time);
  const best = () => D.list().find((r) => !r.lap && !r.ss);
  assert.ok(Math.abs(best().time - laps[0].time) < 0.01, 'the (flying) best is the fastest lap');
  assert.ok(D.rename(laps[1].id, 'soft rear'));
  assert.equal(D.list().find((r) => r.id === laps[1].id).title, 'soft rear');
  await tick();
  const namedRaw = w.store['kv:record:delta:lap:' + laps[1].id];
  assert.ok(namedRaw, 'the named lap is written');
  const namedStored = JSON.parse(namedRaw);
  assert.equal(namedStored.title, 'soft rear', 'the name is saved, also for a lap kept in storage only');
  assert.ok(Array.isArray(namedStored.pts) && namedStored.pts.length > 30, 'with its points');
  assert.ok(D.remove(laps[0].id));
  await tick(); // (the next fastest lap may be read back from storage first)
  laps = D.list().filter((r) => r.lap).sort((a, b) => a.time - b.time);
  assert.equal(laps.length, 2);
  const flying = laps.filter((r) => !r.ss);
  const flyingBest = () => D.list().find((r) => !r.lap && !r.ss);
  assert.ok(Math.abs(flyingBest().time - flying[0].time) < 0.01, 'the next fastest flying lap is the flying best now');
  assert.equal(D.list().filter((r) => !r.lap).length, 2, 'still a standing best and a flying best');
  // a named lap stays through Keep 10 fastest even when it is slow
  w.drive(send, D, Array(10).fill(27));
  const named = laps.find((r) => r.title === 'soft rear');
  D.keepFastest(10, []);
  assert.ok(D.list().some((r) => r.id === named.id), 'a named lap is kept');
});



test('master switch cuts delta timing and recording off until turned back on', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30]);
  await tick();
  const before = D.list().map((r) => r.id).sort();
  D.setEnabled(false);
  assert.equal(D.enabled(), false);
  assert.deepEqual(D.read(), { status: 'idle', disabled: true });
  w.drive(send, D, [20]);
  await tick();
  assert.deepEqual(D.list().map((r) => r.id).sort(), before, 'no laps or bests recorded while off');
  assert.deepEqual(D.read(), { status: 'idle', disabled: true });
  D.setEnabled(true);
  assert.equal(D.enabled(), true);
  w.drive(send, D, [28]);
  await tick();
  assert.ok(D.list().some((r) => r.lap && Math.abs(r.time - lapTime(28)) < 0.3), 'timing resumes after turning it back on');
});

test('with saving off nothing is written, and a session best merges back when it is on', async () => {
  const w = world();
  let { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [30, 31]);
  await tick(); // (laps are written once the page is idle)
  const saved = lapKeys(w.store).length;
  D.setSave(false);
  w.drive(send, D, [25, 40]);
  assert.equal(lapKeys(w.store).length, saved, 'nothing written while off');

  ({ D, send } = await w.boot());
  await tick();
  assert.equal(D.list().length, 0, 'session only: nothing is loaded after a restart');
  D.setSave(true);
  await tick();
  assert.equal(D.list().length, saved, 'what was saved before comes back');

  D.setSave(false);
  ({ D, send } = await w.boot());
  await tick();
  w.drive(send, D, [45]);
  D.setSave(true);
  await tick();
  // (the session lap started from a standstill: it meets the saved standing-start best)
  const bests = D.list().filter((r) => !r.lap && r.ss);
  assert.equal(bests.length, 1, 'one standing best per route after the merge');
  assert.ok(Math.abs(bests[0].time - lapTime(45)) < 0.2, 'the faster best is kept');
  assert.deepEqual(lapKeys(w.store).filter((k) => !D.list().some((r) => k === 'kv:record:delta:lap:' + r.id)), [], 'no stale entries');
  D.clear();
  await tick();
  assert.equal(lapKeys(w.store).length, 0, 'clearing wipes the storage');
});

test('back up and restore delta times: everything comes back, nothing twice, faster bests win', async () => {
  const w = world();
  const { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [36, 38, 37]);
  await tick();
  const before = D.list().map((r) => r.id).sort();
  const saved = await D.backup();
  assert.equal(saved.length, before.length, 'every best and lap is in the backup');
  assert.ok(saved.every((f) => Array.isArray(f.pts) && f.pts.length > 30), 'with their points, also laps kept in storage only');
  D.clear();
  await tick();
  // a slower session after the mistake
  w.drive(send, D, [30, 31]);
  await tick();
  const r = await D.restore(JSON.parse(JSON.stringify(saved)));
  assert.equal(r.added, saved.length, 'all restored');
  const flying = D.list().filter((x) => !x.lap && !x.ss);
  assert.equal(flying.length, 1, 'one flying best');
  assert.ok(Math.abs(flying[0].time - Math.min(...saved.filter((f) => f.kind !== 'lap' && !f.ss).map((f) => f.time))) < 0.01, 'the faster restored best wins');
  const again = await D.restore(JSON.parse(JSON.stringify(saved)));
  assert.equal(again.added, 0, 'restoring twice adds nothing');
  assert.equal((await D.restore([{ id: 'x', pts: 'no' }, null, 5])).added, 0, 'junk is left out');
  await tick();
  assert.deepEqual(lapKeys(w.store).filter((k) => !D.list().some((x) => k === 'kv:record:delta:lap:' + x.id)), [], 'storage mirrors the list');
});

test('the game sends car keys as numbers: those laps are kept after a restart, backed up and restored', async () => {
  const w = world(2446188176);
  let { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [36, 38]);
  await tick(); await tick();
  const n = D.list().length;
  assert.ok(n >= 3, 'laps and a best');
  ({ D } = await w.boot());   // the browser opened again
  await tick();
  assert.equal(D.list().length, n, 'every lap is there after a restart');
  const saved = await D.backup();
  assert.equal(saved.length, n);
  D.clear();
  await tick();
  assert.equal(D.list().length, 0);
  const r = await D.restore(JSON.parse(JSON.stringify(saved)));
  assert.equal(r.added, n, 'all restored after Clear all');
});


test('old extension b: records and old best array move into shared delta records', async () => {
  if (__TARGET__ !== 'extension') return;
  const w = world();
  let { D, send } = await w.boot();
  await tick();
  w.drive(send, D, [36]);
  await tick();
  const saved = await D.backup();
  const old = saved.find((r) => Array.isArray(r.pts) && r.pts.length > 30);
  assert.ok(old);
  w.drive(send, D, [30, 31]);
  const oldBestList = JSON.parse(JSON.stringify(saved));
  Object.keys(w.store).forEach((key) => delete w.store[key]);
  w.store['b:' + old.id] = JSON.parse(JSON.stringify(old));
  w.store['kv:nfsu2-blackbox-best'] = JSON.stringify(oldBestList);
  ({ D } = await w.boot());
  await tick(); await tick();
  assert.ok(D.list().some((r) => r.id === old.id), 'old extension record is read');
  assert.ok(D.list().length >= oldBestList.length, 'old best array is imported');
  assert.equal(w.store['b:' + old.id], undefined, 'old extension key is removed after migration');
  assert.equal(w.store['kv:nfsu2-blackbox-best'], undefined, 'old best array is cleared after migration');
  assert.ok(Object.values(w.store).some((value) => typeof value === 'string' && value.includes('"id":"' + old.id + '"')), 'old record is now a shared delta record');
});
