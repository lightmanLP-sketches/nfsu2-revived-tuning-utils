// The ACT handlers, grouped by what they touch: files (save/export), the view
// (zoom, replay, corners, defaults) and the Ask Claude box. app.ts spreads all
// three back into one dispatch table, so every `data-act=` name in the HTML keeps
// pointing at the same handler it always did.
//
// Each handler is the original body, character for character; the bindings that
// app.ts still owns arrive as the `sel`, `viewState` and `clockState` structs.
import type { Clock, Sel, View } from '../contracts';

/* ---------- files: save, export, pack ---------- */
type CreateFileActionsDeps = {
  $: any;
  busy: any;
  saveFile: any;
  stampName: any;
  vid: any;
  makeVideo: any;
  dropVideo: any;
  saveReplayPage: any;
  savePdf: any;
  saveReportPng: any;
  saveCornerPicture: any;
  savePng: any;
  saveCsv: any;
  saveCompatCsv: any;
  saveBackup: any;
  saveReport: any;
  /** the replay clock, read for the video speed */
  clockState: Clock;
};
export function createFileActions(deps: CreateFileActionsDeps) {
  const { clockState } = deps;
  const { $, busy, saveFile, stampName, vid, makeVideo, dropVideo } = deps;
  const { saveReplayPage, savePdf, saveReportPng, saveCornerPicture } = deps;
  const { savePng, saveCsv, saveCompatCsv, saveBackup, saveReport } = deps;
  return {
    vclose: dropVideo,
    vsave: () => {
      const v = vid.state();
      return v?.blob && saveFile(stampName('ghost', v.ext), v.blob);
    },
    'pdf-corners': () => busy('Making the corner PDF…', () => savePdf('corners')),
    'pngr-corners': () => busy('Drawing the corner pictures…', () => saveReportPng('corners')),
    'png-corner': () => busy('Drawing the corner…', saveCornerPicture),
    video: () => makeVideo(+($('vspeed2')?.value || clockState.rate || 1)),
    'replay-html': saveReplayPage,
    'png-board': () => busy('Drawing the picture…', () => savePng('board')),
    'png-sections': () => busy('Drawing the picture…', () => savePng('sections')),
    'png-laps': () => busy('Drawing the picture…', () => savePng('laps')),
    'png-card': () => busy('Drawing the picture…', () => savePng('card')),
    'png-groups': () => busy('Drawing the picture…', () => savePng('groups')),
    'csv-board': () => saveCsv('board'),
    'csv-sections': () => saveCsv('sections'),
    'csv-laps': () => saveCsv('laps'),
    'csv-corners': () => saveCsv('corners'),
    'csv-compat': () => saveCompatCsv(),
    backup: () => busy('Packing the backup…', saveBackup),
    restore: () => $('file').click(),
    'pdf-summary': () => busy('Making the summary PDF…', () => savePdf('summary')),
    'pdf-full': () => busy('Making the full PDF. This can take a little while…', () => savePdf('full')),
    'pngr-summary': () => busy('Drawing the summary picture…', () => saveReportPng('summary')),
    'pngr-full': () => busy('Drawing the report pictures…', () => saveReportPng('full')),
    report: () => busy('Packing the interactive report…', saveReport),
  };
}

/* ---------- the view: zoom, replay, corners, settings ---------- */
type CreateViewActionsDeps = {
  $: any;
  render: any;
  keep: any;
  refresh: any;
  playPause: any;
  paint: any;
  repaint: any;
  zoomUI: any;
  /** drop the kept screens when a control changes one without a render */
  forgetScreen: () => void;
  corners: any;
  handGroups: any;
  /** the loaded routes, laps and route length */
  sel: Sel;
  /** the tab, the zoom, the versus pair and the rest of the screen state */
  viewState: View;
  /** the replay clock and camera */
  clockState: Clock;
  DEF: any;
};
export function createViewActions(deps: CreateViewActionsDeps) {
  const { sel, viewState, clockState } = deps;
  const { $, render, keep, refresh, playPause, paint, repaint, zoomUI, forgetScreen, corners, handGroups, DEF } =
    deps;
  return {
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
    play: playPause,
    gadd: () => {
      handGroups();
      sel.S.groups.push({ id: 'g' + Date.now(), name: 'Group ' + (sel.S.groups.length + 1), keys: [] });
      keep();
      render();
    },
    cprev: () => {
      viewState.cornerSel = (viewState.cornerSel + corners().length - 1) % corners().length;
      render();
    },
    cnext: () => {
      viewState.cornerSel = (viewState.cornerSel + 1) % corners().length;
      render();
    },
    defaults: () => {
      const S = sel.S,
        groups = S.groups,
        groupsAuto = S.groupsAuto;
      sel.S = { ...DEF, groups, groupsAuto };
      keep();
      refresh(true);
      render();
    },
  };
}

/* ---------- the Ask Claude box ---------- */
type CreateAskActionsDeps = {
  $: any;
  QUESTIONS: any;
  ask: any;
  copyBrief: any;
  stopAsk: any;
  buildPrompt: any;
  saveFile: any;
  stampName: any;
};
export function createAskActions(deps: CreateAskActionsDeps) {
  const { $, QUESTIONS, ask, copyBrief, stopAsk, buildPrompt, saveFile, stampName } = deps;
  return {
    ask: () => {
      const q = $('question').value.trim() || QUESTIONS[0][1];
      ask(q);
    },
    copyask: () => copyBrief($('question').value.trim() || QUESTIONS[0][1]),
    askstop: () => stopAsk(),
    savebrief: () =>
      saveFile(
        stampName('data-for-claude', 'txt'),
        new Blob([buildPrompt($('question').value.trim() || QUESTIONS[0][1])], { type: 'text/plain' }),
      ),
  };
}
