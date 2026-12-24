// The game saves loaded into the analyzer, and which car and tune of them is being looked at.
// They are kept in memory only: a save goes out of date with the next race, and an old one put
// back in the game would undo everything since. A fresh one is loaded each time instead.
import type { Run } from '../model';
import { GameSave, type SavedCar } from '../save/game-save';
import { savedRun } from './saved-car';

export interface SavedChoice {
  save: GameSave;
  car: SavedCar;
  /** one of RACE_TYPES */
  race: number;
  /** the tune as a recording, for the Dyno card and the planner */
  run: Run;
}

const SEPARATOR = '|';

export class SaveShelf {
  private list: readonly GameSave[] = [];
  private chosen = '';
  private race = 0;
  /** what `current` made last: the card and the planner know a tune by its object */
  private made: { key: string; choice: SavedChoice } | null = null;

  /** Reads a zip and answers the names of its profiles. Throws a SaveError that says what is wrong. */
  add(zip: Uint8Array): string[] {
    const read = GameSave.read(zip);
    const names = read.map((save) => save.name);
    // the same profile again is a newer backup of it
    this.replace([...this.list.filter((save) => !names.includes(save.name)), ...read]);
    if (!this.find(this.chosen)) this.chosen = '';
    return names;
  }

  get saves(): readonly GameSave[] {
    return this.list;
  }

  /** Puts a list in place, such as the one before a Clear. */
  replace(list: readonly GameSave[]): void {
    this.list = list;
    this.made = null;
  }

  /** Every car there is, with the key that picks it. */
  cars(): { key: string; save: GameSave; car: SavedCar }[] {
    return this.list.flatMap((save, i) => save.cars.map((car) => ({ key: i + SEPARATOR + car.id, save, car })));
  }

  private find(key: string) {
    return this.cars().find((entry) => entry.key === key);
  }

  pickCar(key: string): void {
    this.chosen = key;
  }

  pickRace(race: number): void {
    this.race = race;
  }

  /** The key of the car in view: the one picked, else the first of this model, else the first. */
  keyInView(model?: string): string {
    const cars = this.cars();
    return (this.find(this.chosen) ?? cars.find(({ car }) => car.model === model) ?? cars[0])?.key ?? '';
  }

  /** What the Tuning screen shows of the saves, once it has been drawn. */
  get shown(): SavedChoice | null {
    return this.made?.choice ?? null;
  }

  /** The car and tune to show, preferring a car of this model while none was picked. */
  current(model?: string): SavedChoice | null {
    const key = this.keyInView(model);
    const entry = this.find(key);
    if (!entry) return null;
    const madeKey = key + SEPARATOR + this.race;
    if (this.made?.key === madeKey) return this.made.choice;
    const run = savedRun(entry.save, entry.car, this.race);
    if (!run) return null;
    const choice = { save: entry.save, car: entry.car, race: this.race, run };
    this.made = { key: madeKey, choice };
    return choice;
  }
}
