// The ACT handlers, grouped by what they touch: files (save/export), the view
// (zoom, replay, corners, defaults) and the Ask Claude box. app.ts spreads all
// three back into one dispatch table, so every `data-act=` name in the HTML keeps
// pointing at the same handler it always did.
//
// Each handler is the original body, character for character; the bindings that
// app.ts still owns arrive as the `sel`, `viewState` and `clockState` structs.
import { dialogs } from '@nfsu2/common/i18n/dialogs';
import type { Action, Clock, Corner, ElementLookup, LinkedChart, Sel, View } from '../contracts';
import type { ManualCorner, Segment, Settings } from '../model';
import type { ReplayVideo } from '../export/video';

/* ---------- files: save, export, pack ---------- */
type AsyncAction = (which?: string) => Promise<unknown> | unknown;

type CreateFileActionsDeps = {
  $: ElementLookup;
  busy: (text: string, fn: () => Promise<unknown> | unknown) => Promise<void>;
  saveFile: (filename: string, blob: Blob) => Promise<unknown>;
  stampName: (what: string, ext: string) => string;
  vid: ReplayVideo;
  makeVideo: (speed: number) => Promise<unknown> | void;
  dropVideo: Action;
  saveReplayPage: AsyncAction;
  savePdf: AsyncAction;
  saveReportPng: AsyncAction;
  saveCornerPicture: AsyncAction;
  savePng: AsyncAction;
  saveCsv: AsyncAction;
  saveCompatCsv: AsyncAction;
  saveBackup: AsyncAction;
  saveReport: AsyncAction;
  shareCard: (segment: Segment) => HTMLCanvasElement;
  cardLap: () => Segment;
  toBlob: (canvas: HTMLCanvasElement) => Promise<Blob>;
  msg: (text: string) => void;
  /** the replay clock, read for the video speed */
  clockState: Clock;
};
export function createFileActions(deps: CreateFileActionsDeps) {
  const { clockState } = deps;
  const { $, busy, saveFile, stampName, vid, makeVideo, dropVideo } = deps;
  const { saveReplayPage, savePdf, saveReportPng, saveCornerPicture } = deps;
  const { savePng, saveCsv, saveCompatCsv, saveBackup, saveReport, shareCard, cardLap, toBlob, msg } = deps;
  return {
    vclose: dropVideo,
    vsave: () => {
      const v = vid.state();
      return v?.blob && saveFile(stampName('ghost', v.ext), v.blob);
    },
    'pdf-corners': () => busy('Making the corner PDF…', () => savePdf('corners')),
    'pngr-corners': () => busy('Drawing the corner pictures…', () => saveReportPng('corners')),
    'png-corner': () => busy('Drawing the corner…', saveCornerPicture),
    video: () => makeVideo(+($('vspeed')?.value || $('vspeed2')?.value || clockState.rate || 1)),
    'replay-html': saveReplayPage,
    'png-board': () => busy('Drawing the picture…', () => savePng('board')),
    'png-sections': () => busy('Drawing the picture…', () => savePng('sections')),
    'png-laps': () => busy('Drawing the picture…', () => savePng('laps')),
    'png-card': () => busy('Drawing the picture…', () => savePng('card')),
    'copy-card': () => busy('Copying…', async () => {
      try {
        if (!navigator.clipboard || typeof ClipboardItem === 'undefined') return msg('This browser cannot copy pictures. Use Download share card (PNG).');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toBlob(shareCard(cardLap())) })]);
        msg('Share card copied. Paste it into a chat or post.');
      } catch (error) {
        const e = error as { message?: string };
        msg('Could not copy the picture: ' + (e?.message || String(error)));
      }
    }),
    'png-groups': () => busy('Drawing the picture…', () => savePng('groups')),
    'csv-board': () => saveCsv('board'),
    'csv-sections': () => saveCsv('sections'),
    'csv-matrix': () => saveCsv('matrix'),
    'csv-laps': () => saveCsv('laps'),
    'csv-corners': () => saveCsv('corners'),
    'csv-notebook': () => saveCsv('notebook'),
    'csv-telemetry-recorder': () => saveCompatCsv(),
    'csv-compat': () => saveCompatCsv(),
    backup: () => busy('Packing the backup…', saveBackup),
    restore: () => $('file').click(),
    loadsave: () => $('file').click(),
    'pdf-summary': () => busy('Making the summary PDF…', () => savePdf('summary')),
    'pdf-full': () => busy('Making the full PDF. This can take a little while…', () => savePdf('full')),
    'pngr-summary': () => busy('Drawing the summary picture…', () => saveReportPng('summary')),
    'pngr-full': () => busy('Drawing the report pictures…', () => saveReportPng('full')),
    report: () => busy('Packing the interactive report…', saveReport),
  };
}

/* ---------- the view: zoom, replay, corners, settings ---------- */
type CreateViewActionsDeps = {
  $: ElementLookup;
  render: Action;
  keep: Action;
  refresh: (reset?: boolean) => void;
  playPause: Action;
  paint: (chart: LinkedChart) => void;
  repaint: Action;
  zoomUI: Action;
  /** drop the kept screens when a control changes one without a render */
  forgetScreen: Action;
  corners: () => Corner[];
  allCorners: () => Corner[];
  handGroups: Action;
  options: { toggle(open?: boolean): void; all(): void; defaults(): void };
  lapsPanel: { setOpen(open: boolean): void; open: boolean };
  /** the loaded routes, laps and route length */
  sel: Sel;
  /** the tab, the zoom, the versus pair and the rest of the screen state */
  viewState: View;
  /** the replay clock and camera */
  clockState: Clock;
  DEF: Settings;
};
export function createViewActions(deps: CreateViewActionsDeps) {
  const { sel, viewState, clockState } = deps;
  const { $, render, keep, refresh, playPause, paint, repaint, zoomUI, forgetScreen, corners, allCorners, handGroups, DEF, options, lapsPanel } =
    deps;
  return {
    madd: () => {
      const a = Math.max(0, Math.min(sel.LEN, +($('mfrom')?.value || 0) * 1000));
      const b = Math.max(0, Math.min(sel.LEN, +($('mto')?.value || 0) * 1000));
      if (!isFinite(a) || !isFinite(b) || b - a < 20) return deps.$('mhint') && (deps.$('mhint').textContent = 'Pick a start and an end at least 20 m apart.');
      if (b - a > 1500 && !dialogs.confirm('This stretch is ' + ((b - a) / 1000).toFixed(2) + ' km long, so its close-up will show a large part of the track. Add it anyway?')) return;
      const name = ($('mname')?.value || '').trim() || 'stretch';
      const mine: ManualCorner[] = (sel.S.manual && sel.routeId && sel.S.manual[sel.routeId]) || [];
      const next: ManualCorner[] = [...mine, { id: 'm' + Date.now(), a, b, name } as ManualCorner];
      sel.S.manual = { ...(sel.S.manual || {}), [sel.routeId]: next };
      viewState.stretch = null;
      viewState.cornerSel = corners().length + next.length - 1;
      deps.keep();
      deps.render();
    },
    swap: () => {
      const a = viewState.va,
        b = viewState.vb;
      viewState.va = b;
      viewState.vb = a;
      render();
    },
    unzoom: () => {
      viewState.zoom = null;
      viewState.linked.forEach(paint);
      repaint();
      zoomUI();
    },
    laps: () => {
      viewState.lapsOpen = !viewState.lapsOpen;
      $('chips').hidden = !viewState.lapsOpen;
      // the chips live inside the screen, so the kept copy is now behind
      forgetScreen();
    },
    fullrace: () => {
      viewState.clip = null;
      viewState.picked = null;
      clockState.follow = false;
      clockState.clock = 0;
      render();
    },
    disp: () => {
      options.toggle();
      lapsPanel.setOpen(false);
      viewState.lapsOpen = false;
      const d = $('dock');
      if (d) {
        // the toolbar is redrawn in place by renderDock; the popup contents stay in place
      }
      render();
    },
    dispall: () => options.all(),
    dispdef: () => options.defaults(),
    count: () => {
      lapsPanel.setOpen(!lapsPanel.open);
      options.toggle(false);
      viewState.lapsOpen = false;
      render();
    },
    boardall: () => {
      sel.S.boardAll = !sel.S.boardAll;
      keep();
      render();
    },
    play: playPause,
    gadd: () => {
      handGroups();
      sel.S.groups.push({ id: 'g' + Date.now(), name: 'Group ' + (sel.S.groups.length + 1), keys: [] });
      keep();
      render();
    },
    cprev: () => {
      const list = allCorners();
      if (!list.length) return;
      const from = viewState.stretch ? 0 : viewState.cornerSel;
      viewState.stretch = null;
      viewState.cornerSel = (from + list.length - 1) % list.length;
      render();
    },
    cnext: () => {
      const list = allCorners();
      if (!list.length) return;
      const from = viewState.stretch ? 0 : viewState.cornerSel;
      viewState.stretch = null;
      viewState.cornerSel = (from + 1) % list.length;
      render();
    },
    defaults: () => {
      const S = sel.S,
        groups = S.groups,
        groupsAuto = S.groupsAuto,
        raceSheets = S.raceSheets;
      sel.S = { ...DEF, groups, groupsAuto, raceSheets };
      keep();
      refresh(true);
      render();
    },
  };
}

/* ---------- the Ask Claude box ---------- */
type CreateAskActionsDeps = {
  $: ElementLookup;
  QUESTIONS: [string, string][];
  ask: (question: string) => Promise<void> | void;
  copyBrief: (question: string) => Promise<void> | void;
  stopAsk: Action;
  clearAnswers: Action;
  buildPrompt: (question: string) => string;
  saveFile: (filename: string, blob: Blob) => Promise<unknown>;
  stampName: (what: string, ext: string) => string;
};
export function createAskActions(deps: CreateAskActionsDeps) {
  const { $, QUESTIONS, ask, copyBrief, stopAsk, clearAnswers, buildPrompt, saveFile, stampName } = deps;
  return {
    ask: () => {
      const q = $('question').value.trim() || QUESTIONS[0][1];
      ask(q);
    },
    copyask: () => copyBrief($('question').value.trim() || QUESTIONS[0][1]),
    askstop: () => stopAsk(),
    askclear: () => clearAnswers(),
    savebrief: () =>
      saveFile(
        stampName('data-for-claude', 'txt'),
        new Blob([buildPrompt($('question').value.trim() || QUESTIONS[0][1])], { type: 'text/plain' }),
      ),
  };
}
