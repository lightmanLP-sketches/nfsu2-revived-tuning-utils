// Saves a text or binary file through the browser's download link (and, when
// available, the native save dialog). Used by targets that run on a web page.
import { dialogs } from '@nfsu2/common/i18n/dialogs';

interface FilePickerHandle {
  name?: string;
  createWritable(): Promise<{
    write(data: Blob): Promise<void>;
    close(): Promise<void>;
  }>;
}

type SaveFilePicker = (options: unknown) => Promise<FilePickerHandle>;

interface PickerScope {
  showSaveFilePicker?: SaveFilePicker;
  unsafeWindow?: PickerScope;
  wrappedJSObject?: PickerScope;
}

declare const unsafeWindow: PickerScope | undefined;

/** The browser's own Save window (Chrome, Edge), where the player types the name; Firefox has none. */
const saveDialog = (): SaveFilePicker | null => {
  const sandbox = globalThis as unknown as PickerScope;
  if (__TARGET__ !== 'userscript') {
    const picker = sandbox.showSaveFilePicker;
    return typeof picker === 'function' ? picker.bind(sandbox) as SaveFilePicker : null;
  }
  // Userscript managers with GM grants run in a sandbox: its own
  // showSaveFilePicker (Chrome Tampermonkey exposes one) throws "Illegal
  // invocation", while the page window behind unsafeWindow (or
  // wrappedJSObject in older Firefox managers) is the working one. Try the
  // page window first so a broken sandbox wrapper cannot hide it.
  const roots: PickerScope[] = [];
  const pageRoots: PickerScope[] = [];
  const pageUnsafe = typeof unsafeWindow !== 'undefined' ? unsafeWindow : sandbox.unsafeWindow;
  for (const page of [pageUnsafe, sandbox.wrappedJSObject]) {
    if (page && typeof page === 'object') pageRoots.push(page);
  }
  // When the script has a page window, only trust pickers found there: a
  // manager's sandbox wrapper can exist yet throw Illegal invocation, which
  // used to make the Save window appear only after the take was generated.
  // If the page has none, there is no working native picker.
  roots.push(...(pageRoots.length ? pageRoots : [sandbox]));
  const visited = new Set<PickerScope>();
  while (roots.length) {
    const scope = roots.shift()!;
    if (visited.has(scope)) continue;
    visited.add(scope);
    const picker = scope.showSaveFilePicker;
    if (typeof picker === 'function') return picker.bind(scope) as SaveFilePicker;
    for (const next of [scope.unsafeWindow, scope.wrappedJSObject]) {
      if (next && typeof next === 'object') roots.push(next);
    }
  }
  return null;
};
export const hasSaveDialog = (): boolean => saveDialog() !== null;

/** The name to save under: asked for only where the browser does not ask by itself. */
export const askTakeName = (suggested: string): string | null =>
  hasSaveDialog() ? suggested : dialogs.prompt('Enter a file name:', suggested);

export interface SaveTakeOptions {
  baseName: string;
  format: 'csv' | 'zip' | 'jsonl';
  /** CSV text or a lazy provider so ZIP/JSONL saves never build the CSV first. */
  csv: string | (() => string | Promise<string>);
  jsonl: () => string | Promise<string>;
  zip: () => Uint8Array | Promise<Uint8Array>;
}
export class BrowserDownload {
  saveText(text: string, fileName: string, mime = 'text/plain;charset=utf-8'): void {
    this.saveBlob(new Blob([text], { type: mime }), fileName);
  }

  saveBytes(bytes: Uint8Array, fileName: string, mime = 'application/octet-stream'): void {
    this.saveBlob(new Blob([bytes as BlobPart], { type: mime }), fileName);
  }

  saveBlob(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    (document.body || document.documentElement).appendChild(link);
    link.click();
    setTimeout(() => {
      link.remove();
      URL.revokeObjectURL(url);
    }, 2000);
  }

  /**
   * Save a take: when the browser exposes showSaveFilePicker (Chrome/Edge), open
   * the native Save dialog with CSV and ZIP filters so Windows lets the player
   * pick the format; otherwise download using the configured default format.
   */
  async saveTake(options: SaveTakeOptions): Promise<boolean> {
    const csvText = async (): Promise<string> => (typeof options.csv === 'function' ? await options.csv() : options.csv);
    const picker = saveDialog();
    const defaultExt = options.format === 'zip' ? '.zip' : options.format === 'jsonl' ? '.jsonl' : '.csv';
    if (picker) {
      try {
        const handle = await picker({
          suggestedName: options.baseName + defaultExt,
          types: [
            { description: 'Compressed telemetry (ZIP + Parquet)', accept: { 'application/zip': ['.zip'] } },
            { description: 'CSV telemetry', accept: { 'text/csv': ['.csv'] } },
            { description: 'JSONL telemetry', accept: { 'application/x-ndjson': ['.jsonl'] } },
          ],
        });
        const name = String(handle.name || options.baseName + defaultExt);
        const isZip = /\.zip$/i.test(name);
        const isJsonl = /\.jsonl$/i.test(name);
        const blob = isZip
          ? new Blob([await options.zip() as BlobPart], { type: 'application/zip' })
          : isJsonl
            ? new Blob([await options.jsonl()], { type: 'application/x-ndjson;charset=utf-8' })
            : new Blob([await csvText()], { type: 'text/csv;charset=utf-8' });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return true;
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return false;
        // Native picker blocked or unavailable here: fall back to a download.
      }
    }
    if (options.format === 'zip') this.saveBytes(await options.zip(), options.baseName + '.zip', 'application/zip');
    else if (options.format === 'jsonl') this.saveText(await options.jsonl(), options.baseName + '.jsonl', 'application/x-ndjson;charset=utf-8');
    else this.saveText(await csvText(), options.baseName + '.csv', 'text/csv;charset=utf-8');
    return true;
  }
}
