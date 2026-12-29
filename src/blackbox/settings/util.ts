// Small pure helpers the settings modules share: escaping, key/time labels,
// sizes, file download, JSON picker and the recorder toast.
import { dateLanguage } from '@nfsu2/common/i18n/Translator';

export function escapeHtml(text: unknown): string {
  return String(text).replace(/[<>&"]/g, (char) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;',
  }[char] as string));
}

/** "KeyY" -> "Y", "Digit5" -> "5", "" -> "off". */
export function keyName(code: unknown): string {
  return code ? String(code).replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ') : 'off';
}

/** 83.456 -> "1:23.46". */
export function lapClock(time: unknown): string {
  if (!(Number(time) > 0)) return '–';
  const centiseconds = Math.round(Number(time) * 100);
  return `${Math.floor(centiseconds / 6000)}:${((centiseconds % 6000) / 100).toFixed(2).padStart(5, '0')}`;
}

export function sizeText(bytes: number): string {
  return bytes > 1048576
    ? (bytes / 1048576).toFixed(1) + ' MB'
    : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function when(timestamp: unknown): string {
  return timestamp
    ? new Date(timestamp as number).toLocaleString(dateLanguage(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '';
}

/** A short message in the recorder's toast (ui/options.ts provides it). */
export function say(text: string): void {
  if ((window as any).SLPTuningUtils_NFSU2Say) (window as any).SLPTuningUtils_NFSU2Say(text);
}

/** Saves text as a file with the given name. */
export function download(name: string, text: string, type: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  (document.body || document.documentElement).appendChild(link);
  link.click();
  setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 2000);
}

/** Opens a picker for a .json file and hands the chosen file to use. */
export function pickJson(use: (file: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.addEventListener('change', () => {
    if (input.files && input.files[0]) use(input.files[0]);
  });
  input.click();
}
