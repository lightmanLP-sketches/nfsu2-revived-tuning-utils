// The languages of the manual page. Used twice: the build asks it which texts a page has (to put the
// right translations into the page), and the finished page uses it to change language as you read.
// Plain JavaScript without modules, because it is placed inside the page as it is.

const manualLanguage = (() => {
  const INLINE = new Set(['A', 'B', 'BR', 'CODE', 'I', 'KBD', 'SPAN', 'VAR']);
  const SKIPPED = new Set(['SCRIPT', 'STYLE', 'SVG', 'SELECT']);
  const LETTERS = /\p{L}{2}/u;

  const isInline = (node) => node.nodeType === Node.TEXT_NODE || (INLINE.has(node.nodeName) && [...node.childNodes].every(isInline));

  /** The smallest elements that hold a whole sentence: text of their own, and nothing but text marks inside. */
  const blocksIn = (element) => {
    if (SKIPPED.has(element.nodeName.toUpperCase()) || element.getAttribute('translate') === 'no') return [];
    const hasOwnText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
    if (hasOwnText && [...element.childNodes].every(isInline)) return LETTERS.test(element.textContent) ? [element] : [];
    return [...element.children].flatMap(blocksIn);
  };

  /** The text as translators see it: tags without attributes, {0} for the version. */
  const messageOf = (html) =>
    html
      .replace(/<var>.*?<\/var>/g, '{0}')
      .replace(/<(\w+)\s[^>]*>/g, '<$1>')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();

  /** A translation as HTML again: the attributes and the version of the English text go back in, tag by tag. */
  const htmlOf = (translation, english) => {
    const opened = {};
    for (const [tag, name] of english.matchAll(/<(\w+)(?:\s[^>]*)?>/g)) (opened[name] ??= []).push(tag);
    return translation
      .replace(/<(\w+)>/g, (tag, name) => opened[name]?.shift() ?? tag)
      .replace('{0}', () => /<var>.*?<\/var>/.exec(english)?.[0] ?? '');
  };

  return { blocksIn, messageOf, htmlOf };
})();
