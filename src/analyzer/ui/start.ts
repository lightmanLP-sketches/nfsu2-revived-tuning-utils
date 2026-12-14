// The boot: the first paint of the look, then the recordings (an embedded report,
// the Blackbox iframe, or the saved library) are read in before the first refresh
// and render, plus the Blackbox iframe bridge itself: the message listener that
// takes a CSV from the game page and the Escape key that asks it to close.
// app.ts owns every binding this reads, so the ones it reassigns come in as
// accessors.
type CreateStartDeps = {
  applyLook: any;
  readEmbedded: any;
  msg: any;
  getS: any;
  getRouteId: any;
  setRouteId: any;
  $: any;
  document: any;
  EMBED: any;
  EMBED_MESSAGE: any;
  embedPost: any;
  setEmbedParentOrigin: any;
  store: any;
  getALL: any;
  setALL: any;
  makeRun: any;
  refresh: any;
  render: any;
  getTab: any;
  setTab: any;
  REPORT: any;
  load: any;
  toast: any;
  setCarSel: any;
  getTorn: any;
};
export function createStart(deps: CreateStartDeps) {
  const {
    applyLook,
    readEmbedded,
    msg,
    getS,
    getRouteId,
    setRouteId,
    $,
    document,
    EMBED,
    EMBED_MESSAGE,
    embedPost,
    setEmbedParentOrigin,
    store,
    getALL,
    setALL,
    makeRun,
    refresh,
    render,
    getTab,
    setTab,
    REPORT,
    load,
    toast,
    setCarSel,
    getTorn,
  } = deps;

  /* ================= start ================= */
  (async () => {
    applyLook();
    let recs;
    if (REPORT) {
      try {
        const data = await readEmbedded();
        if (getTorn()) return;
        Object.assign(getS(), data.settings);
        recs = data.runs;
        setRouteId(data.route);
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
      setTab('overview');
    } else {
      recs = (await store('readonly', (s) => s.getAll())) || [];
      if (getTorn()) return;
      setTab(getS().tab || 'overview');
    }
    for (const rec of recs.sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (getTorn()) return;
      try {
        getALL().push(makeRun(rec));
      } catch (e) {
        msg('One saved recording could not be read and was skipped.');
      }
      await new Promise((r) => setTimeout(r));
    }
    if (getTorn()) return;
    if (!REPORT) setRouteId(getS().route || null);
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
      if (getALL().some((run) => run.text === message.csv)) {
        embedPost({ type: EMBED_MESSAGE.LOADED, name });
        return;
      }
      embedPost({ type: EMBED_MESSAGE.LOADING, name });
      setALL([]);
      setRouteId(null);
      setCarSel('all');
      try {
        await load([{ name, text: async () => message.csv }]);
        if (getALL().some((run) => run.text === message.csv)) embedPost({ type: EMBED_MESSAGE.LOADED, name });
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
