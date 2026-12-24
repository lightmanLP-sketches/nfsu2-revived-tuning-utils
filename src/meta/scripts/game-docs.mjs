// Version snapshots of the public nfsu2.xyz documentation files.
//
// Usage:
//   npm run site-docs -- snapshot [--date YYYY-MM-DD]
//   npm run site-docs -- diff [from] [to]
//   npm run site-docs -- list
//
// Snapshot fetches llms.txt, feeds.txt and widgets.txt, compares them with the
// latest saved snapshot, and writes a new dated folder only when something
// changed (or --date points to a new folder). Diff runs git's unified diff
// between two snapshots, defaulting to the two latest.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SNAPSHOTS = path.join(ROOT, 'context', 'game-docs', 'snapshots');
const DOCS = [
  { name: 'llms.txt', url: 'https://nfsu2.xyz/llms.txt' },
  { name: 'feeds.txt', url: 'https://nfsu2.xyz/feeds.txt' },
  { name: 'widgets.txt', url: 'https://nfsu2.xyz/widgets.txt' },
];

const args = process.argv.slice(2);
const command = args[0] || 'snapshot';
const option = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function snapshotNames() {
  if (!existsSync(SNAPSHOTS)) return [];
  return readdirSync(SNAPSHOTS)
    .filter((name) => /^\d{4}-\d{2}-\d{2}(?:-\d+)?$/.test(name))
    .sort();
}

function snapshotDir(name) {
  return path.join(SNAPSHOTS, name);
}

function fetchWithCurl(url) {
  const run = spawnSync('curl', ['-fsSL', '--max-time', '30', url], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (run.error) return null;
  if (run.status !== 0) throw new Error(url + ' curl failed: ' + (run.stderr || '').trim());
  return run.stdout;
}

async function fetchText(url) {
  // Some hosts reset Node's TLS stream intermittently; curl is the reliable path
  // when available, with Node fetch as the fallback.
  try {
    const viaCurl = fetchWithCurl(url);
    if (viaCurl !== null) return viaCurl;
  } catch (error) {
    // fall through to fetch
  }
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'nfsu2-tuning-game-docs-snapshot/1.0' },
        redirect: 'follow',
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error(url + ' answered ' + response.status);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 750));
    }
  }
  throw lastError;
}

async function fetchDocs() {
  const out = new Map();
  for (const doc of DOCS) out.set(doc.name, await fetchText(doc.url));
  return out;
}

async function snapshot() {
  const docs = await fetchDocs();
  const names = snapshotNames();
  const latest = names[names.length - 1] || null;
  const changed = DOCS.filter((doc) => {
    if (!latest) return true;
    const file = path.join(snapshotDir(latest), doc.name);
    return !existsSync(file) || readFileSync(file, 'utf8') !== docs.get(doc.name);
  });
  if (!changed.length) {
    console.log('no documentation changes since ' + latest);
    return;
  }

  let name = option('--date') || new Date().toISOString().slice(0, 10);
  if (existsSync(snapshotDir(name))) {
    const same = DOCS.every((doc) => {
      const file = path.join(snapshotDir(name), doc.name);
      return existsSync(file) && readFileSync(file, 'utf8') === docs.get(doc.name);
    });
    if (same) {
      console.log('snapshot ' + name + ' already has this content');
      return;
    }
    let suffix = 2;
    while (existsSync(snapshotDir(name + '-' + suffix))) suffix++;
    name += '-' + suffix;
  }

  const dir = snapshotDir(name);
  mkdirSync(dir, { recursive: true });
  const files = {};
  for (const doc of DOCS) {
    const text = docs.get(doc.name);
    writeFileSync(path.join(dir, doc.name), text);
    files[doc.name] = { sha256: sha256(text), bytes: Buffer.byteLength(text), url: doc.url };
  }
  writeFileSync(
    path.join(dir, 'meta.json'),
    JSON.stringify({ snapshot: name, fetchedAt: new Date().toISOString(), files }, null, 2) + '\n',
  );
  console.log('wrote ' + path.relative(ROOT, dir));
  console.log('changed: ' + changed.map((d) => d.name).join(', '));
}

function diff() {
  const names = snapshotNames();
  const positional = args.slice(1).filter((a) => !a.startsWith('--'));
  const from = positional[0] || names[names.length - 2];
  const to = positional[1] || names[names.length - 1];
  if (!from || !to) {
    console.error('need two snapshots; use: npm run site-docs -- list');
    process.exit(1);
  }
  if (!existsSync(snapshotDir(from)) || !existsSync(snapshotDir(to))) {
    console.error('unknown snapshot: ' + (!existsSync(snapshotDir(from)) ? from : to));
    process.exit(1);
  }
  console.log('diff ' + from + ' -> ' + to);
  for (const doc of DOCS) {
    const a = path.join(snapshotDir(from), doc.name);
    const b = path.join(snapshotDir(to), doc.name);
    if (!existsSync(a) && !existsSync(b)) continue;
    if (!existsSync(a)) {
      console.log('\n+++ ' + doc.name + ' added in ' + to);
      continue;
    }
    if (!existsSync(b)) {
      console.log('\n--- ' + doc.name + ' removed in ' + to);
      continue;
    }
    const run = spawnSync(
      'git',
      ['diff', '--no-index', '--unified=3', '--', path.relative(ROOT, a), path.relative(ROOT, b)],
      { cwd: ROOT, stdio: 'inherit' },
    );
    if (run.error) throw run.error;
    // git diff exits 1 when files differ, 0 when identical.
  }
}

function list() {
  const names = snapshotNames();
  if (!names.length) {
    console.log('no snapshots');
    return;
  }
  for (const name of names) {
    const metaFile = path.join(snapshotDir(name), 'meta.json');
    let note = '';
    if (existsSync(metaFile)) {
      try {
        const meta = JSON.parse(readFileSync(metaFile, 'utf8'));
        note = '  ' + (meta.note || meta.fetchedAt || '');
      } catch {}
    }
    console.log(name + note);
  }
}

if (command === 'snapshot') await snapshot();
else if (command === 'diff') diff();
else if (command === 'list') list();
else {
  console.error('usage: npm run site-docs -- <snapshot|diff|list>');
  process.exit(1);
}
