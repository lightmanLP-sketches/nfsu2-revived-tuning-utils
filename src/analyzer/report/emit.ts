// Handing a finished document to the browser: one PNG, a PDF, or a zip of PNG pages
// when the report is taller than one picture.
import { exportLook } from './theme';

export function createEmit(deps) {
  const { docs, names, document, toBlob, makeZip, saveFile, stampName, theme, look, setTheme, pdf, picked, route } = deps;
  const { corners, allCorners, cornerSel, cornerDoc } = deps;

    async function saveCornerPicture() {
      const list = allCorners ? allCorners() : corners();
      const c = list[cornerSel()] || list[0],
        d = cornerDoc('png', [c]);
      await saveFile(stampName('corner-T' + (list.indexOf(c) + 1), 'png'), await toBlob(d.pages[0]));
    }
    async function savePdf(which) {
      const d = docs[which]('pdf');
      const keepTH = theme();
      look(exportLook(picked(), pdf()));
      let blob;
      try {
        blob = await d.pdf.blob(d.anchors, d.outline, 'Blackbox ' + which + ' - ' + route().name);
      } finally {
        setTheme(keepTH); // one throw must not leave the screen in the PDF palette
      }
      await saveFile(stampName(names[which], 'pdf'), blob);
    }
    /* store-only zip, for reports too tall for one picture */
    async function saveReportPng(which) {
      const d = docs[which]('png'),
        chunks = [],
        PER = 12;
      for (let i = 0; i < d.pages.length; i += PER) {
        const l = d.pages.slice(i, i + PER),
          cv = document.createElement('canvas');
        cv.width = l[0].width;
        cv.height = l.reduce((s, p) => s + p.height, 0);
        const c = cv.getContext('2d');
        let y = 0;
        for (const p of l) {
          c.drawImage(p, 0, y);
          y += p.height;
          p.width = 1;
        }
        chunks.push(await toBlob(cv));
        cv.width = 1;
      }
      const base = names[which];
      if (chunks.length === 1) return saveFile(stampName(base, 'png'), chunks[0]);
      const files = [];
      for (let i = 0; i < chunks.length; i++)
        files.push({ name: base + '-' + (i + 1) + '.png', data: new Uint8Array(await chunks[i].arrayBuffer()) });
      await saveFile(stampName(base + '-images', 'zip'), await makeZip(files));
    }

  return { saveCornerPicture, savePdf, saveReportPng };
}
