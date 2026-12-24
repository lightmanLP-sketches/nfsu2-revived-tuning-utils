// Blackbox v2: feed field names plus v2 extras.
import { defineDualFormat } from '../../FormatFactory';
import { V2_BLACKBOX_SOURCE } from './BlackboxV2SourceTable';
import { sourceTableToJsonFields } from '../../FieldMapping';

const fields = sourceTableToJsonFields(V2_BLACKBOX_SOURCE);
export const blackboxV2Format = defineDualFormat(
  { id: 'v2-blackbox', format: 'v2-blackbox', version: 2, label: 'Blackbox v2 (feed names + extras)', syntax: 'v2-blackbox' },
  { sourceTable: V2_BLACKBOX_SOURCE, writeSource: V2_BLACKBOX_SOURCE, csvSignature: ['time', 'pos.0', 'wheels.slipLong.2'], prefer: {} },
  { fields, writeFields: fields, jsonVersion: 2 },
);
