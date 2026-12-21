// v1-blackbox: the first recorded Blackbox shape, feed field names only.
import { FormatAdapter } from './adapter';
import { BLACKBOX_SOURCE } from './v1-blackbox';
import { JSONL_FIELDS } from './site-jsonl';

export class V1BlackboxAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'v1-blackbox',
      version: 1,
      label: 'Blackbox v1 (legacy feed names)',
      writeCsvSource: BLACKBOX_SOURCE,
      writeJsonFields: JSONL_FIELDS,
      csvSignature: ['time', 'pos.0'],
    });
  }
}

export const v1BlackboxAdapter = new V1BlackboxAdapter();
export { BLACKBOX_SOURCE };
