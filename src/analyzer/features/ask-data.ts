// Parts of the Ask Claude data that come from the newer features: what the tune data
// can and cannot say, how the car was steered, the game's sectors, the setup advice
// the app shows, and the online races.
import type { ConsistencyReport } from '../analysis/game-sectors';
import { isKeyboardSteering } from '../analysis/setup-evidence';
import { fmtT } from '../format';
import type { Run, Segment } from '../model';
import { CONFIDENCE_WORDS } from '../screens/setup-advice';
import type { RaceSheetLibrary } from './race-sheet-library';
import { ordinal } from './race-sheets';
import { raceStoryOf } from './race-story';
import type { SetupAdvice } from './setup-advice';

const RACES_IN_DATA = 4;

/** What the data says about a tune, and what the game does with it. */
export const tuneDataNote = (setupNames: string[]): string =>
  "Tune data: recordings from BLACKBOX 5 carry the car's Dyno sliders, given here with the values the player sees on the game's Dyno (springs, shocks, sway bars, tire grip and downforce run from 0 to 10; the ECU and turbo are N·m per thousand revs). A car or recording that lacks what this needs has only a short name for its set of sliders: then ask the player for the values that matter. How the game uses them: the nine columns of the ECU and turbo always add up to the same, so torque taken from one is given to all nine alike; the Brake Bias labels are swapped, so moving it toward “Front” brakes the rear wheels more, and the front share is (1 - bias) / 2; downforce does not change the car's drag; tire grip is at its highest unless the player lowered it. Where recorded, the data also has the parts fitted (level 0 to 3 each, ★ a Unique part), reported brake torque per wheel, the surface under each wheel and the game's own sector times. The recorder also saves what the game reports about the car: power, torque curve, weight, drivetrain, gear ratios, final drive, nitrous fitted and peak boost (these tell tunes apart). Car data may be absent in a recording. Setup values the player may have typed: " +
  setupNames.join(', ') + '.';

export const steeringNote = (laps: Segment[]): string =>
  laps.some((lap) => lap.c.steer) && isKeyboardSteering(laps)
    ? 'Input: the steering is digital (a keyboard): nearly every steering value is 0 or full lock, so judge steering by how long and how often a key is held, not by how far the wheel is turned.'
    : '';

export function sectorLines(report: ConsistencyReport | null): string {
  if (!report) return '';
  return [
    'Sector | Best s | Typical s | Spread s | To gain s',
    ...report.sectors.map((each) => ['S' + each.sector, each.best.toFixed(3), each.typical.toFixed(3), each.spread.toFixed(2), each.toGain.toFixed(2)].join(' | ')),
  ].join('\n');
}

export function adviceLines(advice: SetupAdvice): string {
  if (!advice.items.length) return 'Nothing stands out.';
  return advice.items
    .map((item) => {
      const moves = item.moves.length ? ' Try: ' + item.moves.map((move) => move.text).join('; ') + '.' : '';
      const dropped = item.dropped.length ? ' Left out: ' + item.dropped.join('; ') + '.' : '';
      return `- ${item.area}, ${item.title} [${CONFIDENCE_WORDS[item.confidence][0]}]: ${item.why}${moves}${dropped}`;
    })
    .join('\n')
    .replace(/<[^>]+>/g, '');
}

/** Each online race in a line: the finish and where places changed hands. */
export function raceLines(runs: Run[], sheets: RaceSheetLibrary): string {
  return runs
    .flatMap((run) => {
      const story = raceStoryOf(run);
      return story ? [{ run, story }] : [];
    })
    .slice(0, RACES_IN_DATA)
    .map(({ run, story }) => {
      const found = sheets.sheetOf(run);
      const own = found?.sheet.results[found.pair.row];
      const total = own?.totalMs ? ' in ' + fmtT(own.totalMs / 1000) + ' (race sheet)' : '';
      const finish = story.finish === null ? 'finish not recorded' : 'finished ' + ordinal(story.finish) + ' of at least ' + story.lastPlace + total;
      const start = story.points[0]?.time ?? 0;
      const changes = story.changes.map((change) => `at ${fmtT(change.time - start)} ${ordinal(change.from)}→${ordinal(change.to)}`);
      return `${run.name}: ${finish}; place changes: ${changes.join(', ') || 'none'}`;
    })
    .join('\n');
}
