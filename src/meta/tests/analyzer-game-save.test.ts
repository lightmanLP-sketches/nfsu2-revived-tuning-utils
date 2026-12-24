// Reading a game save and writing one tune into a copy of it. The save is made up here: checksums
// and fingerprints are worked out a second way, bit by bit, so that the test does not lean on the
// code it checks. The figures of the built car were read off the game's own code.
import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync, zipSync } from 'fflate';
import { GameSave, SaveError, TUNE_ORDER, byteOf, isSaveFile, nameHash } from '../../analyzer/save/game-save';
import { savedCarInfo, slidersOf, tuneOf } from '../../analyzer/features/saved-car';
import { SaveShelf } from '../../analyzer/features/save-shelf';
import { CarTuning, shownValue } from '../../analyzer/analysis/game-tuning';

const PROFILE = 'NFS Underground 2/SCAND/SCAND';
const GARAGE = 'NFS Underground 2/SCAND/GARAGE.DAT';
const EXTRA = 'NFS Underground 2/SCAND/MODPARTS.DAT';
const SLOT_2 = 36 + 22596 + 2034;
const TUNES = 0x35c;
const TUNE = 41;
const GARAGE_FINGERPRINT = 8;
const EXTRA_FINGERPRINT = 28;
/** a fully upgraded car but for one suspension part, as most tuned career cars are */
const PARTS = Array.from({ length: 68 }, (_, i) => i).filter((i) => ![8, 9, 12, 13, 26, 27, 29, 31, 32, 33, 34, 36, 40, 41, 53, 54, 56, 57, 59, 60, 62, 63, 65, 66, 46].includes(i));

function slowChecksum(bytes: Uint8Array): number {
  let rest = [0, 1, 2, 3].reduce((value, i) => value * 256 + (255 - bytes[i]), 0);
  for (let i = 4; i < bytes.length; i++) {
    let top = Math.floor(rest / 0x1000000);
    rest = (rest % 0x1000000) * 256 + bytes[i];
    let value = top * 0x1000000;
    for (let bit = 0; bit < 8; bit++) value = value >= 0x80000000 ? ((value - 0x80000000) * 2 ^ 0x04c11db7) >>> 0 : value * 2;
    top = value;
    rest = (rest ^ top) >>> 0;
  }
  return 0xffffffff - rest;
}
function slowFingerprint(bytes: Uint8Array): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash;
}
const view = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const carsOf = (profile: Uint8Array): bigint => slowFingerprint(profile.subarray(36, 36 + 39230));

function carRecord(size: number, model: string, tune: number[]): Uint8Array {
  const record = new Uint8Array(size);
  const words = view(record);
  words.setUint32(12, 1, true);
  words.setUint32(28, nameHash(model), true);
  [3, 2.98, 3, 3, 3, 2.5, 3, 3, 3, 3].forEach((level, i) => words.setFloat32(0x2c8 + 4 * i, level, true));
  [0, 3, 7].forEach((part) => words.setUint32(0x2f0 + 4 * part, 1, true));
  PARTS.forEach((part) => (record[0x318 + part] = 1));
  record.fill(100, TUNES, TUNES + 5 * TUNE);
  record.set(tune, TUNES);
  if (size > 1073) record[1073] = 1;
  return record;
}
function sealed(profile: Uint8Array): Uint8Array {
  const words = view(profile);
  words.setUint32(16, slowChecksum(profile.subarray(28, 36)), true);
  words.setUint32(20, slowChecksum(profile.subarray(36)), true);
  words.setUint32(24, slowChecksum(profile.subarray(0, 24)), true);
  return profile;
}
const NEUTRAL = Array<number>(TUNE).fill(100);
const SET = NEUTRAL.map((value, i) => (i === 0 ? 46 : i === 9 ? 111 : value));

function saveFiles(): Record<string, Uint8Array> {
  const profile = new Uint8Array(54966);
  const words = view(profile);
  [0x4d433032, 54966, 8, 54930].forEach((value, i) => words.setUint32(4 * i, value, true));
  words.setUint32(28, 0x10d, true);
  words.setUint32(32, 54930, true);
  profile.set(carRecord(2034, '240SX', SET), SLOT_2);
  sealed(profile);
  const garage = new Uint8Array(32 + 5 * 2034);
  view(garage).setUint32(0, 0x4147324e, true);
  view(garage).setUint32(4, 1, true);
  view(garage).setBigUint64(GARAGE_FINGERPRINT, carsOf(profile), true);
  garage.set(carRecord(2034, 'MIATA', NEUTRAL), 32);
  const extra = new Uint8Array(48);
  [0x504d324e, 1, 1, 7, 0x4448504d].forEach((value, i) => view(extra).setUint32(4 * i, value, true));
  view(extra).setBigUint64(EXTRA_FINGERPRINT, carsOf(profile), true);
  return { [PROFILE]: profile, [GARAGE]: garage, [EXTRA]: extra, 'registry.txt': new Uint8Array([1]), 'settings.ini': new Uint8Array([2]) };
}
const opened = (files = saveFiles()): GameSave => GameSave.read(zipSync(files))[0];
const messageOf = (action: () => unknown): string => {
  try {
    action();
  } catch (error) {
    assert.ok(error instanceof SaveError);
    return error.message;
  }
  return '';
};

test('a save lists its cars with the tunes and parts they have', () => {
  const save = opened();
  assert.equal(save.name, 'SCAND');
  assert.deepEqual(save.cars.map(({ model, place }) => [model, place]), [['240SX', 'garage slot 2'], ['MIATA', 'garage slot 6']]);
  assert.deepEqual([...save.tune(save.cars[0], 0)], SET);
  assert.deepEqual(save.cars[0].uniques, ['weight', 'engine', 'ecu']);
});

test('one changed tune changes nothing else, and the save stays whole (REG-90012)', () => {
  const before = saveFiles();
  const save = opened(before);
  const tune = save.tune(save.cars[0], 2);
  tune[9] = 60;
  const after = unzipSync(save.withTune(save.cars[0], 2, tune, false));
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
  const changed = [...after[PROFILE].keys()].filter((i) => after[PROFILE][i] !== before[PROFILE][i]);
  assert.deepEqual(changed.filter((i) => i >= 28), [SLOT_2 + TUNES + 2 * TUNE + 9]);
  assert.ok(changed.every((i) => i >= 16));
  assert.deepEqual(sealed(after[PROFILE].slice()), after[PROFILE], 'the checksums are the game’s');
  // the site drops garage slots 6 to 10 when this does not hold
  assert.equal(view(after[GARAGE]).getBigUint64(GARAGE_FINGERPRINT, true), carsOf(after[PROFILE]));
  assert.equal(view(after[EXTRA]).getBigUint64(EXTRA_FINGERPRINT, true), carsOf(after[PROFILE]));
  assert.deepEqual([...save.tune(save.cars[0], 2)], NEUTRAL, 'the loaded save is not touched');
});

test('a car in garage slots 6 to 10 changes only their file', () => {
  const before = saveFiles();
  const save = opened(before);
  const after = unzipSync(save.withTune(save.cars[1], 0, Uint8Array.from(SET), false));
  assert.deepEqual(after[PROFILE], before[PROFILE]);
  assert.deepEqual([...GameSave.read(zipSync(after))[0].tune(save.cars[1], 0)], SET);
});

test('the edited profile alone leaves out options and settings, but keeps its cover shoots', () => {
  const files = { ...saveFiles(), 'NFS Underground 2/SCAND DVD 1/SCAND DVD 1': new Uint8Array([3]), 'NFS Underground 2/SCANDAL/SCANDAL': new Uint8Array([4]) };
  const save = opened(files);
  const names = Object.keys(unzipSync(save.withTune(save.cars[0], 0, Uint8Array.from(NEUTRAL), true)));
  assert.deepEqual(names.sort(), [EXTRA, GARAGE, PROFILE, 'NFS Underground 2/SCAND DVD 1/SCAND DVD 1'].sort());
});

test('garage slots of another save are not offered, and nothing doubtful is opened', () => {
  const files = saveFiles();
  view(files[GARAGE]).setUint32(GARAGE_FINGERPRINT, 1, true);
  assert.equal(opened(files).cars.length, 1);
  const damaged = saveFiles();
  damaged[PROFILE][30000] ^= 1;
  assert.match(messageOf(() => opened(damaged)), /checksums do not match/);
  assert.match(messageOf(() => GameSave.read(saveFiles()[PROFILE])), /Download backup/);
  assert.match(messageOf(() => GameSave.read(zipSync({ 'a.txt': new Uint8Array(3) }))), /No game profile/);
  const save = opened();
  assert.match(messageOf(() => save.withTune(save.cars[0], 0, new Uint8Array(3), true)), /whole tune/);
  assert.equal(isSaveFile(zipSync(saveFiles())), true);
  assert.equal(isSaveFile(zipSync({ 'meta.json': new Uint8Array(3) })), false);
});

test('a recording’s sliders and the save’s bytes lead back to each other', () => {
  const tune = Uint8Array.from(TUNE_ORDER, (_, i) => (i * 7) % 201);
  assert.deepEqual(tuneOf(slidersOf(tune), new Uint8Array(TUNE)), tune);
  assert.equal(tuneOf({}, tune)[5], tune[5]);
  assert.deepEqual([byteOf(-1), byteOf(0.38), byteOf(2)], [0, 138, 200]);
});

test('a saved car’s figures are the game’s, with no recording', () => {
  const save = opened();
  const info = savedCarInfo(save.cars[0], Uint8Array.from(NEUTRAL));
  assert.ok(info);
  // read off the game's own code for this car with these parts
  const torque = [231, 247.6, 294, 347, 410, 476.4, 484.9, 460.6, 407.6];
  info.curve_torque.forEach((value, i) => assert.ok(Math.abs(value - torque[i]) < 0.2, i + ': ' + value));
  assert.deepEqual(info.curve_rpm, [800, 1825, 2850, 3875, 4900, 5925, 6950, 7975, 9000]);
  assert.deepEqual(info.gear_ratios, [3.321, 1.902, 1.308, 1.09, 0.92, 0.77]);
  assert.ok(Math.abs((info.mass ?? 0) - 1081.5) < 0.2);
  assert.equal(info.drivetrain, 'RWD');
});

test('gears set into each other are held apart as in the game', () => {
  const save = opened();
  const tune = Uint8Array.from(NEUTRAL);
  tune.set([56, 57, 62, 69, 71, 100], TUNE_ORDER.indexOf('gears.0'));
  const ratios = savedCarInfo(save.cars[0], tune)?.gear_ratios ?? [];
  ratios.slice(1).forEach((ratio, i) => assert.ok(ratios[i] >= ratio + 0.05 - 1e-9, ratios.join(' ')));
});

test('a slider whose parts mix two stages is left out instead of guessed at', () => {
  const save = opened();
  const car = { ...save.cars[0], parts: save.cars[0].parts.slice() };
  // a stage 1 and a stage 2 brake part, nothing else
  car.parts.fill(0, 38, 45);
  car.parts[40] = car.parts[41] = 1;
  const info = savedCarInfo(car, Uint8Array.from(NEUTRAL));
  const tuning = CarTuning.of('240SX', info);
  assert.equal(info?.fitted?.stageOf('brake_bias'), null);
  assert.equal(tuning?.slider('brake_bias', 'brakes'), null);
  const steering = tuning?.slider('steering_ratio', 'suspension');
  assert.ok(steering && Math.abs(shownValue(steering, 0.5) - 1.2) < 0.005);
});

test('the shelf keeps the newest backup of a profile and the car picked', () => {
  const shelf = new SaveShelf();
  assert.equal(shelf.current(), null);
  assert.deepEqual(shelf.add(zipSync(saveFiles())), ['SCAND']);
  assert.equal(shelf.current('MIATA')?.car.model, 'MIATA');
  shelf.pickCar(shelf.cars()[0].key);
  shelf.pickRace(1);
  assert.deepEqual([shelf.current('MIATA')?.car.model, shelf.shown?.race], ['240SX', 1]);
  shelf.add(zipSync(saveFiles()));
  assert.equal(shelf.saves.length, 1);
  const { saves } = shelf;
  shelf.replace([]);
  assert.equal(shelf.current(), null);
  shelf.replace(saves);
  assert.equal(shelf.cars().length, 2);
});
