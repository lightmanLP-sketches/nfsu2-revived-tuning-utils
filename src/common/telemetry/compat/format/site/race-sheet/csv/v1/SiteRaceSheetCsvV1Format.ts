// Site signed race sheet, CSV v1: the 19-column RFC-4180 export.
// Fields are locked by context/formats/site-race-sheet-csv-v1.md.
import { FormatDescriptor } from '../../../../FormatDescriptor';

export const RACE_SHEET_CSV_V1_COLUMNS = [
  'sheetId',
  'timestampUtc',
  'game',
  'source',
  'rev',
  'track',
  'mode',
  'laps',
  'evenCars',
  'place',
  'name',
  'car',
  'totalMs',
  'bestLapMs',
  'gapMs',
  'points',
  'status',
  'sigKeyId',
  'sig',
] as const;

const COLUMN_SET = new Set<string>(RACE_SHEET_CSV_V1_COLUMNS);

export class SiteRaceSheetCsvV1Format extends FormatDescriptor {
  readonly id = 'site-race-sheet-csv-v1';
  readonly format = 'site-race-sheet-csv';
  readonly version = 1;
  readonly label = 'Site signed race sheet CSV v1';
  readonly syntax = 'site-race-sheet-csv-v1';
  readonly columns = RACE_SHEET_CSV_V1_COLUMNS;

  /** The v1 header is exactly these 19 columns, in any order. */
  accepts(header: string[]): boolean {
    if (header.length !== RACE_SHEET_CSV_V1_COLUMNS.length) return false;
    const seen = new Set<string>();
    for (const column of header) {
      if (!COLUMN_SET.has(column) || seen.has(column)) return false;
      seen.add(column);
    }
    return seen.size === COLUMN_SET.size;
  }
}

export const siteRaceSheetCsvV1Format = new SiteRaceSheetCsvV1Format();
