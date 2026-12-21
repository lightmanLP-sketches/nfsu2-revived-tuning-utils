// The sandbox cannot download a file or open a prompt: it stages one file per
// widget, which the player exports from the Widgets panel with a click.
const MIME_TYPES: Record<string, string> = {
  csv: 'text/csv',
  txt: 'text/plain',
  json: 'application/json',
  jsonl: 'application/x-ndjson',
  png: 'image/png',
  zip: 'application/zip',
};
const MAX_EXPORT_BYTES = 16 * 1024 * 1024;

export class WidgetHost {
  private readonly api: any;

  constructor(api: any) {
    this.api = api;
  }

  private stage(fileName: string, mime: string, data: string | Uint8Array): boolean {
    const size = typeof data === 'string' ? data.length : data.byteLength;
    if (size > MAX_EXPORT_BYTES) {
      console.warn('[nfsu2-blackbox] ' + fileName + ' is over the 16 MB the sandbox can export');
      return false;
    }
    this.api.exportFile(fileName, fileName, mime, data);
    return true;
  }

  install(): void {
    // The analyzer keeps its takes in IndexedDB, which a widget's opaque origin
    // does not have. Nothing is lost: a widget session is one take at a time.
    (window as any).SLPTuningUtils_NFSU2_NO_STORE = true;
    // window.prompt is blocked in the sandbox, so the suggested name is used.
    (window as any).SLPTuningUtils_NFSU2AskFileName = (suggested: string) => suggested;
    (window as any).SLPTuningUtils_NFSU2DeliverCsv = (text: string, fileName: string) =>
      this.stage(fileName, 'text/csv', text);
    (window as any).SLPTuningUtils_NFSU2DeliverFile = (bytes: Uint8Array, fileName: string) =>
      this.stage(fileName, 'application/zip', bytes);
    (window as any).SLPTuningUtils_NFSU2DeliverJsonl = (text: string, fileName: string) =>
      this.stage(fileName, 'application/x-ndjson', text);
    (window as any).SLPTuningUtils_NFSU2SaveFile = async (fileName: string, blob: Blob) => {
      const extension = String(fileName).slice(String(fileName).lastIndexOf('.') + 1).toLowerCase();
      const mime = MIME_TYPES[extension];
      if (!mime) {
        console.warn('[nfsu2-blackbox] the sandbox only exports ' + Object.keys(MIME_TYPES).join('/'));
        return;
      }
      this.stage(fileName, mime, new Uint8Array(await blob.arrayBuffer()));
    };
  }
}

export function installWidgetHost(): void {
  const api = (window as any).nfsu2Widget;
  if (!api || typeof api.exportFile !== 'function') return;
  new WidgetHost(api).install();
}
