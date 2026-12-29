// One language's messages: English text in, translated text out, English again where there is no
// translation. A message can hold values ({0}, {1}…): "{0} laps" also translates "12 laps". Those
// are found by the longest word that stands in them, so a page of texts is looked up quickly.
const HAS_WORD = /\p{L}{2}/u;
const VALUE = /\{(\d+)\}/g;
const VALUE_AT_END = /^\{\d+\}\s+|\s*(?:\([^()]*\)|·?\s\{\d+\})$/;
/** between two sentences */
const SENTENCE_END = /(?<=[.!?]) (?=[\p{Lu}★▶])/u;
const MOST_REMEMBERED = 6000;
const DEEPEST_VALUE = 3;

interface Pattern {
  matcher: RegExp;
  /** which value each group of the matcher is */
  order: number[];
  translation: string;
  /** letters that have to be there; the most telling message is tried first */
  weight: number;
}

const wordsOf = (text: string): string[] => text.match(/[\p{L}']{2,}/gu) ?? [];
export const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();

export class Messages {
  private readonly exact = new Map<string, string>();
  /** texts the tools write in capitals only on screen */
  private readonly capitals = new Map<string, string>();
  private readonly patterns = new Map<string, Pattern[]>();
  private readonly known = new Map<string, string | null>();

  constructor(readonly messages: Readonly<Record<string, string>>, readonly language: string) {
    for (const [english, translation] of Object.entries(messages)) {
      if (!translation) continue;
      if (/\{\d+\}/.test(english)) this.addPattern(english, translation);
      else this.addExact(english, translation);
    }
    // a value or a unit at the end can be a part of the page of its own: "Tune planner {0}" is also "Tune planner"
    for (const [english, translation] of Object.entries(messages)) {
      const bare = english.replace(VALUE_AT_END, '');
      const bareTranslation = translation.replace(VALUE_AT_END, '');
      if (bare === english || bareTranslation === translation || /\{\d+\}/.test(bare + bareTranslation) || !HAS_WORD.test(bare)) continue;
      if (!this.exact.has(bare)) this.addExact(bare, bareTranslation);
    }
    for (const list of this.patterns.values()) list.sort((a, b) => b.weight - a.weight);
  }

  private addExact(english: string, translation: string): void {
    this.exact.set(english, translation);
    this.capitals.set(english.toUpperCase(), translation);
  }

  private addPattern(english: string, translation: string): void {
    const order: number[] = [];
    const source = english.split(VALUE).map((part, index) => {
      if (index % 2) { order.push(Number(part)); return '(.*?)'; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    const fixed = english.replace(VALUE, ' ');
    const word = wordsOf(fixed.replace(/<\/?\w+>/g, ' ')).sort((a, b) => b.length - a.length)[0];
    if (!word) return;
    const list = this.patterns.get(word) ?? [];
    list.push({ matcher: new RegExp(`^${source}$`, 's'), order, translation, weight: fixed.length });
    this.patterns.set(word, list);
  }

  /** The translation of a whole message, or null. */
  find(message: string, depth = 0): string | null {
    const known = this.known.get(message);
    if (known !== undefined) return known;
    const found = this.look(message, depth);
    if (this.known.size >= MOST_REMEMBERED) this.known.clear();
    this.known.set(message, found);
    return found;
  }

  private look(message: string, depth: number): string | null {
    const exact = this.exact.get(message);
    if (exact !== undefined) return exact;
    const candidates = new Set<Pattern>();
    for (const word of wordsOf(message)) this.patterns.get(word)?.forEach((pattern) => candidates.add(pattern));
    for (const pattern of [...candidates].sort((a, b) => b.weight - a.weight)) {
      const match = pattern.matcher.exec(message);
      if (!match) continue;
      const values: string[] = [];
      pattern.order.forEach((value, index) => { values[value] = match[index + 1]; });
      return pattern.translation.replace(VALUE, (_, value) => this.valueOf(values[Number(value)] ?? '', depth));
    }
    if (message === message.toUpperCase()) {
      const capitals = this.capitals.get(message);
      if (capitals !== undefined) return capitals.toLocaleUpperCase(this.language);
    }
    const told = message.split(SENTENCE_END);
    for (let taken = told.length - 1; taken > 0; taken--) {
      const start = this.find(told.slice(0, taken).join(' '), depth);
      const rest = start === null ? null : this.find(told.slice(taken).join(' '), depth);
      if (rest !== null) return start + ' ' + rest;
    }
    for (const separator of [' · ', ', ', ' + ']) {
      if (!message.includes(separator)) continue;
      const parts = message.split(separator);
      const found = parts.map((part) => (HAS_WORD.test(part) ? this.find(part, depth) : null));
      // a list of names and messages: what is a name stays
      const isTold = separator === ' · ' ? found.some((part) => part !== null) : found.every((part, index) => part !== null || !HAS_WORD.test(parts[index]));
      if (isTold) return parts.map((part, index) => found[index] ?? part).join(separator);
    }
    // "Hard hit at 1.96 km: Lap 3": what it is about, and a name
    const colon = message.indexOf(': ');
    if (colon > 0) {
      const about = this.find(message.slice(0, colon), depth);
      if (about !== null) return about + ': ' + this.valueOf(message.slice(colon + 2), depth);
    }
    // signs around a message: "★ Best lap", "Setup differences (3)"
    const core = message.replace(/^[^\p{L}<{]+|[^\p{L}>}.!?…)]+$/gu, '');
    if (core && core !== message && HAS_WORD.test(core)) {
      const inner = this.find(core, depth);
      if (inner !== null) return message.replace(core, () => inner);
    }
    return null;
  }

  private valueOf(value: string, depth: number): string {
    return depth < DEEPEST_VALUE && HAS_WORD.test(value) ? this.translate(value, depth + 1) : value;
  }

  /** Any text, with the space around it kept; what has no translation comes back as it is. */
  translate(text: string, depth = 0): string {
    if (!HAS_WORD.test(text)) return text;
    const found = this.find(tidy(text), depth);
    if (found === null) return text;
    return (/^\s/.test(text) ? ' ' : '') + found + (/\s$/.test(text) ? ' ' : '');
  }
}
