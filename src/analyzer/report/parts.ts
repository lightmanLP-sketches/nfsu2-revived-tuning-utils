// The three painted pieces every report shares: the cover, the bar chart of lap
// times and the freeze-frames of one run.
import { dateLanguage } from '@nfsu2/common/i18n/Translator';

export function createParts(deps) {
  const { PW, PH, M, text, wrapText, drawMap, drawRace, barsChart, fmtT, duration } = deps;
  const { theme, fastest, valid, ref, label, summaryTiles, routeLine, circuit, lapOrder, lapView } = deps;

    function cover(d, title, list) {
      d.page();
      const g = d.g(),
        best = fastest(valid());
      text(g, title, M, 74, 36, theme().fg, 700);
      text(g, routeLine() + ' · ' + new Date().toLocaleDateString(dateLanguage()), M, 100, 14, theme().dim);
      summaryTiles().forEach(([l, v, s], i) => {
        const x = M + (i * (PW - 2 * M)) / 4,
          w = (PW - 2 * M) / 4 - 12;
        g.strokeStyle = theme().line;
        g.strokeRect(x, 120, w, 92);
        text(g, l, x + 12, 142, 12, theme().dim);
        text(g, v, x + 12, 178, 30, theme().fg, 700);
        g.font = '11px system-ui';
        text(g, wrapText(g, s, w - 20)[0], x + 12, 200, 11, theme().dim);
      });
      drawMap(g, M, 228, PW - 2 * M, PH - 280, { lap: best || ref(), hits: list });
      text(
        g,
        'Track of ' + label(best || ref()) + ', coloured by speed (blue slow, red fast). Crosses: hard hits.',
        M,
        PH - 40,
        11,
        theme().dim,
      );
      d.y = PH;
    }
    const lapBars = (d) => {
      if (valid().length < 2) return;
      const lv = lapView(),
        ord = lapOrder() === 'time' ? ', fastest first' : ' in order',
        sub =
          lv === 'gap'
            ? 'Gap to the fastest in seconds.'
            : lv === 'avg'
              ? 'Average speed; taller is faster.'
              : 'In the order they were driven. Taller is faster.';
      d.heading((circuit() ? 'Lap times' : 'Run times') + ord, sub, 260);
      d.block(210, (g, x, y, w, h) => barsChart(g, w, h, x, y));
    };
    function snapshots(d, list) {
      d.page();
      d.heading(
        'The run, moment by moment',
        (list.length > 1 ? 'The selected laps started together. ' : '') +
          'A PDF cannot animate, so these are six freeze-frames. The replay page or video shows it moving.',
      );
      d.legendRow(list);
      const dur = duration(list),
        top = d.y,
        w = (PW - 2 * M - 24) / 3,
        hh = (PH - 40 - top - 20) / 2,
        g = d.g();
      for (let i = 0; i < 6; i++) {
        const x = M + (i % 3) * (w + 12),
          y = top + Math.floor(i / 3) * (hh + 12),
          t = (dur * (i + 1)) / 6;
        g.strokeStyle = theme().line;
        g.strokeRect(x, y, w, hh);
        drawRace(g, x, y, w, hh, list, t);
        text(g, fmtT(t), x + 10, y + 18, 13, theme().fg, 700);
      }
      d.y = PH;
    }

  return { cover, lapBars, snapshots };
}
