// The game's own save, as nfsu2.xyz's Saves > Download backup gives it (a zip) or the PC game's
// folder zipped: which cars it holds, their Dyno tunes, and a copy with one tune changed.
//
// Layout (the site's published source, web/src/app/profile.ts and runtime/garage.c, and the game's
// code at 0x516620; checked on a player's save, see context/history/0029-0029-save-file-findings.md):
//   <NAME>/<NAME>        the profile: 5 garage slots and 20 Customize cars, three checksums
//   <NAME>/GARAGE.DAT    the site's garage slots 6 to 10, tied to the profile by a fingerprint
//   <NAME>/MODPARTS.DAT  the site's extra parts, tied the same way
// The site sets slots 6 to 10 aside when the fingerprint is not the profile's, so it is made
// again along with the checksums. Anything not recognised is refused, never repaired.
import { unzipSync, zipSync } from 'fflate';
import { columnKey, type SliderKey } from './analysis/tune-plan';
import { COLUMNS } from './analysis/game-tuning';
import { TUNED_CARS } from './analysis/game-tuning-data';

/** The Dyno keeps one tune for each of these, in this order. */
export const RACE_TYPES = ['Circuit and Sprint', 'Drag', 'Drift', 'Street X', 'URL'] as const;

const GEARS = 6;
const columnsOf = (slider: string, count: number): SliderKey[] => Array.from({ length: count }, (_, i) => columnKey(slider, i));
/** What each byte of a tune is, by the recording's names. */
export const TUNE_ORDER: readonly SliderKey[] = [
  'front_springs', 'front_shocks', 'front_sway_bar', 'front_lowering', 'rear_springs', 'rear_shocks', 'rear_sway_bar', 'rear_lowering',
  'steering_ratio', 'final_drive', ...columnsOf('gears', GEARS), 'nos_duration', 'nos_torque', 'brake_bias', 'front_tire_grip', 'rear_tire_grip',
  'front_downforce', 'rear_downforce', ...columnsOf('ecu', COLUMNS), ...columnsOf('turbo', COLUMNS),
];
const TUNE_SIZE = TUNE_ORDER.length;
/** an untouched slider; a byte is this and the hundredths it was moved */
const UNTOUCHED = 100;
const HIGHEST = 200;

/** A Dyno tune as the save keeps it: one byte per slider of TUNE_ORDER. */
export type Tune = Uint8Array;
export const sliderOf = (byte: number): number => (byte - UNTOUCHED) / UNTOUCHED;
export const byteOf = (slider: number): number => Math.max(0, Math.min(HIGHEST, UNTOUCHED + Math.round(slider * UNTOUCHED)));

/** The parts in the order of the game's record. */
const PARTS = ['weight', 'transmission', 'nitrous', 'engine', 'turbo', 'suspension', 'brakes', 'ecu', 'tires', 'aero'];

const PROFILE = { size: 54966, magic: 0x4d433032, version: 0x10d, head: 24, versionAt: 28, payload: 36, checksums: 16 };
/** the part of the payload that holds the cars: the fingerprints are of these bytes */
const CARS_SIZE = 39230;
const CUSTOMIZE = { at: PROFILE.payload + 1156, size: 1072, count: 20 };
const CAREER = { at: PROFILE.payload + 22596, size: 2034, count: 5 };
const GARAGE = { name: 'GARAGE.DAT', magic: 0x4147324e, head: 32, fingerprint: 8 };
const EXTRA_PARTS = { names: ['MODPARTS.DAT', 'MODPARTS.NEW'], magic: 0x504d324e, headMagic: 0x4448504d, headAt: 16, fingerprint: 28 };
/** within a car's record */
const RECORD = { used: 12, type: 28, levels: 0x2c8, uniques: 0x2f0, parts: 0x318, tunes: 0x35c, owned: 1073 };

export class SaveError extends Error {}

interface CarPlace {
  /** the file in the zip, and where its record starts */
  path: string;
  at: number;
}
export interface SavedCar {
  id: string;
  /** as recordings name it */
  model: string;
  /** where the player finds it in the game */
  place: string;
  /** how far each part is upgraded, 0 to 3; between two stages when only some of a stage is fitted */
  levels: Readonly<Record<string, number>>;
  uniques: string[];
  /** the shop's performance parts, 1 for each that is fitted */
  parts: Uint8Array;
}

const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const wordAt = (bytes: Uint8Array, at: number): number => viewOf(bytes).getUint32(at, true);

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i << 24;
  for (let bit = 0; bit < 8; bit++) value = value & 0x80000000 ? (value << 1) ^ 0x04c11db7 : value << 1;
  return value >>> 0;
});
/** The game's checksum: its first four bytes start it off, inverted. */
function checksum(bytes: Uint8Array): number {
  let value = ~viewOf(bytes).getUint32(0, false) >>> 0;
  for (let i = 4; i < bytes.length; i++) value = (((value << 8) | bytes[i]) ^ CRC_TABLE[value >>> 24]) >>> 0;
  return ~value >>> 0;
}
const checksumsOf = (profile: Uint8Array): [first: number, payload: number] => [
  checksum(profile.subarray(PROFILE.versionAt, PROFILE.payload)), checksum(profile.subarray(PROFILE.payload)),
];

/** The car names' hash in the save. */
export function nameHash(name: string): number {
  let hash = 0xffffffff;
  for (let i = 0; i < name.length; i++) hash = (Math.imul(hash, 33) + name.charCodeAt(i)) >>> 0;
  return hash;
}
const MODELS = new Map(TUNED_CARS.map((name) => [nameHash(name), name]));

/** 64-bit FNV-1a in two halves, low then high as the files keep it. */
function fingerprintOf(cars: Uint8Array): [low: number, high: number] {
  let [low, high] = [0x84222325, 0xcbf29ce4];
  for (const byte of cars) {
    low = (low ^ byte) >>> 0;
    // times 0x100000001b3, in 16-bit steps so that nothing passes 2^53
    const small = (low & 0xffff) * 0x1b3;
    const middle = (low >>> 16) * 0x1b3 + Math.floor(small / 0x10000);
    high = (Math.imul(high, 0x1b3) + Math.floor(middle / 0x10000) + ((low << 8) >>> 0)) >>> 0;
    low = (((middle & 0xffff) << 16) | (small & 0xffff)) >>> 0;
  }
  return [low, high];
}
const carsFingerprint = (profile: Uint8Array): [number, number] => fingerprintOf(profile.subarray(PROFILE.payload, PROFILE.payload + CARS_SIZE));
const hasFingerprint = (bytes: Uint8Array, at: number, [low, high]: [number, number]): boolean => wordAt(bytes, at) === low && wordAt(bytes, at + 4) === high;

const isProfile = (bytes: Uint8Array): boolean => bytes.length >= PROFILE.payload && wordAt(bytes, 0) === PROFILE.magic;
/** A profile is named as its folder; the pictures of a cover shoot start the same way but are no profiles. */
const isOwnFile = (path: string): boolean => {
  const [name, folder] = path.split('/').reverse();
  return Boolean(name && folder) && name.toLowerCase() === folder.toLowerCase();
};
const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

function whyRefused(profile: Uint8Array): string | null {
  if (profile.length !== PROFILE.size || wordAt(profile, 4) !== PROFILE.size || wordAt(profile, PROFILE.versionAt) !== PROFILE.version)
    return 'it was saved by another version of the game';
  const [first, payload] = checksumsOf(profile);
  const { checksums: at } = PROFILE;
  return wordAt(profile, at) === first && wordAt(profile, at + 4) === payload && wordAt(profile, at + 8) === checksum(profile.subarray(0, PROFILE.head))
    ? null
    : 'its checksums do not match, so it is damaged or was changed by another editor. Load it in the game, save there once, and download a new backup';
}

/** Whether a file is a game save at all: a profile, or a zip with one in it. Only a zip's list of names is read. */
export function isSaveFile(bytes: Uint8Array): boolean {
  if (isProfile(bytes)) return true;
  let found = false;
  try {
    unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        found ||= originalSize === PROFILE.size && isOwnFile(name);
        return false;
      },
    });
  } catch {
    return false;
  }
  return found;
}

export class GameSave {
  readonly cars: readonly SavedCar[];
  private readonly places = new Map<string, CarPlace>();

  private constructor(private readonly files: Readonly<Record<string, Uint8Array>>, private readonly profilePath: string) {
    this.cars = this.findCars();
  }

  /** The profiles of a zip, each on its own. Throws a SaveError that says what is wrong. */
  static read(zip: Uint8Array): GameSave[] {
    if (isProfile(zip))
      throw new SaveError('That is a profile file on its own. Load the zip from Saves, Download backup instead: garage slots 6 to 10 are kept in a file beside the profile.');
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(zip);
    } catch {
      throw new SaveError('This is not a zip. On nfsu2.xyz open Saves, press Download backup, and load that file here.');
    }
    const profiles = Object.keys(files).filter((path) => isOwnFile(path) && isProfile(files[path]));
    if (!profiles.length) throw new SaveError('No game profile in this zip. On nfsu2.xyz open Saves, press Download backup, and load that file here.');
    const reasons = profiles.map((path) => ({ path, why: whyRefused(files[path]) }));
    const refused = reasons.flatMap(({ path, why }) => (why ? [path.split('/').pop() + ': ' + why + '.'] : []));
    if (refused.length === profiles.length) throw new SaveError(refused.join(' '));
    return reasons.filter(({ why }) => !why).map(({ path }) => new GameSave(files, path));
  }

  get name(): string {
    return this.profilePath.slice(folderOf(this.profilePath).length);
  }

  /** The file beside the profile, whatever the case of its name. */
  private beside(name: string): string | undefined {
    const wanted = (folderOf(this.profilePath) + name).toLowerCase();
    return Object.keys(this.files).find((path) => path.toLowerCase() === wanted);
  }

  /** The path of slots 6 to 10, if they are this profile's: the site would not load others. */
  private garagePath(): string | undefined {
    const path = this.beside(GARAGE.name);
    const bytes = path ? this.files[path] : undefined;
    return bytes?.length === GARAGE.head + CAREER.count * CAREER.size && wordAt(bytes, 0) === GARAGE.magic && wordAt(bytes, 4) === 1 &&
      hasFingerprint(bytes, GARAGE.fingerprint, carsFingerprint(this.files[this.profilePath]))
      ? path
      : undefined;
  }

  private findCars(): SavedCar[] {
    const cars: SavedCar[] = [];
    const collect = (path: string, { at, size, count }: { at: number; size: number; count: number }, isThere: (record: Uint8Array) => boolean, place: (i: number) => string): void => {
      for (let i = 0; i < count; i++) {
        const start = at + i * size;
        const record = this.files[path].subarray(start, start + size);
        const model = MODELS.get(wordAt(record, RECORD.type));
        const tunes = record.subarray(RECORD.tunes, RECORD.tunes + RACE_TYPES.length * TUNE_SIZE);
        if (!model || !isThere(record) || tunes.some((byte) => byte > HIGHEST)) continue;
        const id = path + '@' + start;
        const view = viewOf(record);
        this.places.set(id, { path, at: start });
        cars.push({
          id, model, place: place(i),
          levels: Object.fromEntries(PARTS.map((part, n) => [part, view.getFloat32(RECORD.levels + 4 * n, true)])),
          uniques: PARTS.filter((_, n) => wordAt(record, RECORD.uniques + 4 * n) !== 0),
          parts: record.slice(RECORD.parts, RECORD.tunes),
        });
      }
    };
    const isOwned = (record: Uint8Array): boolean => record[RECORD.owned] !== 0;
    collect(this.profilePath, CAREER, isOwned, (i) => 'garage slot ' + (i + 1));
    const garage = this.garagePath();
    if (garage) collect(garage, { ...CAREER, at: GARAGE.head }, isOwned, (i) => 'garage slot ' + (CAREER.count + i + 1));
    collect(this.profilePath, CUSTOMIZE, (record) => wordAt(record, RECORD.used) !== 0, (i) => 'Customize car ' + (i + 1));
    return cars;
  }

  private tuneAt(car: SavedCar, race: number): CarPlace {
    const place = this.places.get(car.id);
    if (!place || !(race in RACE_TYPES)) throw new SaveError('This car is not in the save.');
    return { path: place.path, at: place.at + RECORD.tunes + race * TUNE_SIZE };
  }

  tune(car: SavedCar, race: number): Tune {
    const { path, at } = this.tuneAt(car, race);
    return this.files[path].slice(at, at + TUNE_SIZE);
  }

  /**
   * A new zip with one tune changed; this save stays as it was. `onlyProfile` leaves out the game's
   * options, the settings and the other profiles, so that Restore changes this profile alone.
   */
  withTune(car: SavedCar, race: number, tune: Tune, onlyProfile: boolean): Uint8Array {
    if (tune.length !== TUNE_SIZE || tune.some((byte) => byte > HIGHEST)) throw new SaveError('This is not a whole tune.');
    const { path, at } = this.tuneAt(car, race);
    const files: Record<string, Uint8Array> = { ...this.files };
    files[path] = this.files[path].slice();
    files[path].set(tune, at);
    if (path === this.profilePath) this.sealAgain(files);
    const kept = Object.entries(files).filter(([name]) => !onlyProfile || this.isOfProfile(name));
    // the saves are small, and stored entries are what the site writes itself
    return zipSync(Object.fromEntries(kept), { level: 0 });
  }

  /** The profile's checksums, and the fingerprints of the files that belong to it. */
  private sealAgain(files: Record<string, Uint8Array>): void {
    const profile = files[this.profilePath];
    const view = viewOf(profile);
    checksumsOf(profile).forEach((value, i) => view.setUint32(PROFILE.checksums + 4 * i, value, true));
    view.setUint32(PROFILE.checksums + 8, checksum(profile.subarray(0, PROFILE.head)), true);
    const [was, now] = [carsFingerprint(this.files[this.profilePath]), carsFingerprint(profile)];
    const tieAgain = (path: string | undefined, at: number, isKnown: (bytes: Uint8Array) => boolean): void => {
      const bytes = path ? this.files[path] : undefined;
      if (!path || !bytes || bytes.length < at + 8 || !isKnown(bytes) || !hasFingerprint(bytes, at, was)) return;
      files[path] = bytes.slice();
      now.forEach((half, i) => viewOf(files[path]).setUint32(at + 4 * i, half, true));
    };
    tieAgain(this.garagePath(), GARAGE.fingerprint, () => true);
    for (const name of EXTRA_PARTS.names)
      tieAgain(this.beside(name), EXTRA_PARTS.fingerprint, (bytes) => wordAt(bytes, 0) === EXTRA_PARTS.magic && wordAt(bytes, EXTRA_PARTS.headAt) === EXTRA_PARTS.headMagic);
  }

  /** The profile's folder, and its cover shoots ("<NAME> DVD 1"): Restore takes those away with the old profile. */
  private isOfProfile(path: string): boolean {
    const own = folderOf(this.profilePath).slice(0, -1).toLowerCase();
    const rest = path.toLowerCase();
    return rest.startsWith(own + '/') || (rest.startsWith(own + ' ') && /^ (dvd|magazine) [0-9]+\//.test(rest.slice(own.length)));
  }
}
