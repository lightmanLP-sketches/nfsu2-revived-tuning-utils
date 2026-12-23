// Site session export CSV adapter: the canonical snake_case columns.
import { FormatAdapter } from './adapter';
import { SITE_CSV_SOURCE } from './site-csv';
import { JSONL_FIELDS } from './site-jsonl';

export class SiteCsvAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'site-csv',
      version: 7,
      label: 'Site session export CSV (snake_case)',
      writeCsvSource: SITE_CSV_SOURCE,
      writeJsonFields: JSONL_FIELDS,
      csvSignature: ['time_s', 'speed_mps', 'pos_x'],
    });
  }
}

export const siteCsvAdapter = new SiteCsvAdapter();
