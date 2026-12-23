// The three documents the analyzer can export: the summary, the full analysis and
// the corner-by-corner picture set. All of them paint through layout.ts.
const capitalized = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

export function createDocs(deps) {
  const { document_, withTheme, PW, M, theme, sectionWords, circuit, len, ref, refState } = deps;
  const { valid, segs, selected, corners, answers, library, fastest, at, detail, reasons } = deps;
  const { label, cornerName, unit, spd, num, km, series, diffChannel, startAffected, who, WHEELS } = deps;
  const { text, routeLine } = deps;
  const { drawMap, drawLines, closeupDraw, gripDraw, cover, lapBars, snapshots } = deps;
  const {
    boardTable,
    lapTimeTable,
    sectionTable,
    libraryTable,
    lossTable,
    consistencyTable,
    techTable,
    shiftTable,
    handlingTable,
    suspensionTable,
    setupTable,
    setupHistory,
    eventTable,
    groupPair,
    groupStatTable,
    groupSectionTable,
    groupSetupTable,
    groupVerdict,
    versusTable,
  } = deps.tables;
  const tips = deps.tips;

    function summaryDoc(kind) {
      return withTheme(() => {
        const d = document_(kind),
          top = [...valid()].sort((a, b) => a.time - b.time),
          list = top.slice(0, Math.min(4, top.length));
        if (!list.length) list.push(segs()[0]);
        cover(d, 'Summary', list.slice(0, 1));
        const toc = d.contents();
        d.page();
        d.table(
          boardTable(top.slice(0, 12), ['time', 'gap', 'top', 'avg', 'hits']),
          'Leaderboard',
          top.length > 12 ? 'Fastest 12 of ' + top.length + '.' : '',
        );
        d.table(lapTimeTable(), circuit() ? 'Lap times' : 'Run times', '', 11);
        d.table(sectionTable(top.slice(0, 8)), 'Section times', capitalized(sectionWords()) + ', seconds. Blue is fastest.', 11);
        const pair = groupPair();
        if (pair) {
          d.heading(pair[0].g.name + ' against ' + pair[1].g.name, '', 160);
          d.lines(groupVerdict(pair));
        }
        lapBars(d);
        d.heading('Speed around the ' + (circuit() ? 'lap' : 'route'), '', 220);
        d.legendRow(list);
        d.chart(
          'Speed (' + unit() + ')',
          series(list, (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) })),
          200,
        );
        snapshots(d, list);
        toc?.();
        return d;
      });
    }
    function fullDoc(kind) {
      return withTheme(() => {
        const d = document_(kind),
          sel = selected(),
          spdSeries = (l) => series(l, (s) => s.kmh).map((q) => ({ ...q, f: (x) => spd(q.f(x)) }));
        cover(d, 'Full analysis', sel);
        const toc = d.contents();
        d.page();
        d.table(boardTable(segs()), 'Leaderboard', 'All loaded ' + (circuit() ? 'laps' : 'runs') + '.');
        d.table(boardTable(segs(), ['thr', 'brk', 'coast', 'spin', 'taps', 'flips', 'g', 'us']), 'More measures', '', 11);
        d.table(lapTimeTable(), circuit() ? 'Lap times' : 'Run times', '', 11);
        if (library().length > 1) d.table(libraryTable(), 'Personal bests on every route');
        lapBars(d);
        d.table(sectionTable(), 'Section by section', capitalized(sectionWords()) + ', seconds.', 11);
        d.heading('Track sections', '', 460);
        d.block(420, (g, x, y, w, h) => drawMap(g, x, y, w, h, { mode: 'sect' }));
        d.heading('Where time is lost', '', 160);
        d.table(lossTable(sel, 14), '', '', 11);
        if (valid().length > 2) d.table(consistencyTable(), 'Consistency');
        d.page();
        d.heading('Charts', 'Selected laps, against distance.');
        d.legendRow(sel);
        d.chart('Speed (' + unit() + ')', spdSeries(sel), 170);
        if (refState() !== 'none')
          d.chart(
            'Time gap to ' + label(ref()) + ' (s), below 0 is ahead',
            sel.filter((s) => s !== ref()).map((s) => ({ color: s.color, f: diffChannel(ref(), s) })),
            130,
            true,
          );
        for (const [t, get, h] of [
          ['Throttle', (s) => s.c.throttle, 100],
          ['Brake', (s) => s.c.brake, 100],
          ['Steering', (s) => s.c.steer, 120],
          ['RPM', (s) => s.c.rpm, 130],
          ['Gear', (s) => s.c.gear, 110],
          ['Front tire side slip', (s) => s.slipF, 130],
          ['Rear tire side slip', (s) => s.slipR, 130],
          ['Slide angle (°)', (s) => s.c.slip_deg, 120],
          ['Nitrous left (bottles)', (s) => s.c.nitrous, 100],
        ])
          d.chart(t, series(sel, get), h);
        const list = corners(),
          g3 = (PW - 2 * M - 24) / 3;
        if (list.length) {
          d.page();
          d.heading('Corner close-ups', 'Square: braking starts. Circle: back to full throttle.');
          d.legendRow(sel);
          for (let i = 0; i < list.length; i += 3) {
            d.room(230);
            list.slice(i, i + 3).forEach((c) => d.mark('corner:' + c.n));
            d.block(230, (g, x, y) =>
              list.slice(i, i + 3).forEach((c, k) => {
                const px = x + k * (g3 + 12);
                g.strokeStyle = theme().line;
                g.strokeRect(px, y, g3, 230);
                closeupDraw(g, px, y + 16, g3, 214, c, sel);
                text(g, cornerName(c), px + 8, y + 17, 12, theme().fg, 700);
              }),
            );
          }
        }
        const t = tips();
        d.heading('Driving', '', 200);
        d.lines([t.title, ...(t.list.length ? t.list : ['No clear technique difference in these measures.'])]);
        d.table(techTable(segs()), 'Technique', '', 11);
        d.table(shiftTable(sel), 'Shift points', '', 11);
        d.table(handlingTable(sel), 'Handling balance');
        if (sel.every((s) => s.c['accel_x'] && s.c['accel_y'])) {
          d.heading('Grip circle', 'Dots near the edge use the most grip.', 300);
          const gl = sel.slice(0, 8),
            w = (PW - 2 * M - 36) / 4;
          for (let i = 0; i < gl.length; i += 4)
            d.block(250, (g, x, y) =>
              gl.slice(i, i + 4).forEach((s, k) => {
                text(g, label(s), x + k * (w + 12) + w / 2, y + 12, 11, s.color, 700, 'center');
                gripDraw(g, x + k * (w + 12), y + 14, w, 230, s);
              }),
            );
        }
        d.table(suspensionTable(segs()), 'Suspension');
        if (sel[0].c['wheel_susp_0'])
          for (const [n, w] of [
            ['Front', [0, 1]],
            ['Rear', [2, 3]],
          ] as [string, number[]][]) {
            const s = fastest(sel.filter((q) => q.complete)) || sel[0],
              v = w.map((i) => s.c['wheel_susp_' + i].map((q) => q * 1000));
            d.chart(
              n + ' suspension travel, mm (' + label(s) + ')',
              w.map((i, j) => ({ color: WHEELS[i][1], f: (x) => at(s, v[j], x) })),
              110,
            );
          }
        d.table(eventTable(sel), 'Events', '', 11);
        d.table(setupTable(), 'Setups and notes', '', 11);
        d.table(setupHistory(), 'Setup history', '', 11);
        const pair = groupPair();
        if (pair) {
          const [A, B] = pair,
            l = [A.best, B.best, A.avg, B.avg];
          d.page();
          d.heading(A.g.name + ' against ' + B.g.name, 'Best and average of each group.');
          d.lines(groupVerdict(pair));
          d.table(groupStatTable(pair), 'Best and average');
          d.table(groupSetupTable(pair), 'Setup differences');
          d.heading(
            'Group charts',
            'Solid: best. Dashed: average. Blue: ' + A.g.name + '. Orange: ' + B.g.name + '.',
            240,
          );
          d.chart('Speed (' + unit() + ')', spdSeries(l), 190);
          d.chart(
            'Time gap of the averages (s), above 0 means ' + B.g.name + ' is behind',
            [{ color: theme().fg, f: diffChannel(A.avg, B.avg) }],
            130,
            true,
          );
          for (const [t, get] of [
            ['Throttle', (s) => s.c.throttle],
            ['Brake', (s) => s.c.brake],
            ['Steering', (s) => s.c.steer],
            ['Rear tire side slip', (s) => s.slipR],
          ])
            d.chart(t, series(l, get), 110);
          d.table(groupSectionTable(pair), 'Group sections', '', 11);
          d.table(versusTable(A.avg, B.avg), 'Group corners (averages)', '', 11);
        }
        if (answers().length) {
          d.page();
          d.heading("Claude's analysis");
          for (const a of answers()) {
            d.lines([a.q]);
            d.lines(
              a.a
                .split('\n')
                .filter((x) => x.trim())
                .map((x) => x.replace(/^[#*\-• ]+/, '').replace(/\*\*/g, '')),
            );
          }
        }
        snapshots(d, sel.slice(0, 6));
        toc?.();
        return d;
      });
    }

    /* one block per corner: close-up, speed through it, and the numbers */
    function cornerDoc(kind, only) {
      return withTheme(() => {
        const d = document_(kind),
          list = only || corners(),
          sel = selected().slice(0, 8);
        const toc = only ? null : d.contents();
        d.page();
        d.heading(
          'Corner by corner',
          routeLine() + '. Square: braking starts. Circle: back to full throttle.',
          120,
          true,
        );
        d.legendRow(sel);
        for (const c of list) {
          const data = sel
            .map((s) => ({ s, d: detail(s, c.a, c.b) }))
            .filter((x) => x.d)
            .sort((a, b) => startAffected(a.s, c) - startAffected(b.s, c) || a.d.time - b.d.time);
          const fair = data.filter((x) => !startAffected(x.s, c)),
            top = fair[0],
            slow = fair[fair.length - 1],
            why =
              fair.length > 1 && slow.d.time - top.d.time > 0.05
                ? label(slow.s) +
                  ' loses ' +
                  (slow.d.time - top.d.time).toFixed(2) +
                  ' s to ' +
                  label(top.s) +
                  '. Why: ' +
                  reasons(slow.d, top.d) +
                  '.'
                : '';
          const t = {
            cols: [
              circuit() ? 'Lap' : 'Run',
              'Time s',
              'Entry ' + unit(),
              'Slowest ' + unit(),
              'Exit ' + unit(),
              'Brakes at',
              'Full throttle at',
            ],
            rows: data.map((x) => ({
              cells: [
                startAffected(x.s, c) ? { ...who(x.s), t: label(x.s) + ' (standing start)' } : who(x.s),
                x.d.time.toFixed(2),
                num(spd(x.d.in), 0),
                num(spd(x.d.min), 0),
                num(spd(x.d.out), 0),
                x.d.brake == null ? 'no brake' : km(x.d.brake) + ' km',
                x.d.full == null ? '–' : km(x.d.full) + ' km',
              ],
            })),
          };
          d.room(60 + 182 + 26 + data.length * 19);
          d.mark('corner:' + c.n);
          d.heading(cornerName(c), why, 100);
          d.block(170, (g, x, y, w) => {
            const half = (w - 14) / 2,
              a = Math.max(0, c.a - 70),
              b = Math.min(len(), c.b + 70);
            g.strokeStyle = theme().line;
            g.lineWidth = 1;
            g.strokeRect(x, y, half, 170);
            closeupDraw(g, x, y, half, 170, c, sel);
            text(g, 'Speed (' + unit() + ') through the corner', x + half + 14, y + 13, 12, theme().fg, 600);
            drawLines(
              g,
              x + half + 14,
              y + 20,
              half,
              150,
              series(sel, (s) => s.kmh).map((q) => ({ ...q, f: (v) => spd(q.f(v)) })),
              a,
              b,
            );
          });
          d.table(t, '', '', 10);
        }
        toc?.();
        return d;
      });
    }

    const DOCS = { summary: summaryDoc, full: fullDoc, corners: cornerDoc },
      DOCNAME = { summary: 'summary', full: 'full-analysis', corners: 'corners' };


  return { cornerDoc, DOCS, DOCNAME };
}
