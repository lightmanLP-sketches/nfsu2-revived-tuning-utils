// The name a take is shown under: the recorder names the file it would save
// (with its default extension), while the analyzer window shows the take itself,
// whose format is only chosen when it is saved.
export function takeTitle(name: string): string {
  return String(name || '').replace(/\.(csv|jsonl|zip)$/i, '');
}
