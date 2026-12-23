// Pictures of tables and charts for the PNG buttons: one table on a canvas, the
// share card for a single lap, and the index of what can be saved.
import { CREDITS } from '../credits';
import { ShareCard } from './share-card';

export function createImages(deps) {
  const { withTheme, canvas, text, tableLayout, drawTable } = deps;
  const { fastest, cardLap, theme, sectionWords, valid, segs, circuit } = deps;
  const { label, fmtT, routeLine, tables, saveFile, stampName, toBlob, notebookTable } = deps;
  const card = new ShareCard(deps);
  const { boardTable, sectionTable, lapTimeTable, groupPair, groupStatTable } = tables;
  const { matrixTable } = deps;

    function tableImage(title, sub, t) {
      return withTheme(() => {
        const [, m] = canvas(10, 10);
        const L = tableLayout(m, t, 4000, 15);
        m.font = '600 15px BBX,system-ui';
        const natural = Math.min(
          2200,
          Math.max(
            760,
            t.cols.reduce((s, c, j) => {
              let w = m.measureText(typeof c === 'object' ? c.t : c).width;
              for (const r of L.rows) if (r[j]) w = Math.max(w, Math.min(520, m.measureText(r[j].t).width + 14));
              return s + w + 24;
            }, 0),
          ),
        );
        const [, mm] = canvas(10, 10);
        const H = drawTable(mm, t, 0, 0, natural, { size: 15 }).h;
        const [cv, g] = canvas(natural + 48, H + 110, 2, theme().bg);
        g.fillStyle = theme().accent;
        g.fillRect(0, 0, natural + 48, 6);
        text(g, title, 24, 40, 24, theme().fg, 700);
        text(g, sub, 24, 62, 14, theme().dim);
        drawTable(g, t, 24, 78, natural, { size: 15 });
        text(g, 'BLACKBOX · NFSU2.XYZ · by ' + CREDITS, 24, H + 100, 11, theme().dim);
        return cv;
      });
    }

    const imageTables = {
      matrix: () => ['Compare all (seconds)', matrixTable()],
      board: () => ['Leaderboard', boardTable(valid())],
      sections: () => ['Section by section (' + sectionWords() + ', seconds)', sectionTable()],
      laps: () => [circuit() ? 'Lap times' : 'Run times', lapTimeTable()],
      groups: () => {
        const p = groupPair();
        return [p[0].g.name + ' against ' + p[1].g.name, groupStatTable(p)];
      },
      notebook: () => ['Tuning history', notebookTable()],
    };
    const shareCard = (lap) => withTheme(() => card.draw(lap));
    async function savePng(kind) {
      if (kind === 'card') {
        const lap = cardLap() || fastest(valid()) || segs()[0];
        const words = 'blackbox-card ' + label(lap) + (lap.complete ? ' ' + fmtT(lap.time).replace(':', 'm') : '');
        return saveFile(words.replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim() + '.png', await toBlob(shareCard(lap)));
      }
      const [title, t] = imageTables[kind]();
      await saveFile(stampName(kind, 'png'), await toBlob(tableImage(title, routeLine(), t)));
    }

  return { imageTables, shareCard, savePng };
}
