// v2-blackbox: the current Blackbox recording shape (feed field names plus
// EXTRA_FIELDS and `info.*` snapshots), and the site CSV/JSONL official names.
import type { SourceTable } from './canonical';
import { FormatAdapter } from './adapter';
import { BLACKBOX_SOURCE } from './v1-blackbox';
import { SITE_CSV_SOURCE } from './site-csv';
import { JSONL_FIELDS } from './site-jsonl';

/** The 4.2 recorder's analyzer-only extra fields, in their v2 feed spelling. */
export const EXTRA_SOURCE_V2: SourceTable = {
  'race.reverse': ['race_reverse', 1],
  track: ['track', 1],
  map: ['map', 1],
  district: ['district', 1],
  'state.finished': ['state_finished', 1],
  'wheels.ground.0': ['wheel_ground_0', 1],
  'wheels.ground.1': ['wheel_ground_1', 1],
  'wheels.ground.2': ['wheel_ground_2', 1],
  'wheels.ground.3': ['wheel_ground_3', 1],
  'events.impactDir.2': ['events_impact_dir_z', 1],
};

export const V2_BLACKBOX_SOURCE: SourceTable = {
  ...BLACKBOX_SOURCE,
  ...EXTRA_SOURCE_V2,
};

export class V2BlackboxAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'v2-blackbox',
      version: 2,
      label: 'Blackbox v2 (feed names + extras)',
      writeCsvSource: V2_BLACKBOX_SOURCE,
      writeJsonFields: [
        ...JSONL_FIELDS,
        ...Object.entries(EXTRA_SOURCE_V2).map(([key, [name, scale]]) => ({ key, name, scale })),
      ],
      csvSignature: ['time', 'pos.0', 'wheels.slipLong.2'],
    });
  }
}

export const v2BlackboxAdapter = new V2BlackboxAdapter();
export { SITE_CSV_SOURCE };
