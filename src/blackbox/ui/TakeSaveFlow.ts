// One save path for every recorded take: the panel's Save button and each
// best-lap Save go through the same lazy providers, so the Save dialog opens
// before any CSV/JSONL/ZIP work starts and the heavy build stays cooperative.
import { CooperativeWork, blackboxV4JsonlAdapter, writeZipAsync } from '@nfsu2/common/telemetry/compat/index';
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { SaveTakeOptions } from '@nfsu2/common/io/BrowserDownload';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';
import { buildRecorderCsvAsync } from '../recorder/RecorderCsv';
import { RECORDER_FORMAT } from '../recorder/RecorderFields';
import { buildRecorderTelemetryTakeAsync } from '../recorder/RecorderTelemetry';
import type { RecorderTake } from '../recorder/RecorderTake';

export type TakeSaveFormat = 'csv' | 'zip' | 'jsonl';

export interface TakeSaveActions {
  downloadCsv(text: string, fileName: string): void;
  downloadZip?(bytes: Uint8Array, fileName: string): void;
  downloadJsonl?(text: string, fileName: string): void;
  saveTakeFile?(options: SaveTakeOptions): Promise<boolean | void> | boolean | void;
}

export interface TakeSaveOptions {
  /** Ask through the host Save dialog first when the host has one (default true). */
  ask?: boolean;
}

export class TakeSaveFlow {
  constructor(private readonly actions: TakeSaveActions) {}

  async save(
    take: RecorderTake | null,
    baseName: string,
    format: TakeSaveFormat,
    options: TakeSaveOptions = {},
  ): Promise<boolean> {
    if (!take) return false;
    const startedAt = performance.now();
    const work = new CooperativeWork();
    let csvText: string | null = null;
    let loadedTake: Promise<TelemetryTake> | null = null;

    const loadCsv = async (): Promise<string> => {
      if (csvText !== null) return csvText;
      const build = (): Promise<string> => buildRecorderCsvAsync(take, work);
      csvText = await (__PROFILE__ ? profiler.timeAsync('save.csv', build) : build());
      return csvText;
    };
    const loadTake = (): Promise<TelemetryTake> => {
      if (loadedTake) return loadedTake;
      const build = (): Promise<TelemetryTake> => buildRecorderTelemetryTakeAsync(take, 'take.csv', work);
      loadedTake = __PROFILE__ ? profiler.timeAsync('save.prepare', build) : build();
      return loadedTake;
    };
    const zip = async (): Promise<Uint8Array> => {
      const canonical = await loadTake();
      const build = (): Promise<Uint8Array> => writeZipAsync(canonical, RECORDER_FORMAT.version, work);
      return __PROFILE__ ? profiler.timeAsync('save.zip', build) : build();
    };
    const jsonl = async (): Promise<string> => {
      const canonical = await loadTake();
      const build = (): Promise<string> => blackboxV4JsonlAdapter.writeAsync(canonical, 'jsonl', work);
      return __PROFILE__ ? profiler.timeAsync('save.jsonl', build) : build();
    };
    const csv = (): Promise<string> => loadCsv();

    try {
      if ((options.ask !== false) && this.actions.saveTakeFile) {
        const deliver = (): Promise<boolean | void> => Promise.resolve(this.actions.saveTakeFile!({
          baseName,
          format,
          csv,
          jsonl,
          zip,
        }));
        const result = await (__PROFILE__ ? profiler.timeAsync('save.deliver', deliver) : deliver());
        return result !== false;
      }
      if (format === 'zip') {
        if (this.actions.downloadZip) this.actions.downloadZip(await zip(), baseName + '.zip');
        else this.actions.downloadCsv(await csv(), baseName + '.csv');
      } else if (format === 'jsonl') {
        if (this.actions.downloadJsonl) this.actions.downloadJsonl(await jsonl(), baseName + '.jsonl');
        else this.actions.downloadCsv(await csv(), baseName + '.csv');
      } else {
        this.actions.downloadCsv(await csv(), baseName + '.csv');
      }
      return true;
    } finally {
      if (__PROFILE__) profiler.record('save.total', performance.now() - startedAt);
    }
  }
}
