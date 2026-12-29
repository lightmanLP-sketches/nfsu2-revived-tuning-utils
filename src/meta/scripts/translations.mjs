// What the languages still miss: `npm run translations` (or `npm run translations -- de` for one).
// Lists the texts of the tools without a translation, and translations of texts that are gone.
// A text without a translation shows in English, so this is a list of work, not a check that fails.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectMessages } from './messages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const folder = path.join(root, 'src/locales');
const asked = process.argv.slice(2);
const texts = new Map(Object.values(collectMessages(root)).flatMap((messages) => [...messages]));

for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.json')).sort()) {
  const language = path.basename(file, '.json');
  if (asked.length && !asked.includes(language)) continue;
  const translations = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
  const missing = [...texts].filter(([text]) => !(text in translations));
  const gone = Object.keys(translations).filter((text) => !texts.has(text));
  console.log(`${language}: ${texts.size - missing.length} of ${texts.size} texts, ${missing.length} missing, ${gone.length} no longer used`);
  if (!asked.length) continue;
  for (const [text, source] of missing) console.log(`  missing  ${JSON.stringify(text)}  (${source})`);
  for (const text of gone) console.log(`  unused   ${JSON.stringify(text)}`);
}
