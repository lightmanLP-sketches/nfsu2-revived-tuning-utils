// Backup and restore: every loaded run plus the groups, as one zip with a JSON file
// inside, and the reader for it.
import type { Action } from '../contracts';
import type { Run, Settings, StoredRun, TuneGroup } from '../model';
import type { ZipFile } from './blob';
import { takeSettings } from '../settings/personal';

type BackupDeps = {
  groups: () => TuneGroup[];
  all: () => Run[];
  keep: Action;
  saveFile: (filename: string, blob: Blob) => Promise<unknown>;
  stampName: (what: string, ext: string) => string;
  makeZip: (files: ZipFile[], compress?: boolean) => Promise<Blob>;
  record: (run: Run) => StoredRun;
  settings?: () => Settings;
  DEF?: Settings;
  onSettings?: Action;
};

export function createBackup(deps: BackupDeps) {
  const { groups, all, keep, saveFile, stampName, makeZip, record } = deps;
  const { settings, DEF, onSettings } = deps;

    async function saveBackup() {
      const S = settings ? settings() : ({ manual: {}, refs: {} } as Partial<Settings>);
      const parts = [
        '{"app":"blackbox-analyzer","version":2,"groups":' +
          JSON.stringify(groups()) +
          ',"manual":' +
          JSON.stringify(S.manual || {}) +
          ',"refs":' +
          JSON.stringify(S.refs || {}) +
          ',"runs":[',
      ];
      all().forEach((r, i) => parts.push((i ? ',' : '') + JSON.stringify(record(r))));
      parts.push(']}');
      const json = new Uint8Array(await new Blob(parts).arrayBuffer());
      return saveFile(stampName('backup', 'zip'), await makeZip([{ name: 'blackbox-backup.json', data: json }], true));
    }
    /* reads the first file of a zip that this app wrote */
    async function unzipText(file: File): Promise<string> {
      const h = new DataView(await file.slice(0, 30).arrayBuffer());
      if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50)
        throw new Error(file.name + ' is not a Blackbox backup');
      const method = h.getUint16(8, true),
        size = h.getUint32(18, true),
        start = 30 + h.getUint16(26, true) + h.getUint16(28, true),
        body = file.slice(start, start + size);
      return method === 8
        ? new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text()
        : body.text();
    }
    function fromBackup(txt: string): StoredRun[] {
      let data: {
        app?: unknown;
        kind?: unknown;
        settings?: unknown;
        mine?: unknown;
        manual?: unknown;
        refs?: unknown;
        runs?: unknown;
        groups?: unknown;
      };
      try {
        data = JSON.parse(txt);
      } catch (e) {
        throw new Error('That backup file is damaged');
      }
      if (data && data.app === 'blackbox-analyzer' && data.kind === 'settings') {
        if (settings && DEF) takeSettings(settings(), data.settings, DEF);
        if (settings && data.mine && typeof data.mine === 'object' && !Array.isArray(data.mine))
          settings().mine = { ...(settings().mine || {}), ...(data.mine as Record<string, unknown>) };
        keep();
        onSettings?.();
        return [];
      }
      // files of the recorder belong there: say where
      if (data?.kind === 'nfsu2-blackbox-settings')
        throw new Error("That is the recorder's settings file: load it in the recorder (⚙ → Settings file → Import)");
      if (data?.kind === 'nfsu2-blackbox-delta')
        throw new Error('That is a delta times backup: load it in the live telemetry (⚙ → Delta times → Restore delta times)');
      if (data?.app !== 'blackbox-analyzer' || !Array.isArray(data.runs))
        throw new Error('That JSON file is not a Blackbox backup or a race sheet');
      if (settings) {
        const byId = (value: unknown): Record<string, unknown> =>
          Object.fromEntries(
            Object.entries(value && typeof value === 'object' ? value : {}).filter(([k]) => /^[\w.:-]{1,80}$/.test(k)),
          );
        const S = settings();
        S.manual = { ...(byId(data.manual) as unknown as Settings['manual']), ...(S.manual || {}) };
        S.refs = { ...byId(data.refs), ...(S.refs || {}) };
      }
      for (const g of (data.groups || []) as TuneGroup[]) {
        const mine = groups().find((x) => x.id === g.id);
        if (!mine) groups().push(g);
        else if (!mine.keys.length) {
          mine.keys = g.keys;
          mine.name = g.name;
        }
      }
      keep();
      return data.runs as StoredRun[];
    }

  return { saveBackup, unzipText, fromBackup };
}
