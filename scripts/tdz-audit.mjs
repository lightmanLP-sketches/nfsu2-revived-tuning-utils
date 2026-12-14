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
const decl = {};
const declare = (n, i) => { if (!(n in decl)) decl[n] = i + 1; };
L.forEach((l, i) => {
  let m = l.match(/^  (?:const|let|var)\s+([A-Za-z_$][\w$]*)/) || l.match(/^  (?:async\s+)?function\s+([A-Za-z_$][\w$]*)/);
  if (m) declare(m[1], i);
  const m2 = l.match(/^    ([A-Za-z_$][\w$]*)\s*=/);
  if (m2) declare(m2[1], i);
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
    if (decl[id] > start) issues.push([start, key, id, decl[id]]);
  }
});
if (!issues.length) console.log('no TDZ-risky deps');
else issues.forEach(([l, k, id, d]) => console.log('factory at line', l, 'dep', k, 'value', id, 'declared later at', d));
