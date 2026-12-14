// Delivering a file: the host hook the widget sandbox provides, the assistant's
// downloads handle when the page runs inside Claude, and a plain anchor otherwise.
export function createSaveHost(deps) {
  const { document, msg } = deps;
  let dl = null;
  // A host without downloads (the in-app widget sandbox stages files instead, and
  // cannot open a prompt) can answer the file name and take the file over.
  function askFileName(suggested) {
    // host hooks the widget sandbox injects; not part of lib.dom
    const w = window as any;
    const host = typeof window !== 'undefined' ? w.NFSU2AskFileName : null;
    return typeof host === 'function' ? host(suggested) : window.prompt('Enter a file name for the CSV:', suggested);
  }
  async function saveFile(filename, blob) {
    const w = window as any;
    const host = typeof window !== 'undefined' ? w.NFSU2SaveFile : null;
    if (typeof host === 'function') return host(filename, blob);
    try {
      if (w.claude && w.claude.use) {
        dl = dl || (await w.claude.use('downloads'));
        if (!dl) {
          msg('This view cannot save files. Use the offline copy for that.');
          return;
        }
        await dl.save({ filename, data: blob });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          URL.revokeObjectURL(a.href);
          a.remove();
        }, 8000);
      }
      msg('Saved ' + filename);
    } catch (e) {
      if (e && e.code !== 'declined') msg('Could not save the file' + (e && e.message ? ': ' + e.message : '.'));
    }
  }
  const stampName = (what, ext) => 'blackbox-' + what + '-' + new Date().toISOString().slice(0, 10) + '.' + ext;

  return { askFileName, saveFile, stampName };
}
