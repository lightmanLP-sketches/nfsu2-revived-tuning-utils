// Site `rig-telemetry` JSONL adapter: JSON header line plus snake_case samples.
import { FormatAdapter } from './adapter';
import { SITE_CSV_SOURCE } from './site-csv';
import { JSONL_FIELDS } from './site-jsonl';

export class SiteJsonlAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'site-jsonl',
      version: 7,
      label: 'Site rig-telemetry JSONL',
      writeCsvSource: SITE_CSV_SOURCE,
      writeJsonFields: JSONL_FIELDS,
      csvSignature: ['time', 'speed', 'pos'],
    });
  }
}

export const siteJsonlAdapter = new SiteJsonlAdapter();
