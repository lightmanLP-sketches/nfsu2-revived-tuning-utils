// Finds every text the tools show, in the sources: the English messages of src/locales.
//
// A message is what a reader sees as one piece: the text between two block tags of a piece of
// HTML, a whole template or a whole `'…' + x + '…'`, with {0}, {1}… where values go. A choice
// between two texts inside of one gives two messages, so a translation gets whole sentences.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const MOST_VARIANTS = 16;
const INLINE_TAGS = new Set(['b', 'strong', 'i', 'em', 'a', 'kbd', 'code', 'small', 'br', 'u', 's']);
const SPOKEN_ATTRIBUTES = /\s(?:title|placeholder|aria-label|alt|label)=(?:"([^"]*)"|'([^']*)')/g;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', times: '×', rarr: '→', larr: '←', uarr: '↑', darr: '↓', middot: '·', ndash: '–', mdash: '—', hellip: '…', check: '✓' };
/** what is passed to these is code, not text */
const CODE_METHODS = /^(?:querySelector(?:All)?|closest|matches|getElementById|getElementsByClassName|addEventListener|removeEventListener|setAttribute|getAttribute|removeAttribute|hasAttribute|toggleAttribute|createElement|createElementNS|getPropertyValue|setProperty|removeProperty|getContext|startsWith|endsWith|includes|indexOf|split|match|test|has|get|set|RegExp|URL|fetch|postMessage|CustomEvent|dispatchEvent|toggle|remove|contains|define|setImportant|warn|debug|info|error|log)$/;
const CODE_FUNCTIONS = /^(?:RegExp|URL|fetch|CustomEvent|Event|import|require|setImportant|\$)$/;
const CODE_NAMES = /^(?:class|className|id|key|type|kind|style|font|cssText|d|path|css|fillStyle|strokeStyle|textAlign|textBaseline|mode|unit|code|selector|event|command|mime|accept|href|url|color|colour|ext|file|codec)$/;

export function decode(text) {
  return text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name) => {
    if (name[0] === '#') return String.fromCodePoint(name[1] === 'x' ? parseInt(name.slice(2), 16) : +name.slice(1));
    return ENTITIES[name] ?? whole;
  });
}

const tidy = (text) => text.replace(/\s+/g, ' ').trim();

/** Words a reader reads, not a name in the code, a unit or a number. */
export function isMessage(text) {
  const plain = text.replace(/\{\d+\}/g, ' ').replace(/<\/?\w+>/g, ' ');
  if (!/\p{L}{2}/u.test(plain)) return false;
  // names in the code, files, kinds of files, fonts
  if (/^[\w{}-]*(?:[.:/][\w{}%=?-]+)+:?(?:;.*)?$/.test(text) || /^[a-z]+[A-Z]\w*$/.test(text) || /^Key[A-Z]$|^[\w-]+-\{\d+\}(?:-\{\d+\})*(?:\.\w+)?$/.test(text) || /px (?:Georgia|\{\d+\})/.test(text)) return false;
  if (/^(?:<!doctype|calc\(|use strict|\{"app"|\w+:\{\d+\}|\{\d+\}\|)/i.test(text) || text.includes('id="')) return false;
  if (/^[\s\d.,:;%()+\-–·/|×°]*(?:km\/h|mph|km|m|s|ms|rpm|g|N·m|kg|kW|hp|lb|ft|MB|kB|GB|fps|Hz|px)?[\s\d.,:;%()+\-–·/|×°]*$/.test(plain)) return false;
  return true;
}

/** The messages in a piece of HTML (or plain text): {0}… may stand anywhere in it. */
export function messagesOf(html) {
  const found = [];
  const take = (text) => {
    // the values are counted anew in each message
    const order = [];
    let message = tidy(decode(text)).replace(/\{(\d+)\}/g, (_, index) => {
      if (!order.includes(index)) order.push(index);
      return `{${order.indexOf(index)}}`;
    });
    // a tag around all of it says nothing
    for (let whole; (whole = message.match(/^<(\w+)>((?:(?!<\/?\1>).)*)<\/\1>$/));) message = whole[2].trim();
    message = message.replace(/^(?:<br>\s*)+|(?:\s*<br>)+$/g, '').trim();
    if (isMessage(message)) found.push(message);
  };
  let run = '';
  const rest = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(svg|style|script)\b[\s\S]*?(?:<\/\1>|$)/gi, '<hr>');
  let from = 0;
  for (const tag of rest.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    run += rest.slice(from, tag.index);
    from = tag.index + tag[0].length;
    const name = tag[2].toLowerCase();
    for (const attribute of tag[3].matchAll(SPOKEN_ATTRIBUTES)) take(attribute[1] ?? attribute[2]);
    if (INLINE_TAGS.has(name)) run += `<${tag[1]}${name}>`;
    else { take(run); run = ''; }
  }
  // a template can end inside of a tag
  take(run + rest.slice(from).replace(/<[a-z/][^>]*$/i, ''));
  return found;
}

/** The variants of the text an expression makes: literals as they are, everything else a value; with too many
    variants its choices are values too. */
function variantsOf(node, values) {
  const all = eachVariant(node, values, false);
  if (all) return all;
  values.length = 0;
  return eachVariant(node, values, true);
}

function eachVariant(node, values, isFlat) {
  const value = (expression) => {
    values.push(expression);
    return [`{${values.length - 1}}`];
  };
  const join = (parts) => {
    let all = [''];
    for (const part of parts) {
      if (!part) return null;
      const next = all.flatMap((start) => part.map((end) => start + end));
      if (next.length > MOST_VARIANTS) return null;
      all = next;
    }
    return all;
  };
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node)) return eachVariant(node.expression, values, isFlat);
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) {
    const parts = [[node.head.text], ...node.templateSpans.flatMap((span) => [eachVariant(span.expression, values, isFlat), [span.literal.text]])];
    return join(parts);
  }
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return join([eachVariant(node.left, values, isFlat), eachVariant(node.right, values, isFlat)]);
  }
  if (ts.isConditionalExpression(node) && !isFlat) {
    const isText = (branch) => ts.isStringLiteralLike(branch) || ts.isTemplateExpression(branch) || ts.isConditionalExpression(branch) || ts.isParenthesizedExpression(branch) ||
      (ts.isBinaryExpression(branch) && branch.operatorToken.kind === ts.SyntaxKind.PlusToken);
    if (isText(node.whenTrue) || isText(node.whenFalse)) {
      const branches = [eachVariant(node.whenTrue, values, false), eachVariant(node.whenFalse, values, false)];
      const both = branches.flatMap((branch) => branch ?? []);
      return branches.includes(null) || both.length > MOST_VARIANTS ? null : [...new Set(both)];
    }
  }
  return value(node);
}

const isTextual = (node) => ts.isStringLiteralLike(node) || ts.isTemplateExpression(node) ||
  (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) || ts.isConditionalExpression(node);

const isIdentifierLike = (text) => /^[a-z][\w-]*$/.test(text) || /^[\w-]*[_/\\#.][\w-]*$/.test(text) || /^[a-z-]+(?: [a-z]+[-_][\w-]*)+$/.test(text);
const HTML_TAG = /<[a-z][\w-]*[\s>]/i;
/** styles, selectors and addresses; the styles inside of a tag do not make the text beside it code */
const isCode = (text) => !HTML_TAG.test(text) && (/^(?:[.#[]|https?:|data:|blob:|virtual:|--|M[\d-]|\d+(?:px)? )/.test(text) || /[{;]\s*[\w-]+\s*:\s*[^;]+;/.test(text) || /^\w+\([^)]*\)$/.test(text) || /(?:px|em)\s+(?:BBX|sans|monospace|Arial)/.test(text));

function isCodeContext(node) {
  const { parent } = node;
  if (!parent) return false;
  if (ts.isParenthesizedExpression(parent)) return isCodeContext(parent);
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent) || ts.isExternalModuleReference(parent)) return true;
  if (ts.isCaseClause(parent) || ts.isThrowStatement(parent)) return true;
  if (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) return true;
  if (ts.isBinaryExpression(parent) && /^(?:===|!==|==|!=|in|<|>)$/.test(parent.operatorToken.getText())) return true;
  if ((ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent) || ts.isMethodDeclaration(parent)) && parent.name === node) return true;
  if (ts.isPropertyAssignment(parent) && parent.initializer === node && CODE_NAMES.test(parent.name.getText())) return true;
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(parent.left)) return CODE_NAMES.test(parent.left.name.text) || /dataset/.test(parent.left.getText());
  if (ts.isCallExpression(parent) || ts.isNewExpression(parent)) {
    const callee = parent.expression;
    const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : callee.getText();
    if (name === 'add') return /classList$/.test(callee.expression?.getText() ?? '');
    if (name === 'replace' || name === 'replaceAll') return parent.arguments[0] === node;
    if (name === 'setAttribute') return !/title|label|placeholder/.test(parent.arguments[0].getText()) || parent.arguments[0] === node;
    return (ts.isPropertyAccessExpression(callee) ? CODE_METHODS : CODE_FUNCTIONS).test(name);
  }
  return false;
}

/** Every message of a TypeScript source, in the order of the source. */
export function messagesOfSource(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    if (ts.isTypeNode(node) || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    // count(n, 'lap') or count(n, 'race', 'races'): one and many
    if (ts.isCallExpression(node) && node.expression.getText() === 'count') {
      const [, one, many] = node.arguments;
      if (one && ts.isStringLiteralLike(one)) found.push(`{0} ${one.text}`, `{0} ${many && ts.isStringLiteralLike(many) ? many.text : one.text + 's'}`);
    }
    if (isTextual(node)) {
      if (isCodeContext(node) && !HTML_TAG.test(node.getText())) return ts.forEachChild(node, (child) => ts.isStringLiteralLike(child) ? undefined : visit(child));
      const values = [];
      const variants = variantsOf(node, values);
      const isBare = ts.isStringLiteralLike(node);
      for (const variant of variants) {
        if (isCode(variant) || (isBare && isIdentifierLike(variant))) continue;
        found.push(...messagesOf(variant).filter((message) => !isIdentifierLike(message) || !isBare));
      }
      // texts inside of the values are messages of their own
      values.forEach((value) => (value === node ? ts.forEachChild(value, (child) => visit(child)) : visit(value)));
      return;
    }
    ts.forEachChild(node, (child) => visit(child));
  };
  visit(source);
  return found;
}

const SHORT_SENTENCE = 15;
const SOURCES = { tools: ['blackbox', 'live', 'delta', 'common'], analyzer: ['analyzer', 'converter'], landing: ['landing'] };
/** names of tracks and languages, notes for developers, and what is written for an AI to read */
const SKIPPED = new RegExp([
  '\\.d\\.ts$', '-data\\.ts$', 'track-names\\.ts$', 'common/(?:async|bridge|diag|i18n|storage)/', 'telemetry/compat/(?:format|container)/', 'telemetry/soa/',
  'pipeline/compressed/', 'TelemetryPipelineRegistry\\.ts$', 'live/dev-tools\\.ts$', 'delta/Delta(?:RecordStore|Repository)\\.ts$', 'delta/(?:DeferredRecordWriter|LapBook)\\.ts$',
  'blackbox/ui/compat/', 'CanvasSurface\\.ts$', 'analyzer/claude\\.ts$', 'features/game-sheet\\.ts$', 'analyzer/pdf/', 'export/webm\\.ts$', 'analyzer/car-info\\.ts$',
].join('|'));

function filesOf(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    return entry.isDirectory() ? filesOf(file) : /\.(?:ts|html)$/.test(entry.name) && !SKIPPED.test(file.split(path.sep).join('/')) ? [file] : [];
  });
}

/** What this cannot tell from the code around it, or that is only put together as the tools run. */
const extrasOf = (root) => fs.readFileSync(path.join(root, 'src/locales/extra.txt'), 'utf8').split('\n').filter((line) => line && !line.startsWith('#'));

/** The messages of some packages of the tools. */
export function messagesOfFolders(root, folders) {
  return new Set([...extrasOf(root), ...folders.flatMap((folder) => filesOf(path.join(root, 'src', folder))).flatMap((file) => messagesOfFile(file))]);
}

function messagesOfFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  return file.endsWith('.html') ? messagesOf(text.replace(/\{\{\w+\}\}/g, '')) : messagesOfSource(file, text);
}

/** Between two sentences, as Messages.ts splits what it does not know as a whole. */
const SENTENCE_END = /(?<=[.!?]) (?=[\p{Lu}★▶])/u;

/** Texts made of the same sentences in several ways are translated by the sentence: one translation for each. */
function withoutRepeats(messages) {
  const uses = new Map();
  const sentencesOf = (message) => message.split(SENTENCE_END);
  for (const message of messages.keys()) for (const sentence of new Set(sentencesOf(message))) uses.set(sentence, (uses.get(sentence) ?? 0) + 1);
  const result = new Map();
  for (const [message, file] of messages) {
    const sentences = sentencesOf(message);
    const isShared = sentences.length > 1 && sentences.some((sentence) => sentence.length > SHORT_SENTENCE && uses.get(sentence) > 1) && !sentences.some((sentence) => /\{[1-9]\}/.test(sentence) && !sentence.includes('{0}'));
    for (const text of isShared ? sentences : [message]) if (!result.has(text)) result.set(text, file);
  }
  return result;
}

/** Per part of the tools: message → the source it is in first. */
export function collectMessages(root) {
  const seen = new Set();
  return Object.fromEntries(Object.entries(SOURCES).map(([part, folders]) => {
    const messages = new Map();
    for (const file of folders.flatMap((folder) => filesOf(path.join(root, 'src', folder)))) {
      for (const message of messagesOfFile(file)) if (!seen.has(message)) { seen.add(message); messages.set(message, path.relative(root, file).split(path.sep).join('/')); }
    }
    if (part === 'tools') for (const word of extrasOf(root)) if (!seen.has(word)) { seen.add(word); messages.set(word, 'src/locales/extra.txt'); }
    return [part, withoutRepeats(messages)];
  }));
}
