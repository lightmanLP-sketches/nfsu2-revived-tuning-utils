// Copies a text, or saves it as a file where the browser will not copy.
type CopyDeps = {
  toast: (text: string) => void;
  saveFile: (filename: string, blob: Blob) => Promise<unknown>;
  stampName: (what: string, ext: string) => string;
};

export async function copyOrSave(content: string, what: string, deps: CopyDeps): Promise<void> {
  if (!content) return deps.toast('Nothing to copy yet.');
  try {
    await navigator.clipboard.writeText(content);
    deps.toast('Copied the ' + what + '. Paste it anywhere.');
  } catch {
    await deps.saveFile(deps.stampName(what.replace(/\s+/g, '-'), 'txt'), new Blob([content], { type: 'text/plain' }));
    deps.toast('The browser would not copy, so it was saved as a text file instead.');
  }
}
