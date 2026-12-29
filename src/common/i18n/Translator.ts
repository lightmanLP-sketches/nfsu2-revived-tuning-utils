// The language the tools speak now. The tools write English everywhere: texts are looked up by
// their headings, compared, stored and sent on, and all of that stays as it is. They are translated
// on their way to the reader only: page (PageTranslator), canvas and PDF (canvas.ts), dialogs.
import { ENGLISH } from './languages';
import { Messages } from './Messages';

export type LoadMessages = (language: string) => Promise<Record<string, string>>;

export class Translator {
  private messages: Messages | null = null;
  private wanted = ENGLISH;
  private readonly listeners: Array<() => void> = [];

  get language(): string {
    return this.messages?.language ?? ENGLISH;
  }

  /** null while the tools speak English */
  get current(): Messages | null {
    return this.messages;
  }

  /** Returns how to stop listening. */
  onChange(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      const place = this.listeners.indexOf(listener);
      if (place >= 0) this.listeners.splice(place, 1);
    };
  }

  /** English if the language's messages cannot be had. */
  async use(language: string, load: LoadMessages): Promise<void> {
    this.wanted = language;
    if (language === this.language) return;
    let messages: Messages | null = null;
    if (language !== ENGLISH) {
      try { messages = new Messages(await load(language), language); } catch { /* English */ }
      if (this.wanted !== language) return;
    }
    if (messages === this.messages) return;
    this.messages = messages;
    [...this.listeners].forEach((listener) => listener());
  }

  text(english: string): string {
    return this.messages?.translate(english) ?? english;
  }
}

export const translator = new Translator();

/** For text that leaves the tools other than through the page or a canvas: dialogs, share texts. */
export const say = (english: string): string => english.split('\n').map((line) => translator.text(line)).join('\n');

/** How dates are written: the language of the tools; in English the browser's own way (day or month first, 12 or 24 hours). */
export const dateLanguage = (): string | undefined => translator.current?.language;
