// Delivering a file: the host hook the widget sandbox provides, the assistant's
// downloads handle when the page runs inside Claude, and a plain anchor otherwise.
import { dialogs } from '@nfsu2/common/i18n/dialogs';

export interface SaveHost {
  askFileName: (suggested: string) => string | null | Promise<string | null>;
  saveFile: (filename: string, blob: Blob) => Promise<unknown>;
  stampName: (what: string, ext: string) => string;
}

interface HostGlobals {
  SLPTuningUtils_NFSU2AskFileName?: (suggested: string) => string | null;
  SLPTuningUtils_NFSU2SaveFile?: (filename: string, blob: Blob) => Promise<unknown>;
  claude?: { use: (name: string) => Promise<{ save: (file: { filename: string; data: Blob }) => Promise<void> } | null> };
}

type SaveHostDeps = { document: Document; msg: (text: string) => void };

export function createSaveHost(deps: SaveHostDeps): SaveHost {
  const { document, msg } = deps;
  let dl: { save: (file: { filename: string; data: Blob }) => Promise<void> } | null = null;
  // A host without downloads (the in-app widget sandbox stages files instead, and
  // cannot open a prompt) can answer the file name and take the file over.
  function askFileName(suggested: string): string | null {
    // host hooks the widget sandbox injects; not part of lib.dom
    const host = (globalThis as unknown as HostGlobals).SLPTuningUtils_NFSU2AskFileName;
    return typeof host === 'function' ? host(suggested) : dialogs.prompt('Enter a file name:', suggested);
  }
  async function saveFile(filename: string, blob: Blob): Promise<unknown> {
    const w = globalThis as unknown as HostGlobals;
    const host = w.SLPTuningUtils_NFSU2SaveFile;
    if (typeof host === 'function') return host(filename, blob);
    try {
      if (w.claude && w.claude.use) {
        dl = dl || (await w.claude.use('downloads'));
        if (!dl) {
          msg('This view cannot save files. Use the offline copy for that.');
          return;
        }
        await dl.save({ filename, data: blob });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          URL.revokeObjectURL(a.href);
          a.remove();
        }, 8000);
      }
      msg('Saved ' + filename);
    } catch (error) {
      const e = error as { code?: string; message?: string };
      if (e && e.code !== 'declined') msg('Could not save the file: ' + (e.message || String(error)));
    }
  }
  const stampName = (what: string, ext: string): string => 'blackbox-' + what + '-' + new Date().toISOString().slice(0, 10) + '.' + ext;

  return { askFileName, saveFile, stampName };
}
