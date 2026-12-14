// Guards a trap plain tsc cannot see: a factory call that receives a binding by value
// while that binding is declared LATER in the same closure function. It typechecks (the
// name is in scope) and then throws ReferenceError the first time the app starts.
//
// Every factory in src/analyzer takes its deps as one object, so a dep whose value is a
// bare identifier is only safe if it is (a) declared earlier, (b) a forwarding thunk, or
// (c) a get/set accessor. Anything else gets reported.
//
// Usage: node scripts/tdz-audit.mjs [file]   (default: src/analyzer/app.ts)
import fs from 'node:fs';
const L = fs.readFileSync(process.argv[2] || 'src/analyzer/app.ts', 'utf8').split(/\r?\n/);
// name -> { line, hoisted }. Function declarations are hoisted to the top of the
// closure, so passing one by value is safe even when it is written further down;
// const/let/var are not.
const decl = {};
const declare = (n, i, hoisted) => { if (!(n in decl)) decl[n] = { line: i + 1, hoisted }; };
L.forEach((l, i) => {
  const m = l.match(/^  (?:const|let|var)\s+([A-Za-z_$][\w$]*)/);
  if (m) declare(m[1], i, false);
  const f = l.match(/^  (?:async\s+)?function\s+([A-Za-z_$][\w$]*)/);
  if (f) declare(f[1], i, true);
  const m2 = l.match(/^    ([A-Za-z_$][\w$]*)\s*=/);
  if (m2) declare(m2[1], i, false);
});
const IDENT = /^[A-Za-z_$][\w$]*$/;
const issues = [];
L.forEach((l, i) => {
  if (!/^\s+const \{?[^=]*\}? = create[A-Z]\w*\(/.test(l)) return;
  const start = i + 1;
  for (let j = i + 1; j < L.length; j++) {
    if (/^\s+\}\);/.test(L[j])) break;
    const d = L[j].match(/^\s+(\.\.\.)?([A-Za-z_$][\w$]*)\s*(?::\s*([^,]+))?,?\s*$/);
    if (!d) continue;
    const key = d[2];
    const val = (d[3] || '').trim();
    const id = val === '' ? key : IDENT.test(val) ? val : null;
    if (!id || !decl[id]) continue;
    if (/^(get|set)[A-Z]/.test(key)) continue;
    const where = decl[id];
    if (where.line > start && !where.hoisted) issues.push([start, key, id, where.line]);
  }
});
if (!issues.length) console.log('no TDZ-risky deps');
else issues.forEach(([l, k, id, d]) => console.log('factory at line', l, 'dep', k, 'value', id, 'declared later at', d));
