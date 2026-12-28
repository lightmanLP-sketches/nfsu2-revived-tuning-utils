// What Ask Claude is told about the game itself, in one place (ISSUE-0010). Every statement says
// where it comes from: the game (with the record that shows it), the analyzer's own reading of
// the data, or that it is not known. A new fact belongs here with its record, or among the unknowns.

export interface Statement {
  text: string;
  /** the record in this repository that shows it */
  source: string;
}

const VERIFICATION = 'context/history/0026-analyzer-v5-game-verification.md';
const SLIDERS = 'context/history/0015-dyno-slider-findings.md';
const ROADS = 'context/history/0016-track-outline-findings.md';
const HYDRAULICS = 'context/history/0014-hydraulics-launch.md';
const DYNO_RESEARCH = 'context/history/0045-dyno-research-decisions.md';
const TIPS = 'context/history/0025-subagent-reports/08-2026-12-24-pr-analyzer-game-audit.md';

/** Read in the game's code and files, or reported by the game. */
export const FROM_THE_GAME: readonly Statement[] = [
  { text: 'Dyno sliders are given with the numbers of the in-game Dyno, worked out per car and part level. Springs, shocks, sway bars, tire grip and downforce run from 0 to 10; the ECU and turbo are N·m per thousand revs.', source: SLIDERS },
  { text: 'The nine columns of the ECU and turbo always add up to the same: what one gains, its neighbours and the others give up. They move torque about and never add any.', source: SLIDERS },
  { text: 'One press moves an ECU, turbo or nitrous column by a tenth of its range and any other slider by 3 hundredths of its span. Suggest steps the player can set.', source: DYNO_RESEARCH },
  { text: 'The Brake Bias labels are swapped: moving it toward "Front" brakes the rear wheels more. The front share is (1 - bias) / 2.', source: SLIDERS },
  { text: 'Downforce does not change the car\'s drag. Tire grip is at its highest unless the player lowered it.', source: SLIDERS },
  { text: 'The game\'s own tips say which way a slider works, without figures: springs and shocks for bumps and for how the weight moves, sway bars for body roll, final drive and gears for acceleration against top speed, nitrous for a long weak or a short strong push. Only the shocks tip speaks of under- and oversteer.', source: TIPS },
  { text: 'Gear speeds are counted at the red line; the engine revs on to its limiter, which is higher. The automatic gearbox changes up a little before the red line, so with it power above the red line only counts in top gear.', source: DYNO_RESEARCH },
  { text: 'A tire\'s sideways force has nearly all it can give at 5 to 6 degrees of slip and does not fall off after; braking, driving and cornering share one grip limit.', source: VERIFICATION },
  { text: 'Brake balance is how the tune splits the braking between the axles, not a force that was measured.', source: VERIFICATION },
  { text: 'The road\'s width and the barriers are the game\'s own where the track is known. Kerbs are COBBLESTONE and part of the track; some tracks are laid as GRASS or COBBLESTONE all the way.', source: ROADS },
  { text: 'Hydraulics work in free roam and drag, not in drift and Street X, and only start below about 16 km/h. They add no power; the game may fill up nitrous for style, which it does not always count.', source: HYDRAULICS },
  { text: 'In online races the site can limit the ECU and turbo and even out the cars, so a car\'s curve can be weaker there than on its Dyno.', source: DYNO_RESEARCH },
];

/** The analyzer's own reading: useful, but not a figure of the game. */
export const FROM_THE_ANALYZER: readonly string[] = [
  'Corners, their names, entries, apexes and the split into phases: found in the driven laps; the game names none.',
  'Under- and oversteer, wheelspin and lock-up: thresholds on measured slip, chosen here.',
  'The best possible time: the fastest pieces of real laps put together, which nobody drove in one go.',
  'Setup advice and shift suggestions: race practice and the engine curve, tried against the game\'s descriptions only.',
  'The rating of a race start: a share of the best start with the same car and tune.',
];

export const NOT_KNOWN: readonly string[] = [
  'How much a suspension, tire grip or downforce slider changes the handling: only which way is known.',
  'The grip a corner allows, the ideal lap and the ideal start.',
  'Weather, traffic, frame rate and what the player felt.',
  'Damage: whether it slows the car.',
];

export const gameSheet = (): string =>
  [
    'FROM THE GAME (its code, files and feed):', ...FROM_THE_GAME.map(({ text }) => '- ' + text),
    'FROM THE ANALYZER (its own reading of the data; do not present it as the game\'s):', ...FROM_THE_ANALYZER.map((text) => '- ' + text),
    'NOT KNOWN (say so when an answer would need it):', ...NOT_KNOWN.map((text) => '- ' + text),
  ].join('\n');
