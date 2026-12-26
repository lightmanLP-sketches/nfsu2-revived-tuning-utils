// CSV output: the runs in this logger's canonical columns, and the corner table.
// Both go through the same flattened table descriptor the screen uses, so a table
// reads the same on screen, in a PDF and in a spreadsheet.
import { fromRuns } from '@nfsu2/common/telemetry/compat-out';
import { cell } from '../tables';

export function createCsv(deps) {
  const { selected, valid, corners, detail, cornerName, label, spd, unit, circuit } = deps;
  const { imageTables, msg, askFileName, saveFile, stampName } = deps;
  const { num, km } = deps;

    /* the answer to the name prompt, safe for a download, or null when cancelled */
    function askName(kind) {
      const entered = askFileName(stampName(kind, 'csv').replace(/\.csv$/i, ''));
      if (entered === null) return null; // User cancelled.
      const safeName = entered
        .trim()
        .replace(/\.csv$/i, '')
        .replace(/[\\/:*?\"<>|\x00-\x1f]/g, '-')
        .replace(/[. ]+$/g, '')
        .trim();
      if (!safeName) {
        msg('Please enter a valid file name.');
        return null;
      }
      return safeName + '.csv';
    }

    function saveCompatCsv() {
      const list = selected().length ? selected() : valid();
      if (!list.length) {
        msg('Load a recording first.');
        return;
      }
      const filename = askName('lap-recorder');
      if (!filename) return;
      return saveFile(filename, new Blob(['\ufeff' + fromRuns(list)], { type: 'text/csv' }));
    }

    function cornerCsvTable() {
      const rows = [];
      for (const c of corners())
        for (const s of selected()) {
          const d = detail(s, c.a, c.b);
          if (d)
            rows.push({
              cells: [
                String(c.n),
                cornerName(c),
                label(s),
                d.time.toFixed(3),
                num(spd(d.in), 1),
                num(spd(d.min), 1),
                num(spd(d.out), 1),
                d.brake == null ? '' : km(d.brake),
                d.full == null ? '' : km(d.full),
                km(c.a),
                km(c.b),
              ],
            });
        }
      return {
        cols: [
          'Number',
          'Corner',
          circuit() ? 'Lap' : 'Run',
          'Time s',
          'Entry ' + unit(),
          'Slowest ' + unit(),
          'Exit ' + unit(),
          'Brakes at km',
          'Full throttle at km',
          'Starts km',
          'Ends km',
        ],
        rows,
      };
    }
    function saveCsv(kind) {
      const filename = askName(kind);
      if (!filename) return;
      // a picture's table comes with its title in front
      const [, t] = kind === 'corners' ? ['', cornerCsvTable()] : imageTables()[kind]();
      const q = (v) => {
        v = String(v ?? '');
        return /[\",\n]/.test(v) ? '\"' + v.replace(/\"/g, '\"\"') + '\"' : v;
      };
      const rows = [
        t.cols.map((c) => (typeof c === 'object' ? c.t : c)),
        ...t.rows.map((r) => r.cells.map((c) => cell(c).t)),
      ];
      return saveFile(filename, new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
    }

  return { saveCompatCsv, saveCsv };
}
