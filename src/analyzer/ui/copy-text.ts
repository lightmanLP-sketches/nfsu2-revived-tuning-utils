// Copies a text, or saves it as a file where the browser will not copy.
import { say } from '@nfsu2/common/i18n/Translator';

type CopyDeps = {
  toast: (text: string) => void;
  saveFile: (filename: string, blob: Blob) => Promise<unknown>;
  stampName: (what: string, ext: string) => string;
};

export async function copyOrSave(content: string, what: string, deps: CopyDeps): Promise<void> {
  const text = say(content);
  if (!content) return deps.toast('Nothing to copy yet.');
  try {
    await navigator.clipboard.writeText(text);
    deps.toast('Copied the ' + what + '. Paste it anywhere.');
  } catch {
    await deps.saveFile(deps.stampName(what.replace(/\s+/g, '-'), 'txt'), new Blob([text], { type: 'text/plain' }));
    deps.toast('The browser would not copy, so it was saved as a text file instead.');
  }
}
