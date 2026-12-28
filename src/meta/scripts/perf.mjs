// Bundle and run the performance harnesses in `src/meta/perf/`.
// Usage:
//   npm run perf -- pipeline <file.csv> [file.csv ...]
//   npm run perf -- parse <file.csv>
//   npm run perf -- parity [out.json]
//   npm run perf -- diff-parity <a.json> <b.json>
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';

const [name, ...args] = process.argv.slice(2);
const scripts = new Set(['pipeline', 'parse', 'parity', 'diff-parity', 'compat', 'recorder']);
if (!name || !scripts.has(name)) {
  console.error('usage: npm run perf -- <' + [...scripts].join('|') + '> [args...]');
  process.exit(1);
}
const out = '.tmp/perf';
mkdirSync(out, { recursive: true });
const outfile = out + '/' + name + '.mjs';
await build({
  entryPoints: ['src/meta/perf/' + name + '.ts'],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  define: { __PROFILE__: 'false', __TARGET__: JSON.stringify('extension') },
  logLevel: 'warning',
});
const run = spawnSync(process.execPath, [outfile, ...args], { stdio: 'inherit' });
process.exit(run.status ?? 1);
