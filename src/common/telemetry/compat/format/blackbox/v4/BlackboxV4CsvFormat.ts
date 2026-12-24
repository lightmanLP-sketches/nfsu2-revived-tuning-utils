// Blackbox v4 CSV: locked v4 CSV fields (legacy feed names plus v4 race and
// sector extras).
import { defineCsvFormat } from '../../FormatFactory';
import { V4_BLACKBOX_SOURCE } from './BlackboxV4SourceTable';

export const blackboxV4CsvFormat = defineCsvFormat({
  id: 'v4-blackbox',
  format: 'v4-blackbox',
  version: 4,
  label: 'Blackbox v4 CSV (feed names + race/sector extras)',
  syntax: 'v4-blackbox',
  sourceTable: V4_BLACKBOX_SOURCE,
  writeSource: V4_BLACKBOX_SOURCE,
  csvSignature: ['time_s', 'speed_mps', 'pos_x'],
  prefer: { speed_mps: ['speed_mps', 'speed'], time_s: ['time_s', 'time'] },
});
