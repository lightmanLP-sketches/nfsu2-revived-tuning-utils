// What the automatic gearbox did in a recording. The game changes up a little before the red
// line, so the revs above that are only used in top gear: a tune that puts its power there
// gives less with the automatic than its peak figure says.
import type { Run } from '../model';
import { med } from '../format';

export interface AutomaticShifts {
  /** the revs it usually changed up at on full throttle */
  revs: number;
  count: number;
}

const FULL_THROTTLE = 0.9;
/** out of first gear it lets the wheels spin the revs further up */
const FIRST_COUNTED_GEAR = 2;
const FEWEST = 3;

/** Null with the manual gearbox, or when the recording does not say. */
export function automaticShifts({ c, n }: Run): AutomaticShifts | null {
  const { gear, rpm, manual, throttle } = c;
  if (!gear || !rpm || !manual) return null;
  const revs: number[] = [];
  for (let i = 1; i < n; i++) {
    if (Number(manual[i]) > 0) return null;
    const isChangeUp = Number(gear[i]) === Number(gear[i - 1]) + 1 && Number(gear[i - 1]) >= FIRST_COUNTED_GEAR;
    if (isChangeUp && Number(throttle?.[i - 1]) >= FULL_THROTTLE) revs.push(Number(rpm[i - 1]));
  }
  return revs.length < FEWEST ? null : { revs: med(revs), count: revs.length };
}
