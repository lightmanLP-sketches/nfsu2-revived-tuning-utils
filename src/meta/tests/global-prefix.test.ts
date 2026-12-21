// Custom page globals and host hooks use the SLPTuningUtils_ prefix so they cannot
// collide with the game page's own window properties.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const GLOBALS = [
  'NFSU2Live', 'NFSU2Common', 'NFSU2Delta', 'NFSU2BestLap', 'NFSU2Rec', 'NFSU2Opts',
  'NFSU2Say', 'NFSU2Theme', 'NFSU2Addons', 'NFSU2AskFileName', 'NFSU2DeliverCsv',
  'NFSU2SaveFile', 'NFSU2_NO_LIVE', 'NFSU2_NO_STORE', 'NFSU2Feed',
];
const UNPREFIXED = new RegExp(`(?<!SLPTuningUtils_)(${GLOBALS.join('|')})\\b`);

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (dir === 'src' && entry.name === 'meta') continue; // tests and perf harnesses
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...sourceFiles(path));
    else if (/\.(ts|js|mjs)$/.test(entry.name)) out.push(path);
  }
  return out;
}

test('custom page globals all carry the SLPTuningUtils_ prefix', () => {
  for (const file of sourceFiles('src')) {
    const text = readFileSync(file, 'utf8');
    const found = text.match(UNPREFIXED);
    assert.equal(found, null, `${file}: unprefixed global ${found?.join(', ')}`);
  }
});
