// Prints the analyzer's own help texts as JSON, so the manual's glossary and the line
// under each screen's name are always the ones the app shows.
import { build } from 'esbuild';

const bundle = await build({
  stdin: {
    contents: "export { HELP, COLHELP, TABHELP, glossName } from './src/analyzer/help/content.ts';",
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  write: false,
});
const texts = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
process.stdout.write(
  JSON.stringify({
    screens: texts.TABHELP,
    measures: texts.COLHELP.map(([pattern, text]) => [texts.glossName(pattern), text]),
    sections: texts.HELP.map(([pattern, text]) => [texts.glossName(pattern), ...text]),
  }),
);
