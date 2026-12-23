// Site signed race sheet, JSON v1 (`schemaVersion: 1`).
// Fields are locked by context/formats/site-race-sheet-json-v1.md.
import { FormatDescriptor } from '../../../../FormatDescriptor';
import { raceSheetRecord } from '../../schema/RaceSheetSchema';

export const RACE_SHEET_JSON_V1_FIELDS = [
  'schemaVersion',
  'sheetId',
  'game',
  'source',
  'rev',
  'timestampUtc',
  'track',
  'mode',
  'laps',
  'reverse',
  'ranked',
  'evenCars',
  'heat',
  'heats',
  'results',
  'sig',
  'results.place',
  'results.name',
  'results.car',
  'results.totalMs',
  'results.bestLapMs',
  'results.gapMs',
  'results.points',
  'results.status',
  'sig.alg',
  'sig.keyId',
  'sig.value',
] as const;

export class SiteRaceSheetJsonV1Format extends FormatDescriptor {
  readonly id = 'site-race-sheet-json-v1';
  readonly format = 'site-race-sheet-json';
  readonly version = 1;
  readonly label = 'Site signed race sheet JSON v1';
  readonly syntax = 'site-race-sheet-json-v1';
  readonly fields = RACE_SHEET_JSON_V1_FIELDS;

  /** A schemaVersion other than 1 is a newer sheet and must not be read as v1. */
  accepts(document: unknown): boolean {
    const sheet = raceSheetRecord(document);
    if (sheet.schemaVersion !== undefined && sheet.schemaVersion !== 1) return false;
    return typeof sheet.sheetId === 'string' && Array.isArray(sheet.results);
  }
}

export const siteRaceSheetJsonV1Format = new SiteRaceSheetJsonV1Format();
