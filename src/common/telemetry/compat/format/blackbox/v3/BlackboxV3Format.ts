// Blackbox v3: site snake_case names plus our extras in the same style.
import { defineDualFormat } from '../../FormatFactory';
import { V3_BLACKBOX_SOURCE } from './BlackboxV3SourceTable';
import { sourceTableToJsonFields } from '../../FieldMapping';

const fields = sourceTableToJsonFields(V3_BLACKBOX_SOURCE);
export const blackboxV3Format = defineDualFormat(
  { id: 'v3-blackbox', format: 'v3-blackbox', version: 3, label: 'Blackbox v3 (site snake names + extras)', syntax: 'v3-blackbox' },
  {
    sourceTable: V3_BLACKBOX_SOURCE,
    writeSource: V3_BLACKBOX_SOURCE,
    csvSignature: ['time_s', 'speed_mps', 'pos_x'],
    prefer: { speed_mps: ['speed_mps', 'speed'], time_s: ['time_s', 'time'] },
  },
  { fields, writeFields: fields, jsonVersion: 3 },
);
