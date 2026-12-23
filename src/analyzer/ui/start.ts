// The boot: the first paint of the look, then the recordings (an embedded report,
// the Blackbox iframe, or the saved library) are read in before the first refresh
// and render, plus the Blackbox iframe bridge itself: the message listener that
// takes a CSV from the game page and the Escape key that asks it to close.
// app.ts owns every binding this reads: the settings, the recordings and the route
// travel in as `sel`, the tab as `viewState`.
import { BLACKBOX_VERSION } from '../../blackbox/version';
import { CREDITS } from '../credits';
import { BRAND_SVG } from '../help/content';
import type { Action, ElementLookup, Sel, StateFlag, View } from '../contracts';
import type { Settings, StoredRun } from '../model';

type CreateStartDeps = {
  applyLook: Action;
  readEmbedded: () => Promise<{ settings: Partial<Settings>; runs: StoredRun[]; route: string | null }>;
  msg: (text: string) => void;
  $: ElementLookup;
  document: Document;
  EMBED: boolean;
  EMBED_MESSAGE: { TAKE: string; READY: string; CLOSE: string; LOADING: string; LOADED: string };
  embedPost: (message: { type: string; [key: string]: unknown }) => void;
  setEmbedParentOrigin: (origin: string) => void;
  setThemeFromHost: (theme: unknown, custom?: unknown) => void;
  store: (mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest | void) => Promise<unknown>;
  /** read one take into a run, in slices, pausing between them */
  makeRun: (rec: StoredRun, pause: () => Promise<void>) => Promise<import('../model').Run>;
  /** hand the thread back between slices */
  breathe: () => Promise<void>;
  refresh: Action;
  render: Action;
  REPORT: boolean;
  load: (files: Array<{ name: string; text: () => Promise<string> }>) => Promise<void>;
  toast: (text: string) => void;
  /** says once what a new version brings */
  tellWhatsNew: Action;
  /** the teardown flag; not part of the selection struct, so it stays a plain dep */
  getTorn: StateFlag;
  /** the settings, the recordings and the route id it loads */
  sel: Sel;
  /** the tab it starts on */
  viewState: View;
};
export function createStart(deps: CreateStartDeps) {
  const { sel, viewState } = deps;
  const { applyLook, readEmbedded, msg, $, document, EMBED, EMBED_MESSAGE, embedPost } = deps;
  const { setEmbedParentOrigin, setThemeFromHost, store, makeRun, breathe, refresh, render, REPORT, load, toast, getTorn } = deps;

  /* ================= start ================= */
  (async () => {
    applyLook();
    ($('drop').querySelector('.dropcredit') as HTMLElement).textContent = `BLACKBOX ${BLACKBOX_VERSION} · by ${CREDITS}`;
    const logo = document.querySelector('header h1 .logo');
    if (logo) logo.innerHTML = BRAND_SVG;
    // the charts are drawn with the page's font: they wait until it is there
    await Promise.all([document.fonts?.load('500 14px BBX'), document.fonts?.load('800 14px BBX')]).catch(() => undefined);
    let recs: StoredRun[];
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
      recs = ((await store('readonly', (s) => s.getAll())) as StoredRun[] | undefined) || [];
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
    else if (!REPORT) deps.tellWhatsNew();
  })();

  /* ---------- Blackbox iframe bridge ---------- */
  window.addEventListener('nfsu2-blackbox-set-theme', (event) => {
    const detail = (event as CustomEvent).detail || {};
    setThemeFromHost(detail.theme, detail.custom);
  });

  if (EMBED) {
    window.addEventListener('message', async (event) => {
      if (event.source !== window.parent) return;
      const siteOrigin = /^https:\/\/(?:[a-z0-9-]+\.)*nfsu2\.xyz(?::\d+)?$/i.test(event.origin);
      const extensionOrigin = location.protocol === 'chrome-extension:' && event.origin === location.origin;
      if (!siteOrigin && !extensionOrigin) return;
      const message = event.data as { type?: string; csv?: unknown; name?: unknown; theme?: unknown; custom?: unknown } | null;
      if (!message || typeof message !== 'object') return;
      if (message.type === 'nfsu2-blackbox-set-theme') {
        setThemeFromHost(message.theme, message.custom);
        return;
      }
      if (message.type !== EMBED_MESSAGE.TAKE) return;
      if (typeof message.csv !== 'string' || !message.csv.trim()) return;
      const csv = message.csv;
      setEmbedParentOrigin(event.origin);
      const name = String(message.name || 'blackbox.csv').slice(0, 180);
      if (sel.ALL.some((run) => run.text === csv)) {
        embedPost({ type: EMBED_MESSAGE.LOADED, name });
        return;
      }
      embedPost({ type: EMBED_MESSAGE.LOADING, name });
      sel.ALL = [];
      sel.routeId = null;
      sel.carSel = 'all';
      try {
        await load([{ name, text: async () => csv }]);
        if (sel.ALL.some((run) => run.text === csv)) embedPost({ type: EMBED_MESSAGE.LOADED, name });
        else toast('The supplied CSV could not be loaded. Check that it is a Blackbox recording.');
      } catch (error) {
        const e = error as { message?: string };
        toast(e && e.message ? e.message : 'Could not load the recording.');
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') embedPost({ type: EMBED_MESSAGE.CLOSE });
    });
  }
}
