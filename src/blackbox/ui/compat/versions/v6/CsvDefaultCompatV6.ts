import type { RecorderOptionsMigration, SavedRecorderOptions } from '../../RecorderOptionsMigration';

/**
 * Up to version 5 CSV was the default and was saved with everything else,
 * chosen or not: those panels move to the compressed default once, and a CSV
 * picked after that stays.
 */
export class CsvDefaultCompatV6 implements RecorderOptionsMigration {
  readonly version = 6;
  readonly name = 'old CSV default to compressed';

  apply(options: SavedRecorderOptions): boolean {
    if (options.saveFormat !== 'csv') return false;
    delete options.saveFormat;
    return true;
  }
}

export const csvDefaultCompatV6 = new CsvDefaultCompatV6();
