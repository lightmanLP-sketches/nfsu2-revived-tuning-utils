// Shows a part of the page in the reader's language. It watches the part, and translates what the
// tools write into it before the browser paints it. The English is kept beside it: for tools that
// read their own page back (sourceText), and to change the language without a reload.
import { type Messages, tidy } from './Messages';
import { translator } from './Translator';

const INLINE = new Set(['B', 'STRONG', 'I', 'EM', 'A', 'KBD', 'CODE', 'SMALL', 'BR', 'U', 'S']);
const SILENT = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CANVAS']);
const SPOKEN_ATTRIBUTES = ['title', 'placeholder', 'aria-label', 'alt', 'label'] as const;
const HAS_LETTER = /\p{L}/u;

interface Shown { english: string; shown: string }
/** a sentence with tags in it, as the tools wrote it */
interface Sentence {
  english: Node[];
  texts: Map<Text, string>;
  children: Map<HTMLElement, Node[]>;
  shown: Node[];
}

const texts = new WeakMap<Text, Shown>();
const attributes = new WeakMap<Element, Map<string, Shown>>();
const sentences = new WeakMap<Element, Sentence[]>();
const englishOf = new WeakMap<Element, string>();

/** The English text of a node, whatever it shows; without the elements in it that match `asides`. */
export function sourceText(node: Node | null | undefined, asides?: string): string {
  if (!node) return '';
  if (node instanceof Text) {
    const own = texts.get(node);
    return own && own.shown === node.data ? own.english : node.data;
  }
  if (asides && node instanceof Element && node.matches(asides)) return '';
  const kept = node instanceof Element ? englishOf.get(node) : undefined;
  if (kept !== undefined && sentences.get(node as Element)?.some((sentence) => isShown(sentence))) return kept;
  return [...node.childNodes].map((child) => sourceText(child, asides)).join('');
}

const isShown = ({ shown }: Sentence): boolean => shown.every((node) => node.isConnected || node.parentNode);
const isInline = (node: Node): boolean => node instanceof Text ||
  (node instanceof HTMLElement && INLINE.has(node.tagName) && [...node.childNodes].every(isInline));

function messageOf(node: Node): string {
  if (node instanceof Text) return node.data;
  if (!(node instanceof HTMLElement)) return '';
  const tag = node.tagName.toLowerCase();
  return tag === 'br' ? '<br>' : `<${tag}>${[...node.childNodes].map(messageOf).join('')}</${tag}>`;
}

export class PageTranslator {
  private watching: MutationObserver | null = null;
  private readonly roots = new Set<Node>();

  constructor() {
    translator.onChange(() => {
      this.watching?.disconnect();
      this.roots.forEach((root) => this.restore(root));
      this.roots.forEach((root) => this.start(root));
    });
  }

  private get observer(): MutationObserver {
    return (this.watching ??= new MutationObserver((changes) => this.follow(changes)));
  }

  /** Translates everything in `root` from now on. */
  watch(root: Node): void {
    if (this.roots.has(root)) return;
    this.roots.add(root);
    this.start(root);
  }

  /** For parts that are thrown away, like the analyzer's window. */
  forget(root: Node): void {
    this.roots.delete(root);
  }

  private start(root: Node): void {
    const { current } = translator;
    if (root instanceof HTMLElement) root.lang = translator.language;
    if (!current) return;
    this.translate(root, current);
    this.observer.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: [...SPOKEN_ATTRIBUTES] });
  }

  private follow(changes: MutationRecord[]): void {
    const { current } = translator;
    if (!current) return;
    const touched = new Set<Node>();
    for (const { type, target, attributeName } of changes) {
      if (type === 'attributes') this.attribute(target as Element, attributeName!, current);
      else touched.add(type === 'characterData' ? this.speakerOf(target.parentNode ?? target) : this.speakerOf(target));
    }
    for (const node of touched) {
      if (!node.isConnected || [...touched].some((other) => other !== node && other.contains(node))) continue;
      this.translate(node, current);
    }
    // what was just written here is not news
    this.observer.takeRecords();
  }

  /** The element whose sentence a node is part of. */
  private speakerOf(node: Node): Node {
    let speaker = node;
    while (speaker instanceof HTMLElement && INLINE.has(speaker.tagName) && speaker.parentNode) speaker = speaker.parentNode;
    return speaker;
  }

  private translate(node: Node, messages: Messages): void {
    if (node instanceof Text) return this.plainText(node, messages);
    if (node instanceof Element) {
      if (node.getAttribute('translate') === 'no') return;
      this.attributesOf(node, messages);
      // what is written in a text field is the reader's own; its hint and title are ours
      if (SILENT.has(node.tagName)) return;
      // an option without a value is known by its text
      if (node instanceof HTMLOptionElement && !node.hasAttribute('value')) node.value = node.text;
    }
    let run: Node[] = [];
    const finish = (): void => {
      if (run.length && !this.sentence(node, run, messages)) {
        for (const part of run) this.translate(part, messages);
      }
      run = [];
    };
    for (const child of [...node.childNodes]) {
      if (isInline(child)) run.push(child);
      else { finish(); this.translate(child, messages); }
    }
    finish();
  }

  private plainText(node: Text, messages: Messages): void {
    if (texts.get(node)?.shown === node.data || !HAS_LETTER.test(node.data)) return;
    const english = node.data;
    const shown = messages.translate(english);
    if (shown === english) return;
    texts.set(node, { english, shown });
    node.data = shown;
  }

  /** A sentence with tags in it is translated as one, its elements stay the same ones. */
  private sentence(parent: Node, run: Node[], messages: Messages): boolean {
    const elements = run.filter((node) => node instanceof HTMLElement);
    if (!elements.length || !(parent instanceof Element)) return false;
    const kept = sentences.get(parent) ?? [];
    if (kept.some(({ shown }) => shown.length === run.length && shown.every((node, index) => node === run[index]) && !this.isChanged(shown))) return true;
    const english = tidy(run.map(messageOf).join(''));
    const translation = messages.find(english);
    if (translation === null) return false;

    const original: Sentence = { english: run, texts: new Map(), children: new Map(), shown: [] };
    const free = new Map<string, HTMLElement[]>();
    const collect = (node: Node): void => {
      if (node instanceof Text) original.texts.set(node, node.data);
      else if (node instanceof HTMLElement) {
        const list = free.get(node.tagName) ?? [];
        list.push(node);
        free.set(node.tagName, list);
        original.children.set(node, [...node.childNodes]);
        node.childNodes.forEach(collect);
      }
    };
    run.forEach(collect);
    if (!englishOf.has(parent)) englishOf.set(parent, sourceText(parent));

    const before = run[run.length - 1].nextSibling;
    run.forEach((node) => node.parentNode!.removeChild(node));
    const top: Node[] = [];
    const open: Array<{ element: HTMLElement; nodes: Node[] }> = [];
    const put = (node: Node): void => { (open.length ? open[open.length - 1].nodes : top).push(node); };
    for (const piece of translation.split(/(<\/?\w+>)/)) {
      const tag = piece.match(/^<(\/?)(\w+)>$/);
      if (!tag) { if (piece) put(this.written(piece)); continue; }
      const name = tag[2].toUpperCase();
      if (tag[1]) {
        const done = open.pop();
        done?.element.replaceChildren(...done.nodes);
        continue;
      }
      const element = free.get(name)?.shift() ?? parent.ownerDocument.createElement(tag[2]);
      put(element);
      if (name !== 'BR') open.push({ element, nodes: [] });
    }
    for (const node of top) parent.insertBefore(node, before);
    original.shown = top;
    original.children.forEach((_, element) => this.attributesOf(element, messages));
    sentences.set(parent, [...kept.filter((sentence) => sentence.shown.some((node) => node.parentNode === parent && !top.includes(node))), original]);
    return true;
  }

  private written(text: string): Text {
    const node = document.createTextNode(text);
    texts.set(node, { english: text, shown: text });
    return node;
  }

  private isChanged(nodes: Node[]): boolean {
    return nodes.some((node) => (node instanceof Text ? texts.get(node)?.shown !== node.data : this.isChanged([...node.childNodes])));
  }

  private attributesOf(element: Element, messages: Messages): void {
    for (const name of SPOKEN_ATTRIBUTES) if (element.hasAttribute(name)) this.attribute(element, name, messages);
  }

  private attribute(element: Element, name: string, messages: Messages): void {
    const value = element.getAttribute(name);
    const kept = attributes.get(element) ?? new Map<string, Shown>();
    if (value === null || kept.get(name)?.shown === value) return;
    const shown = messages.translate(value);
    if (shown === value) return;
    kept.set(name, { english: value, shown });
    attributes.set(element, kept);
    element.setAttribute(name, shown);
  }

  /** Everything in English again. */
  private restore(node: Node): void {
    if (node instanceof Text) {
      const own = texts.get(node);
      if (own && own.shown === node.data) node.data = own.english;
      texts.delete(node);
      return;
    }
    if (node instanceof Element) {
      attributes.get(node)?.forEach(({ english, shown }, name) => {
        if (node.getAttribute(name) === shown) node.setAttribute(name, english);
      });
      attributes.delete(node);
      for (const sentence of sentences.get(node) ?? []) this.restoreSentence(node, sentence);
      sentences.delete(node);
      englishOf.delete(node);
    }
    node.childNodes.forEach((child) => this.restore(child));
  }

  private restoreSentence(parent: Element, sentence: Sentence): void {
    if (this.isChanged(sentence.shown) || !sentence.shown.every((node) => node.parentNode === parent)) return;
    const before = sentence.shown[sentence.shown.length - 1]?.nextSibling ?? null;
    sentence.shown.forEach((node) => parent.removeChild(node));
    sentence.children.forEach((nodes, element) => element.replaceChildren(...nodes));
    sentence.english.forEach((node) => parent.insertBefore(node, before));
    sentence.texts.forEach((data, text) => { text.data = data; });
  }
}

export const pageTranslator = new PageTranslator();
