// Backup and restore: every loaded run plus the groups, as one zip with a JSON file
// inside, and the reader for it.
export function createBackup(deps) {
  const { groups, all, keep, saveFile, stampName, makeZip, record } = deps;

    async function saveBackup() {
      const parts = ['{"app":"blackbox-analyzer","version":2,"groups":' + JSON.stringify(groups()) + ',"runs":['];
      all().forEach((r, i) => parts.push((i ? ',' : '') + JSON.stringify(record(r))));
      parts.push(']}');
      const json = new Uint8Array(await new Blob(parts).arrayBuffer());
      return saveFile(stampName('backup', 'zip'), await makeZip([{ name: 'blackbox-backup.json', data: json }], true));
    }
    /* reads the first file of a zip that this app wrote */
    async function unzipText(file) {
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
    function fromBackup(txt) {
      let data;
      try {
        data = JSON.parse(txt);
      } catch (e) {
        throw new Error('That backup file is damaged');
      }
      if (data.app !== 'blackbox-analyzer' || !Array.isArray(data.runs))
        throw new Error('That JSON file is not a Blackbox backup');
      for (const g of data.groups || []) {
        const mine = groups().find((x) => x.id === g.id);
        if (!mine) groups().push(g);
        else if (!mine.keys.length) {
          mine.keys = g.keys;
          mine.name = g.name;
        }
      }
      keep();
      return data.runs;
    }

  return { saveBackup, unzipText, fromBackup };
}
