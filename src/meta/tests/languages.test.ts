// Contract: ISSUE-0012 — the tools speak the languages of nfsu2.xyz and Bulgarian. Texts are
// written in English and looked up on their way to the reader, also those put together as the tools run.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { ENGLISH, LANGUAGES, nearestLanguage, resolveLanguage } from '@nfsu2/common/i18n/languages';
import { Messages } from '@nfsu2/common/i18n/Messages';
import { say, translator } from '@nfsu2/common/i18n/Translator';
import { speaking } from '@nfsu2/common/i18n/canvas';

type Translations = Record<string, string>;
const read = (file: string): Translations => JSON.parse(readFileSync(file, 'utf8'));
const others = Object.keys(LANGUAGES).filter((code) => code !== ENGLISH);
const valuesOf = (text: string): string => [...new Set(text.match(/\{\d+\}/g) ?? [])].sort().join();
const tagsOf = (text: string, slantOptional = false): string =>
  (text.match(/<\/?\w+>/g) ?? []).filter((tag) => !slantOptional || !/^<\/?i>$/.test(tag)).sort().join();

for (const folder of ['src/locales', 'src/user_manual/locales']) {
  const slantOptional = folder === 'src/user_manual/locales';
  test(`${folder}: a file for every language, the same texts in all of them, values and tags kept`, () => {
    assert.deepEqual(readdirSync(folder).filter((name) => name.endsWith('.json')).sort(), others.map((code) => `${code}.json`).sort());
    const texts = Object.keys(read(`${folder}/${others[0]}.json`));
    assert.ok(texts.length > 500);
    for (const code of others) {
      const translations = read(`${folder}/${code}.json`);
      assert.deepEqual(Object.keys(translations).filter((text) => !texts.includes(text)), [], `${code}: texts the others do not have`);
      for (const text of texts) {
        const translation = translations[text];
        assert.ok(translation?.trim(), `${code}: ${text}`);
        assert.equal(valuesOf(translation), valuesOf(text), `${code}: ${text}`);
        // slanted words are a matter of the language (there is no italic in Chinese or Japanese print), so the manual may leave them out
        assert.equal(tagsOf(translation, slantOptional), tagsOf(text, slantOptional), `${code}: ${text}`);
      }
    }
  });
}

test('the Live name stays Live in every language', () => {
  const manualKey = Object.keys(read('src/user_manual/locales/ru.json')).find((key) => key.startsWith('<b>Live</b> turns'))!;
  for (const code of others) {
    const ui = read(`src/locales/${code}.json`);
    assert.equal(ui.Live, 'Live', `${code}: Live label`);
    assert.match(ui['Live button'], /\bLive\b/, `${code}: Live button`);
    const manual = read(`src/user_manual/locales/${code}.json`);
    assert.match(manual[manualKey], /<b>Live<\/b>/, `${code}: manual Live button`);
  }
  for (const file of ['src/locales/ru.json', 'src/user_manual/locales/ru.json']) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /\u044d\u0444\u0438\u0440/i, `${file} must use Live`);
  }
});

test('the nearest language is found for a reader, a picked one wins', () => {
  assert.equal(nearestLanguage('de-AT'), 'de');
  assert.equal(nearestLanguage('pt'), 'pt-BR');
  assert.equal(nearestLanguage('zh-TW'), 'zh-Hant');
  assert.equal(nearestLanguage('xx'), null);
  assert.equal(resolveLanguage('auto', ['xx', 'bg-BG', 'en']), 'bg');
  assert.equal(resolveLanguage('fr', ['bg-BG']), 'fr');
  assert.equal(resolveLanguage('nonsense', ['xx']), ENGLISH);
});

const german = new Messages({
  'Best lap': 'Beste Runde',
  '{0} laps': '{0} Runden',
  '{0} of {1}': '{0} von {1}',
  '{0}{1} laps': '{0}{1} laps',
  'arrived {0} {1} slower': 'kam {0} {1} langsamer an',
  'left {0} {1} slower': 'kam {0} {1} langsamer heraus',
  'Tight {0}': 'Enge {0}',
  left: 'links',
  bar: 'Balken',
  'Sway bar': 'Stabilisator',
  '{0} {1} front': '{0} vorn {1}',
  'Lap {0} of {1}': 'Runde {0} (insgesamt {1} Runden)',
  'Click a column to sort.': 'Klick auf eine Spalte sortiert.',
  'Already as far as it goes: {0}.': 'Schon am Anschlag: {0}.',
  'softer springs': 'weichere Federn',
  'Tire grip': 'Reifengrip',
  Test: 'Prüfung',
  'Fastest lap {0} ({1})': 'Schnellste Runde {0} ({1})',
  'Race: {0} of {1}': 'Rennen: {0} von {1}',
  '<b>Try</b>: {0}.': '<b>Versuch</b>: {0}.',
  'less torque low in the revs; the game gives it to the rest': 'unten weniger Drehmoment; das Spiel gibt es dem Rest',
}, 'de');

test('a message is found as a whole, with values, in capitals, and put together from others', () => {
  const told: Array<[string, string]> = [
    ['Best lap', 'Beste Runde'],
    ['  Best lap ', ' Beste Runde '],
    ['BEST LAP', 'BESTE RUNDE'],
    ['12 laps', '12 Runden'],
    ['★ Best lap', '★ Beste Runde'],
    ['T4 Tight left · 0.29 km', 'T4 Enge links · 0.29 km'],
    ['arrived 14 km/h slower, left 27 km/h slower', 'kam 14 km/h langsamer an, kam 27 km/h langsamer heraus'],
    ['Fastest lap 49.50 s (Take · L1) · 2 laps', 'Schnellste Runde 49.50 s (Take · L1) · 2 Runden'],
    ['tire grip 10.00', 'Reifengrip 10.00'],
    ['sway bar 10.00 front', 'Stabilisator vorn 10.00'],
    ['Lap 1 of 2 · 7.81 km · Dec 19', 'Runde 1 (insgesamt 2 Runden) · 7.81 km · Dec 19'],
    ['Race: 1st of 4', 'Rennen: 1. von 4'],
    ['Arrived 14 km/h slower.', 'Kam 14 km/h langsamer an.'],
    ['Already as far as it goes: softer springs (0.05); softer springs (10.00).', 'Schon am Anschlag: weichere Federn (0.05); weichere Federn (10.00).'],
    ['<b>Try</b>: softer springs; less torque low in the revs; the game gives it to the rest.', '<b>Versuch</b>: weichere Federn; unten weniger Drehmoment; das Spiel gibt es dem Rest.'],
  ];
  for (const [english, translation] of told) assert.equal(german.translate(english), translation);
});

test('English is not left half translated, and names stay as they are', () => {
  for (const text of [
    'Two groups of laps compared, for example two tunes.',
    'Bellavista reverse - 240SX',
    '1test',
    '49.50 s',
  ]) assert.equal(german.translate(text), text);
  assert.equal(german.translate('Bellavista reverse - 240SX · Best lap'), 'Bellavista reverse - 240SX · Beste Runde');
});

test('every language finds the texts it has, whatever else they could be read as', () => {
  for (const code of others) {
    const translations = read(`src/locales/${code}.json`);
    const messages = new Messages(translations, code);
    for (const [english, translation] of Object.entries(translations)) if (!/\{\d+\}/.test(english)) assert.equal(messages.find(english), translation, `${code}: ${english}`);
  }
});

test('a picture is written and measured in the language, and English again after it', async () => {
  const written: string[] = [];
  const surface = speaking({
    fillText: (text: string) => { written.push(text); },
    strokeText: (text: string) => { written.push(text); },
    measureText: (text: string) => ({ width: text.length }) as TextMetrics,
  });
  await translator.use('de', async () => ({ 'Best lap': 'Beste Runde' }));
  surface.fillText('Best lap', 0, 0);
  assert.equal(surface.measureText('Best lap').width, 'Beste Runde'.length);
  assert.equal(say('Best lap\nBest lap'), 'Beste Runde\nBeste Runde');
  await translator.use('bg', async () => { throw new Error('offline'); });
  assert.equal(translator.language, ENGLISH);
  surface.fillText('Best lap', 0, 0);
  assert.deepEqual(written, ['Beste Runde', 'Best lap']);
});

test('the languages travel with every build of the tools', () => {
  for (const code of others) assert.ok(existsSync(`src/locales/${code}.json`));
  const build = readFileSync('src/meta/scripts/build.mjs', 'utf8');
  assert.match(build, /locales/);
});
