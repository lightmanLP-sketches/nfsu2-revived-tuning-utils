// Pictures of tables and charts for the PNG buttons: one table on a canvas, the
// share card for a single lap, and the index of what can be saved.
export function createImages(deps) {
  const { withTheme, canvas, text, tableLayout, drawTable, drawLines, drawMap, at } = deps;
  const { stats, fastest, cardLap, theme, accent, sectionWords, valid, segs, circuit, len, curRoute } = deps;
  const { label, num, spd, unit, fmtT, routeLine, tables, saveFile, stampName, toBlob, notebookTable } = deps;
  const { boardTable, sectionTable, lapTimeTable, groupPair, groupStatTable } = tables;
  const { matrixTable } = deps;

    function tableImage(title, sub, t) {
      return withTheme(() => {
        const [, m] = canvas(10, 10);
        const L = tableLayout(m, t, 4000, 15);
        m.font = '600 15px system-ui';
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
        g.fillStyle = accent();
        g.fillRect(0, 0, natural + 48, 6);
        text(g, title, 24, 40, 24, theme().fg, 700);
        text(g, sub, 24, 62, 14, theme().dim);
        drawTable(g, t, 24, 78, natural, { size: 15 });
        text(g, 'Blackbox Analyzer · NFSU2.XYZ', 24, H + 100, 11, theme().dim);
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
    function shareCard(R) {
      return withTheme(() => {
        const [cv, g] = canvas(1200, 675, 1, theme().bg),
          s = stats(R),
          best = fastest(valid()) === R;
        g.fillStyle = accent();
        g.fillRect(0, 0, 1200, 8);
        text(g, R.car, 48, 78, 42, theme().fg, 700);
        text(g, curRoute().name.slice(0, 44) + ' · ' + label(R).slice(0, 34), 48, 112, 20, theme().dim);
        text(g, R.complete ? fmtT(R.time) : 'Incomplete', 48, 224, 96, theme().fg, 700);
        if (best) text(g, 'PERSONAL BEST', 52, 262, 22, accent(), 700);
        [
          ['Top speed', num(spd(s.top), 0) + ' ' + unit()],
          ['Average', num(spd(s.avg), 0) + ' ' + unit()],
          ['Full throttle', num(s.thr, 0) + '%'],
          ['Hard hits', String(s.hits)],
        ].forEach(([l, v], i) => {
          const x = 48 + (i % 2) * 230,
            y = 320 + Math.floor(i / 2) * 84;
          text(g, l, x, y, 18, theme().dim);
          text(g, v, x, y + 36, 32, theme().fg, 600);
        });
        drawMap(g, 560, 30, 600, 440, { lap: R, width: 7, plain: true });
        drawLines(g, 48, 480, 1100, 160, [{ color: accent(), f: (x) => spd(at(R, R.kmh, x)) }], 0, len());
        text(g, 'Blackbox Analyzer · NFSU2.XYZ', 48, 662, 13, theme().dim);
        return cv;
      });
    }
    async function savePng(kind) {
      if (kind === 'card') {
        return saveFile(stampName('card', 'png'), await toBlob(shareCard((cardLap && cardLap()) || fastest(valid()) || segs()[0])));
      }
      const [title, t] = imageTables[kind]();
      await saveFile(stampName(kind, 'png'), await toBlob(tableImage(title, routeLine(), t)));
    }

  return { imageTables, shareCard, savePng };
}
