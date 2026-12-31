// The boot: the first paint of the look, then the recordings (an embedded report,
// the Blackbox iframe, or the saved library) are read in before the first refresh
// and render, plus the Blackbox iframe bridge itself: the message listener that
// takes a CSV from the game page and the Escape key that asks it to close.
// app.ts owns every binding this reads: the settings, the recordings and the route
// travel in as `sel`, the tab as `viewState`.
import { ANALYZER_VERSION } from '../version';
import { CREDITS } from '../credits';
import { BRAND_SVG } from '../help/content';
import type { Action, ElementLookup, Sel, StateFlag, View } from '../contracts';
import type { Settings, StoredRun } from '../model';
import type { RecordStore } from '@nfsu2/common/storage/RecordStore';
import type { LoadFile } from './loading';
import type { JobOptions } from './busy';
import type { TelemetryTake } from '@nfsu2/common/telemetry/compat/format/schema/TelemetrySchema';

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
  setThemeFromHost: (theme: unknown, custom?: unknown, language?: unknown) => void;
  records: RecordStore<StoredRun>;
  /** read one take into a run, in slices, pausing between them */
  makeRun: (rec: StoredRun, pause: () => Promise<void>) => Promise<import('../model').Run>;
  /** hand the thread back between slices */
  breathe: () => Promise<void>;
  refresh: Action;
  render: Action;
  /** works out, in slices, what the next drawing needs */
  prepareScreen: () => Promise<void>;
  REPORT: boolean;
  load: (files: LoadFile[]) => Promise<void>;
  toast: (text: string) => void;
  job: (text: string, options?: JobOptions) => void;
  /** says once what a new version brings */
  tellWhatsNew: Action;
  /** the teardown flag; not part of the selection struct, so it stays a plain dep */
  getTorn: StateFlag;
  /** the settings, the recordings and the route id it loads */
  sel: Sel;
  /** the tab it starts on */
  viewState: View;
};
function liveTakeOf(value: unknown): TelemetryTake | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as { columns?: unknown; n?: unknown; sourceName?: unknown; infoRows?: unknown };
  if (!candidate.columns || typeof candidate.columns !== 'object' || typeof candidate.n !== 'number' || candidate.n < 2) return null;
  return {
    columns: candidate.columns as TelemetryTake['columns'],
    n: candidate.n,
    sourceName: typeof candidate.sourceName === 'string' ? candidate.sourceName : undefined,
    infoRows: Array.isArray(candidate.infoRows) ? candidate.infoRows.filter((row): row is number => typeof row === 'number') : undefined,
  };
}

export function createStart(deps: CreateStartDeps) {
  const { sel, viewState } = deps;
  const { applyLook, readEmbedded, msg, $, document, EMBED, EMBED_MESSAGE, embedPost } = deps;
  const { setEmbedParentOrigin, setThemeFromHost, records, makeRun, breathe, refresh, render, REPORT, load, toast, job, getTorn } = deps;

  /* ================= start ================= */
  (async () => {
    applyLook();
    ($('drop').querySelector('.dropcredit') as HTMLElement).textContent = `BLACKBOX Analyzer ${ANALYZER_VERSION} · by ${CREDITS}`;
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
      for (const id of ['add', 'clearall', 'preset', 'language']) {
        const el = $(id);
        el.style.display = 'none';
        if (id === 'language') el.closest('.langpick')?.setAttribute('style', 'display:none');
      }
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
      viewState.loadingRecords = true;
      recs = await records.list();
      if (getTorn()) return;
      if (!viewState.loadingRecords) return;
      viewState.tab = sel.S.tab || 'overview';
    }
    const lastRoute = REPORT ? null : sel.S.route || null;
    const isInOrder = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);
    recs.sort(isInOrder);
    // a route goes by the id of its first recording: with that one the last screen is back at once
    const first = recs.findIndex((rec) => rec.id === lastRoute);
    if (first > 0) recs.unshift(...recs.splice(first, 1));
    let isStopped = false;
    const isCancelled = (): boolean => !viewState.loadingRecords;
    for (const [i, rec] of recs.entries()) {
      if (getTorn()) return;
      if (isStopped) break;
      if (isCancelled()) {
        job('');
        return;
      }
      try {
        sel.ALL.push(await makeRun(rec, breathe));
      } catch (e) {
        msg('One saved recording could not be read and was skipped.');
      }
      if (getTorn()) return;
      if (isCancelled()) {
        job('');
        return;
      }
      if (i === recs.length - 1) break;
      if (!i && first >= 0) {
        sel.routeId = lastRoute;
        refresh();
        await deps.prepareScreen();
        if (getTorn()) return;
        if (isCancelled()) {
          job('');
          return;
        }
        render();
      }
      job(`Loading ${i + 2} of ${recs.length} saved recordings…`, { stop: () => (isStopped = true) });
    }
    job('');
    if (isStopped) msg('Stopped. The recordings that were not read are still saved: reload the page for them.');
    sel.ALL.sort(isInOrder);
    // the route picked while the others were being read stays
    if (!REPORT) sel.routeId = sel.routeId || lastRoute;
    refresh();
    await deps.prepareScreen();
    if (getTorn()) return;
    if (isCancelled()) return;
    render();
    if (EMBED) embedPost({ type: EMBED_MESSAGE.READY });
    else if (!REPORT) deps.tellWhatsNew();
  })().finally(() => {
    viewState.loadingRecords = false;
  });

  /* ---------- Blackbox iframe bridge ---------- */
  window.addEventListener('nfsu2-blackbox-set-theme', (event) => {
    const detail = (event as CustomEvent).detail || {};
    setThemeFromHost(detail.theme, detail.custom, detail.language);
  });

  if (EMBED) {
    window.addEventListener('message', async (event) => {
      if (event.source !== window.parent) return;
      const siteOrigin = /^https:\/\/(?:[a-z0-9-]+\.)*nfsu2\.xyz(?::\d+)?$/i.test(event.origin);
      const extensionOrigin = location.protocol === 'chrome-extension:' && event.origin === location.origin;
      if (!siteOrigin && !extensionOrigin) return;
      const message = event.data as { type?: string; csv?: unknown; take?: unknown; name?: unknown; theme?: unknown; custom?: unknown; language?: unknown } | null;
      if (!message || typeof message !== 'object') return;
      if (message.type === 'nfsu2-blackbox-set-theme') {
        setThemeFromHost(message.theme, message.custom, message.language);
        return;
      }
      if (message.type !== EMBED_MESSAGE.TAKE) return;
      const live = liveTakeOf(message.take);
      const csv = typeof message.csv === 'string' && message.csv.trim() ? message.csv : '';
      if (!live && !csv) return;
      setEmbedParentOrigin(event.origin);
      const name = String(message.name || 'blackbox.csv').slice(0, 180);
      if (csv && sel.ALL.some((run) => run.text === csv)) {
        embedPost({ type: EMBED_MESSAGE.LOADED, name });
        return;
      }
      embedPost({ type: EMBED_MESSAGE.LOADING, name });
      sel.ALL = [];
      sel.routeId = null;
      sel.carSel = 'all';
      try {
        const file: LoadFile = live
          ? { name, take: async () => live }
          : { name, text: async () => csv };
        await load([file]);
        if (live ? sel.ALL.some((run) => run.sourceTake === live) : sel.ALL.some((run) => run.text === csv)) {
          embedPost({ type: EMBED_MESSAGE.LOADED, name });
        } else toast('The supplied take could not be loaded. Check that it is a Blackbox recording.');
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
