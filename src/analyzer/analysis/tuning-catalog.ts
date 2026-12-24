// Single catalogue of the game's tune sliders and performance parts: tune
// identity, setup advice and the Dyno card all read their names, parts, words
// and typed-setup rows from here.

export const NOTCHES = 9;
export const SAME_RATIO = 1e-3;
export const MAX_TIER = 3;

export interface TypedSetupRow {
  name: string;
  /** the names of the fields the driver can type them into */
  keys: string[];
  /** the same sliders by the recording's names */
  sliders: SliderDefinition[];
  ends: [string, string];
  /** the game's slider runs from 0 to this; without it only the number is shown */
  most?: number;
}

interface SliderSetup {
  section: 'suspension' | 'tires';
  field: string;
  row: string;
  ends: [string, string];
  most?: number;
}

export interface SliderDefinition {
  key: string;
  name: string;
  part: string;
  /** [negative, positive] wording of moving the slider either way */
  words?: [string, string];
  setup?: SliderSetup;
}

/** The ten performance parts, in the order the game's shop lists them. */
export const PART_NAMES: readonly [string, string][] = [
  ['engine', 'Engine'], ['ecu', 'ECU'], ['turbo', 'Turbo'], ['transmission', 'Transmission'], ['nitrous', 'Nitrous'],
  ['suspension', 'Suspension'], ['brakes', 'Brakes'], ['tires', 'Tires'], ['weight', 'Weight'], ['aero', 'Aero'],
];

const GAME_SCALE = 10;

export const SLIDER_DEFINITIONS: readonly SliderDefinition[] = [
  {
    key: 'front_lowering', name: 'ride height (front)', part: 'suspension',
    setup: { section: 'suspension', field: 'Front lowering', row: 'Lowering, cm', ends: ['low', 'high'] },
  },
  {
    key: 'rear_lowering', name: 'ride height (rear)', part: 'suspension',
    setup: { section: 'suspension', field: 'Rear lowering', row: 'Lowering, cm', ends: ['low', 'high'] },
  },
  {
    key: 'front_springs', name: 'springs (front)', part: 'suspension',
    words: ['softer front springs', 'stiffer front springs'],
    setup: { section: 'suspension', field: 'Front spring', row: 'Springs', ends: ['soft', 'hard'], most: GAME_SCALE },
  },
  {
    key: 'rear_springs', name: 'springs (rear)', part: 'suspension',
    words: ['softer rear springs', 'stiffer rear springs'],
    setup: { section: 'suspension', field: 'Rear spring', row: 'Springs', ends: ['soft', 'hard'], most: GAME_SCALE },
  },
  {
    key: 'front_shocks', name: 'shocks (front)', part: 'suspension',
    setup: { section: 'suspension', field: 'Front shock', row: 'Shocks', ends: ['soft', 'hard'], most: GAME_SCALE },
  },
  {
    key: 'rear_shocks', name: 'shocks (rear)', part: 'suspension',
    setup: { section: 'suspension', field: 'Rear shock', row: 'Shocks', ends: ['soft', 'hard'], most: GAME_SCALE },
  },
  {
    key: 'front_sway_bar', name: 'sway bar (front)', part: 'suspension',
    words: ['a softer front sway bar', 'a stiffer front sway bar'],
    setup: { section: 'suspension', field: 'Front sway', row: 'Sway bar', ends: ['soft', 'hard'], most: GAME_SCALE },
  },
  {
    key: 'rear_sway_bar', name: 'sway bar (rear)', part: 'suspension',
    words: ['a softer rear sway bar', 'a stiffer rear sway bar'],
    setup: { section: 'suspension', field: 'Rear sway', row: 'Sway bar', ends: ['soft', 'hard'], most: GAME_SCALE },
  },
  {
    key: 'steering_ratio', name: 'steering ratio', part: 'suspension',
    setup: { section: 'suspension', field: 'Steering ratio', row: 'Steering ratio', ends: ['less', 'more'] },
  },
  { key: 'final_drive', name: 'final drive', part: 'transmission' },
  { key: 'gears', name: 'gear ratios', part: 'transmission' },
  {
    key: 'front_tire_grip', name: 'tire grip (front)', part: 'tires',
    words: ['less front tire grip', 'more front tire grip'],
    setup: { section: 'tires', field: 'Front tire grip', row: 'Tire grip', ends: ['weak', 'strong'], most: GAME_SCALE },
  },
  {
    key: 'rear_tire_grip', name: 'tire grip (rear)', part: 'tires',
    words: ['less rear tire grip', 'more rear tire grip'],
    setup: { section: 'tires', field: 'Rear tire grip', row: 'Tire grip', ends: ['weak', 'strong'], most: GAME_SCALE },
  },
  {
    key: 'brake_bias', name: 'brake bias', part: 'brakes',
    // the game's labels are the wrong way round: its positive end, called Front, brakes the rear wheels more
    words: ['more braking on the front wheels (move Brake Bias toward “Rear”: the game\'s labels are swapped)', 'more braking on the rear wheels (move Brake Bias toward “Front”: the game\'s labels are swapped)'],
    setup: { section: 'tires', field: 'Brake bias', row: 'Brake bias', ends: ['rear', 'front'] },
  },
  {
    key: 'front_downforce', name: 'downforce (front)', part: 'aero',
    words: ['less front downforce', 'more front downforce'],
    setup: { section: 'tires', field: 'Front downforce', row: 'Downforce', ends: ['weak', 'strong'], most: GAME_SCALE },
  },
  {
    key: 'rear_downforce', name: 'downforce (rear)', part: 'aero',
    words: ['less rear downforce', 'more rear downforce'],
    setup: { section: 'tires', field: 'Rear downforce', row: 'Downforce', ends: ['weak', 'strong'], most: GAME_SCALE },
  },
  { key: 'ecu', name: 'ECU', part: 'ecu' },
  { key: 'turbo', name: 'turbo', part: 'turbo' },
  { key: 'nos_duration', name: 'nitrous', part: 'nitrous' },
  { key: 'nos_torque', name: 'nitrous torque', part: 'nitrous' },
];

const BY_KEY = new Map(SLIDER_DEFINITIONS.map((slider) => [slider.key, slider]));

export function sliderPart(slider: string): string | undefined {
  return BY_KEY.get(slider)?.part;
}

export function sliderWords(slider: string, direction: number): string {
  return BY_KEY.get(slider)?.words?.[direction > 0 ? 1 : 0] ?? '';
}

/** The game's typed-setup rows for one screen, in the order their sliders appear. */
export function typedSetupRows(section: SliderSetup['section']): TypedSetupRow[] {
  const rows = new Map<string, TypedSetupRow>();
  for (const slider of SLIDER_DEFINITIONS) {
    const setup = slider.setup;
    if (!setup || setup.section !== section) continue;
    let row = rows.get(setup.row);
    if (!row) {
      row = { name: setup.row, keys: [], sliders: [], ends: setup.ends, ...(setup.most === undefined ? {} : { most: setup.most }) };
      rows.set(setup.row, row);
    }
    row.keys.push(setup.field);
    row.sliders.push(slider);
  }
  return [...rows.values()];
}
