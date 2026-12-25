// The ECU and turbo screens' columns move together: what one gains, others give up, so that a tune
// only moves torque about. This is the game's own routine (0x5B2C00), step by step: a quarter of
// the move is given to the columns on either side, a quarter is taken back from each one further
// out, and what is still left over is settled outward from the moved column until the total is what
// it was. A column at its end cannot give or take, so the others do.
import type { SliderRule } from './game-tuning';

/** The game's table (0x7FC674): each column's share of the move, from the nearest one outward. */
const SHARES = [0.25, 0.25, -0.25, -0.25, -0.25, -0.25, -0.25, -0.25, 0];
/** after its shares are used up it has this many tries to settle what is left */
const TRIES = 20;
/** N·m that count as nothing left: the ends of the columns are known to a tenth */
const SETTLED = 0.15;

const within = (value: number, { least, most }: SliderRule): number => Math.min(most, Math.max(least, value));

/** All the columns once `column` is moved to `target`, in the order given. */
export function moveColumn(rules: readonly SliderRule[], values: readonly number[], column: number, target: number): number[] {
  if (!Number.isInteger(column) || column < 0 || column >= values.length) return [...values];
  const moved = [...values];
  moved[column] = within(target, rules[column]);
  const change = moved[column] - values[column];
  let left = change;
  let reach = 0;
  for (let step = 0, tries = 0; step < TRIES && tries < TRIES * values.length && Math.abs(left) > SETTLED; tries++) {
    // next to it on the right, on the left, two to the right, two to the left, ...
    reach = reach > 0 ? -reach : 1 - reach;
    if (reach >= values.length) reach = 1;
    const at = column + reach;
    if (!(at in moved) || !rules[at]) continue;
    const share = step < SHARES.length ? change * SHARES[step] : -left;
    // a share is never more than what is left to settle
    const gain = step < SHARES.length && (left > 0 ? share >= left : share <= left) ? left : share;
    const value = within(moved[at] + gain, rules[at]);
    left += value - moved[at];
    moved[at] = value;
    step++;
  }
  return moved.map((value, i) => within(value, rules[i]));
}
