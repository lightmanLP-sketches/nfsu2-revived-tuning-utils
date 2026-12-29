// One language's messages: English text in, translated text out, English again where there is no
// translation. A message can hold values ({0}, {1}…): "{0} laps" also translates "12 laps". Those
// are found by the longest word that stands in them, so a page of texts is looked up quickly.
const HAS_WORD = /\p{L}{2}/u;
const VALUE = /\{(\d+)\}/g;
/** where a value or a unit can be taken off a message */
const VALUE_AT = [/^\{\d+\}\s+/, /\s*(?:\([^()]*\)|·?\s\{\d+\})$/];
/** between two sentences */
const SENTENCE_END = /(?<=[.!?]) (?=[\p{Lu}★▶])/u;
/** what a list can have between its parts */
const LIST_SEPARATORS = [' · ', '; ', ', ', ' + '];
/** "laps compared": more than a name, so it should have had a translation */
const PROSE = /(?:^|[\s(])[a-z][a-z']+ [a-z][a-z']/;
const FULL_STOPS: Readonly<Record<string, string>> = { ja: '。', 'zh-Hant': '。', th: '' };
/** "1st of 4" */
const ORDINAL = /^(\d+)(?:st|nd|rd|th)$/;
/** where a place in a race is written "1."; the others write the number alone */
const DOTTED_PLACES = ['cs', 'da', 'de', 'pl', 'sk'];
const MOST_REMEMBERED = 6000;
const DEEPEST_VALUE = 3;

/** A translated text, and how many letters of it are still English: names, or what nobody translated. */
interface Told {
  text: string;
  untold: number;
  prose: number;
  /** a value took in whole parts of a list, so the words of the message stand around too much */
  isLoose?: boolean;
}

interface Pattern {
  /** the first values as short as they can be, and as long: "{0} {1} front" of "sway bar 10.00 front" */
  matchers: [RegExp, RegExp];
  /** which value each group of the matcher is */
  order: number[];
  translation: string;
  /** the message is a list itself */
  isList: boolean;
  /** letters that have to be there; the most telling message is tried first */
  weight: number;
}

const wordsOf = (text: string): string[] => text.match(/[\p{L}']{2,}/gu) ?? [];
/** of words: the L of "L1" or the s of "2.1 s" is no text that could have been translated */
const lettersOf = (text: string): number => wordsOf(text).join('').length;
/** a name, a number, or what has no translation */
const asItIs = (text: string): Told => {
  const untold = HAS_WORD.test(text) ? lettersOf(text) : 0;
  return { text, untold, prose: PROSE.test(text) ? untold : 0 };
};
/** Between the parts of a list, but not inside a lap's name: "My take · L1". */
const LIST_DOT = / · (?!L\d+(?!\w))/;
/** The parts of a list. What stands in brackets is not cut: "Fastest lap 1:02.30 (My take · L1)". */
const partsOf = (text: string, separator: string): string[] => text.split(separator === ' · ' ? LIST_DOT : separator).reduce<string[]>((parts, part) => {
  const last = parts.at(-1);
  const isOpen = last !== undefined && last.split('(').length > last.split(')').length;
  if (isOpen) parts[parts.length - 1] = last + separator + part;
  else parts.push(part);
  return parts;
}, []);
const sumOf = (parts: Told[]): Omit<Told, 'text'> => ({
  untold: parts.reduce((sum, part) => sum + part.untold, 0),
  prose: parts.reduce((sum, part) => sum + part.prose, 0),
});
const isBetter = (way: Told, best: Told): boolean =>
  (way.prose - best.prose || way.untold - best.untold || Number(way.isLoose ?? false) - Number(best.isLoose ?? false)) < 0;
export const tidy = (text: string): string => text.replace(/\s+/g, ' ').trim();

export class Messages {
  private readonly exact = new Map<string, string>();
  /** texts the tools write in capitals only on screen */
  private readonly capitals = new Map<string, string>();
  private readonly patterns = new Map<string, Pattern[]>();
  private readonly known = new Map<string, Told | null>();

  constructor(readonly messages: Readonly<Record<string, string>>, readonly language: string) {
    for (const [english, translation] of Object.entries(messages)) {
      if (!translation) continue;
      if (/\{\d+\}/.test(english)) {
        // the same in both languages: it would only keep another message from being found
        if (translation !== english) this.addPattern(english, translation);
      } else this.addExact(english, translation);
    }
    // a value or a unit at the end can be a part of the page of its own: "Tune planner {0}" is also "Tune planner"
    for (const [english, translation] of Object.entries(messages)) {
      for (const value of VALUE_AT) {
        const bare = english.replace(value, '');
        const bareTranslation = translation.replace(value, '');
        // at the same end in both, or a word that needs the value stays without it: "{0} speed", "Speed of {0}"
        if (bare === english || bareTranslation === translation || /\{\d+\}/.test(bare + bareTranslation) || !HAS_WORD.test(bare)) continue;
        if (!this.exact.has(bare)) this.addExact(bare, bareTranslation);
      }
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
    list.push({ matchers: [new RegExp(`^${source}$`, 's'), new RegExp(`^${source.replaceAll('(.*?)', '(.*)')}$`, 's')], order, translation, isList: LIST_DOT.test(english), weight: fixed.length });
    this.patterns.set(word, list);
  }

  /** The translation of a whole message, or null. */
  find(message: string): string | null {
    return this.told(message, 0)?.text ?? null;
  }

  private told(message: string, depth: number): Told | null {
    const key = depth + message;
    const known = this.known.get(key);
    if (known !== undefined) return known;
    const found = this.look(message, depth);
    if (this.known.size >= MOST_REMEMBERED) this.known.clear();
    this.known.set(key, found);
    return found;
  }

  /** Of all the ways to put the text together from messages the one that leaves the least of it English. */
  private look(message: string, depth: number): Told | null {
    const exact = this.exact.get(message);
    if (exact !== undefined) return { text: exact, untold: 0, prose: 0 };
    const place = ORDINAL.exec(message);
    if (place) return { text: place[1] + (DOTTED_PLACES.includes(this.language) ? '.' : ''), untold: 0, prose: 0 };
    const name = this.nameInSentence(message);
    if (name) return { text: name, untold: 0, prose: 0 };
    let best: Told | null = null;
    for (const way of this.waysToTell(message, depth)) {
      if (!way) continue;
      if (!best || isBetter(way, best)) best = way;
      if (!best.untold && !best.isLoose) return best;
    }
    // "{0} of {1}" fits half of all sentences: English with a few words of another language helps nobody
    return best && (!best.prose || lettersOf(message) - best.untold > best.prose) ? best : null;
  }

  /** "tire grip" is "Tire grip" inside a line; German keeps its capitals. */
  private nameInSentence(message: string): string | null {
    // one word alone is as likely the name of a recording: "test"
    if (!/^\p{Ll}\S* /u.test(message)) return null;
    const translation = this.exact.get(message[0].toUpperCase() + message.slice(1));
    if (translation === undefined) return null;
    const isWord = /^\p{Lu}\p{Ll}/u.test(translation) && !this.language.startsWith('de');
    return isWord ? translation.charAt(0).toLocaleLowerCase(this.language) + translation.slice(1) : translation;
  }

  private *waysToTell(message: string, depth: number): Generator<Told | null> {
    const candidates = new Set<Pattern>();
    for (const word of wordsOf(message)) this.patterns.get(word)?.forEach((pattern) => candidates.add(pattern));
    for (const pattern of [...candidates].sort((a, b) => b.weight - a.weight)) yield* this.byPattern(pattern, message, depth);
    if (message === message.toUpperCase()) {
      const capitals = this.capitals.get(message);
      if (capitals !== undefined) yield { text: capitals.toLocaleUpperCase(this.language), untold: 0, prose: 0 };
    }
    const sentences = message.split(SENTENCE_END);
    for (let taken = sentences.length - 1; taken > 0; taken--) {
      yield this.joined([sentences.slice(0, taken).join(' '), sentences.slice(taken).join(' ')], ' ', depth);
    }
    for (const separator of LIST_SEPARATORS) if (message.includes(separator)) yield this.list(partsOf(message, separator), separator, depth);
    // "Hard hit at 1.96 km: Lap 3": what it is about, and a name
    const colon = message.indexOf(': ');
    if (colon > 0 && this.told(message.slice(0, colon), depth)) yield this.joined([message.slice(0, colon), message.slice(colon + 2)], ': ', depth);
    // "T4 Tight right": the number of a corner or a moment, and what it is
    const numbered = /^((?:[TMS]?\d+[a-z]?|\d+\.) )(.*\p{L}{2}.*)$/su.exec(message);
    if (numbered) yield this.around(numbered[1], this.told(numbered[2], depth), '');
    // tags around a message, and lines
    if (message.includes('<br>')) yield this.joined(message.split('<br>'), '<br>', depth);
    const wrapped = /^(<(\w+)>)((?:(?!<\/?\2>).)*)(<\/\2>)$/s.exec(message);
    if (wrapped) yield this.around(wrapped[1], this.told(wrapped[3], depth), wrapped[4]);
    // "more front tire grip (10.00)": a message and its number
    const measured = /^(.*\S)( \([^\p{L}()]+\))$/su.exec(message);
    if (measured) yield this.around('', this.told(measured[1], depth), measured[2]);
    const counted = /^(.*\p{L})( [−-]?\d[\d.,]*(?: (?:s|cm|kg|m))?)$/su.exec(message);
    if (counted) yield this.around('', this.told(counted[1], depth), counted[2]);
    // signs around a message: "★ Best lap", "Setup differences (3)"
    const core = message.replace(/^[^\p{L}<{]+|[^\p{L}>}.!?…)]+$/gu, '');
    if (core && core !== message && HAS_WORD.test(core)) {
      const start = message.indexOf(core);
      yield this.around(message.slice(0, start), this.told(core, depth), message.slice(start + core.length));
    }
    // "Braked earlier, left slower.": messages put together as a sentence
    if (/[^.]\.$/.test(message)) yield this.around('', this.told(message.slice(0, -1), depth), FULL_STOPS[this.language] ?? '.');
    else if (/^\p{Lu}[\p{Ll} ]/u.test(message)) {
      const told = this.told(message[0].toLowerCase() + message.slice(1), depth);
      yield told && { ...told, text: told.text.charAt(0).toLocaleUpperCase(this.language) + told.text.slice(1) };
    }
  }

  private *byPattern(pattern: Pattern, message: string, depth: number): Generator<Told | null> {
    const [short, long] = pattern.matchers;
    const match = short.exec(message);
    if (!match) return;
    yield this.filled(pattern, match.slice(1), depth);
    const other = pattern.order.length > 1 ? long.exec(message) : null;
    if (other && other[1] !== match[1]) yield this.filled(pattern, other.slice(1), depth);
  }

  private filled(pattern: Pattern, found: string[], depth: number): Told {
    const values: Told[] = [];
    pattern.order.forEach((value, index) => { values[value] = this.valueOf(found[index], depth); });
    const isLoose = !pattern.isList && found.some((value) => partsOf(value, ' · ').length > 1);
    return { ...sumOf(values), isLoose, text: pattern.translation.replace(VALUE, (_, value) => values[Number(value)]?.text ?? '') };
  }

  private around(before: string, told: Told | null, after: string): Told | null {
    return told && { ...told, text: before + told.text + after };
  }

  /** Parts of which at least one is a message; the others can be names, not sentences. */
  private joined(parts: string[], separator: string, depth: number): Told | null {
    const told = parts.map((part) => this.told(part, depth));
    if (!told.some(Boolean)) return null;
    const all = told.map((part, index) => part ?? asItIs(parts[index]));
    return { ...sumOf(all), text: all.map(({ text }) => text).join(separator) };
  }

  /** A list; a message in it can have the separator in it too, so the longest piece that is one is taken. */
  private list(parts: string[], separator: string, depth: number): Told | null {
    const pieces: Told[] = [];
    let isTold = false;
    let hasUnknown = false;
    for (let from = 0, to; from < parts.length; from = to) {
      let piece: Told | null = null;
      for (to = from === 0 ? parts.length - 1 : parts.length; to > from; to--) {
        const text = parts.slice(from, to).join(separator);
        piece = to - from === 1 ? this.told(text, depth) : this.whole(text);
        if (piece) break;
      }
      to = Math.max(to, from + 1);
      if (piece) isTold = true;
      else if (HAS_WORD.test(parts[from])) hasUnknown = true;
      pieces.push(piece ?? asItIs(parts[from]));
    }
    // names and messages stand beside each other with a dot between them; with a comma it can be any sentence
    if (!isTold || (hasUnknown && separator !== ' · ')) return null;
    return { ...sumOf(pieces), text: pieces.map(({ text }) => text).join(separator) };
  }

  /** Only a message as it is written, not one put together. */
  private whole(text: string): Told | null {
    const exact = this.exact.get(text);
    return exact === undefined ? null : { text: exact, untold: 0, prose: 0 };
  }

  private valueOf(value: string, depth: number): Told {
    if (depth >= DEEPEST_VALUE || !HAS_WORD.test(value)) return asItIs(value);
    const told = this.told(tidy(value), depth + 1);
    return told ? this.around(/^\s/.test(value) ? ' ' : '', told, /\s$/.test(value) ? ' ' : '') as Told : asItIs(value);
  }

  /** Any text, with the space around it kept; what has no translation comes back as it is. */
  translate(text: string): string {
    if (!HAS_WORD.test(text)) return text;
    const found = this.find(tidy(text));
    if (found === null) return text;
    return (/^\s/.test(text) ? ' ' : '') + found + (/\s$/.test(text) ? ' ' : '');
  }
}
