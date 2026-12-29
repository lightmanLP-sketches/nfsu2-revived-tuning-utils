// The standalone copy of the analyzer with the loaded runs inside it: one self
// contained web page, and the reader for the same page.
import { translator } from '@nfsu2/common/i18n/Translator';

export function createReportPage(deps) {
  const { $, SHELL, record, all, routeId, settings, saveFile, stampName } = deps;

    async function reportPage() {
      const json = JSON.stringify({
        settings: { ...settings(), preset: '', raceSheets: [], driverName: '', language: translator.language },
        route: routeId(),
        runs: all().map((r) => ({
          ...record(r),
          text: r.text.replace(/-?\d+\.\d{5,}(e-?\d+)?/g, (m) => String(+(+m).toFixed(4))),
        })),
      });
      const gz = new Uint8Array(
        await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(),
      );
      let bin = '';
      for (let i = 0; i < gz.length; i += 32768) bin += String.fromCharCode.apply(null, gz.subarray(i, i + 32768));
      const tag = 'scr' + 'ipt';
      return (
        '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Blackbox report</title>\n<style id="css">' +
        $('css').textContent +
        '</style>\n</head>\n<body>\n' +
        SHELL +
        '\n<' +
        tag +
        ' id="embedded" type="text/plain">' +
        btoa(bin) +
        '</' +
        tag +
        '>\n<' +
        tag +
        ' id="messages" type="application/json">' +
        (translator.current ? JSON.stringify(translator.current.messages).replace(/</g, '\\u003c') : '') +
        '</' +
        tag +
        '>\n<' +
        tag +
        ' id="app">' +
        $('app').textContent +
        '</' +
        tag +
        '>\n</body>\n</html>\n'
      );
    }
    const saveReport = async () =>
      saveFile(stampName('interactive-report', 'html'), new Blob([await reportPage()], { type: 'text/html' }));
    async function readEmbedded() {
      const bin = atob($('embedded').textContent),
        b = new Uint8Array(bin.length);
      for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
      return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
    }

  return { saveReport, readEmbedded };
}
