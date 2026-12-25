// Recorder options compat: old saved options shapes are brought to the current
// shape by versioned migrations. The UI options module owns the storage; it only
// asks this compat boundary to read/convert/prune old options.
import type { RecorderOptionsMigration, SavedRecorderOptions } from './RecorderOptionsMigration';
import { buttonsBareCompatV4 } from './versions/v4/ButtonsBareCompatV4';
import { buttonsAutoBareCompatV5 } from './versions/v5/ButtonsAutoBareCompatV5';
import { csvDefaultCompatV6 } from './versions/v6/CsvDefaultCompatV6';

export const RECORDER_OPTIONS_COMPAT = {
  id: 'recorder-options',
  version: 6,
} as const;

const SAVE_FORMATS = new Set(['csv', 'zip', 'jsonl']);

export interface RecorderOptionsCompatResult {
  options: SavedRecorderOptions;
  changed: boolean;
}

function validateCurrentOptions(options: SavedRecorderOptions): boolean {
  if (options.saveFormat === undefined || SAVE_FORMATS.has(options.saveFormat as string)) return false;
  delete options.saveFormat;
  return true;
}

export class RecorderOptionsCompatPipeline {
  constructor(private readonly migrations: readonly RecorderOptionsMigration[]) {}

  migrate(saved: unknown): RecorderOptionsCompatResult | null {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
    const options: SavedRecorderOptions = { ...(saved as SavedRecorderOptions) };
    const savedVersion = typeof options.v === 'number' && Number.isFinite(options.v) ? options.v : 0;
    let changed = false;
    for (const migration of [...this.migrations].sort((a, b) => a.version - b.version)) {
      if (migration.version <= savedVersion) continue;
      if (migration.apply(options)) changed = true;
    }
    if (validateCurrentOptions(options)) changed = true;
    if (options.v !== RECORDER_OPTIONS_COMPAT.version) {
      options.v = RECORDER_OPTIONS_COMPAT.version;
      changed = true;
    }
    return { options, changed };
  }
}

export const recorderOptionsCompat = new RecorderOptionsCompatPipeline([
  buttonsBareCompatV4,
  buttonsAutoBareCompatV5,
  csvDefaultCompatV6,
]);
