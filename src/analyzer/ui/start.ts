// The boot: the first paint of the look, then the recordings (an embedded report,
// the Blackbox iframe, or the saved library) are read in before the first refresh
// and render, plus the Blackbox iframe bridge itself: the message listener that
// takes a CSV from the game page and the Escape key that asks it to close.
// app.ts owns every binding this reads: the settings, the recordings and the route
// travel in as `sel`, the tab as `viewState`.
import type { Sel, View } from '../contracts';

type CreateStartDeps = {
  applyLook: any;
  readEmbedded: any;
  msg: any;
  $: any;
  document: any;
  EMBED: any;
  EMBED_MESSAGE: any;
  embedPost: any;
  setEmbedParentOrigin: any;
  store: any;
  /** read one take into a run, in slices, pausing between them */
  makeRun: (rec: any, pause: () => Promise<void>) => Promise<any>;
  /** hand the thread back between slices */
  breathe: () => Promise<void>;
  refresh: any;
  render: any;
  REPORT: any;
  load: any;
  toast: any;
  /** the teardown flag; not part of the selection struct, so it stays a plain dep */
  getTorn: any;
  /** the settings, the recordings and the route id it loads */
  sel: Sel;
  /** the tab it starts on */
  viewState: View;
};
export function createStart(deps: CreateStartDeps) {
  const { sel, viewState } = deps;
  const { applyLook, readEmbedded, msg, $, document, EMBED, EMBED_MESSAGE, embedPost } = deps;
  const { setEmbedParentOrigin, store, makeRun, breathe, refresh, render, REPORT, load, toast, getTorn } = deps;

  /* ================= start ================= */
  (async () => {
    applyLook();
    let recs;
    if (REPORT) {
      try {
        const data = await readEmbedded();
        if (getTorn()) return;
        Object.assign(sel.S, data.settings);
        recs = data.runs;
        sel.routeId = data.route;
      } catch (e) {
        if (getTorn()) return;
        msg('This report could not be opened in this browser.');
        return;
      }
      applyLook();
      for (const id of ['add', 'clearall', 'preset']) $(id).style.display = 'none';
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>[data-del],[data-gfiles],[data-act=restore]{display:none}</style>',
      );
      document
        .querySelector('header h1')
        .insertAdjacentHTML('beforeend', ' <span style="font-size:12px">shared report</span>');
    } else if (EMBED) {
      recs = [];
      viewState.tab = 'overview';
    } else {
      recs = (await store('readonly', (s) => s.getAll())) || [];
      if (getTorn()) return;
      viewState.tab = sel.S.tab || 'overview';
    }
    for (const rec of recs.sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (getTorn()) return;
      try {
        sel.ALL.push(await makeRun(rec, breathe));
      } catch (e) {
        msg('One saved recording could not be read and was skipped.');
      }
      await breathe();
    }
    if (getTorn()) return;
    if (!REPORT) sel.routeId = sel.S.route || null;
    refresh();
    render();
    if (EMBED) embedPost({ type: EMBED_MESSAGE.READY });
  })();

  /* ---------- Blackbox iframe bridge ---------- */
  if (EMBED) {
    window.addEventListener('message', async (event) => {
      if (event.source !== window.parent) return;
      if (!/^https:\/\/(?:[a-z0-9-]+\.)*nfsu2\.xyz(?::\d+)?$/i.test(event.origin)) return;
      const message = event.data;
      if (!message || typeof message !== 'object' || message.type !== EMBED_MESSAGE.TAKE) return;
      if (typeof message.csv !== 'string' || !message.csv.trim()) return;
      setEmbedParentOrigin(event.origin);
      const name = String(message.name || 'blackbox.csv').slice(0, 180);
      if (sel.ALL.some((run) => run.text === message.csv)) {
        embedPost({ type: EMBED_MESSAGE.LOADED, name });
        return;
      }
      embedPost({ type: EMBED_MESSAGE.LOADING, name });
      sel.ALL = [];
      sel.routeId = null;
      sel.carSel = 'all';
      try {
        await load([{ name, text: async () => message.csv }]);
        if (sel.ALL.some((run) => run.text === message.csv)) embedPost({ type: EMBED_MESSAGE.LOADED, name });
        else toast('The supplied CSV could not be loaded. Check that it is a Blackbox recording.');
      } catch (error) {
        toast(error && error.message ? error.message : 'Could not load the recording.');
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') embedPost({ type: EMBED_MESSAGE.CLOSE });
    });
  }
}
