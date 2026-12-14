// The sandbox cannot download a file or open a prompt: it stages one file per
// widget, which the player exports from the Widgets panel with a click.
export function installWidgetHost(): void {
  const api = (window as any).nfsu2Widget;
  if (!api || typeof api.exportFile !== 'function') return;
  // The analyzer keeps its takes in IndexedDB, which a widget's opaque origin
  // does not have. Nothing is lost: a widget session is one take at a time.
  (window as any).NFSU2_NO_STORE = true;
  // window.prompt is blocked in the sandbox, so the suggested name is used.
  (window as any).NFSU2AskFileName = (suggested: string) => suggested;
  const MIME: Record<string, string> = {
    csv: 'text/csv',
    txt: 'text/plain',
    json: 'application/json',
    jsonl: 'application/x-ndjson',
    png: 'image/png',
  };
  const MAX_BYTES = 16 * 1024 * 1024;
  function stage(fileName: string, mime: string, data: any): boolean {
    const size = typeof data === 'string' ? data.length : data.byteLength;
    if (size > MAX_BYTES) {
      console.warn('[nfsu2-blackbox] ' + fileName + ' is over the 16 MB the sandbox can export');
      return false;
    }
    api.exportFile(fileName, fileName, mime, data);
    return true;
  }
  (window as any).NFSU2DeliverCsv = (text: string, fileName: string) => stage(fileName, 'text/csv', text);
  (window as any).NFSU2SaveFile = async (fileName: string, blob: Blob) => {
    const ext = String(fileName).slice(String(fileName).lastIndexOf('.') + 1).toLowerCase();
    const mime = MIME[ext];
    if (!mime) {
      console.warn('[nfsu2-blackbox] the sandbox only exports ' + Object.keys(MIME).join('/'));
      return;
    }
    stage(fileName, mime, new Uint8Array(await blob.arrayBuffer()));
  };
}
