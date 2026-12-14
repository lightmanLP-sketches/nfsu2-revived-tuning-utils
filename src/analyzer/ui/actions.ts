// The ACT handlers, grouped by what they touch: files (save/export), the view
// (zoom, replay, corners, defaults) and the Ask Claude box. app.ts spreads all
// three back into one dispatch table, so every `data-act=` name in the HTML keeps
// pointing at the same handler it always did.
//
// Each handler is the original body, character for character; the only changes
// are the bindings app.ts still owns, which arrive as get/set accessors.

/* ---------- files: save, export, pack ---------- */
type CreateFileActionsDeps = {
  $: any;
  busy: any;
  saveFile: any;
  stampName: any;
  vid: any;
  makeVideo: any;
  getRate: any;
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
};
export function createFileActions(deps: CreateFileActionsDeps) {
  const {
    $,
    busy,
    saveFile,
    stampName,
    vid,
    makeVideo,
    getRate,
    dropVideo,
    saveReplayPage,
    savePdf,
    saveReportPng,
    saveCornerPicture,
    savePng,
    saveCsv,
    saveCompatCsv,
    saveBackup,
    saveReport,
  } = deps;
  return {
    vclose: dropVideo,
    vsave: () => {
      const v = vid.state();
      return v?.blob && saveFile(stampName('ghost', v.ext), v.blob);
    },
    'pdf-corners': () => busy('Making the corner PDF…', () => savePdf('corners')),
    'pngr-corners': () => busy('Drawing the corner pictures…', () => saveReportPng('corners')),
    'png-corner': () => busy('Drawing the corner…', saveCornerPicture),
    video: () => makeVideo(+($('vspeed2')?.value || getRate() || 1)),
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
  corners: any;
  handGroups: any;
  getVA: any;
  setVA: any;
  getVB: any;
  setVB: any;
  setZoom: any;
  getLinked: any;
  getLapsOpen: any;
  setLapsOpen: any;
  setClip: any;
  setPicked: any;
  setFollow: any;
  setClock: any;
  getCornerSel: any;
  setCornerSel: any;
  getS: any;
  setS: any;
  DEF: any;
};
export function createViewActions(deps: CreateViewActionsDeps) {
  const {
    $,
    render,
    keep,
    refresh,
    playPause,
    paint,
    repaint,
    zoomUI,
    corners,
    handGroups,
    getVA,
    setVA,
    getVB,
    setVB,
    setZoom,
    getLinked,
    getLapsOpen,
    setLapsOpen,
    setClip,
    setPicked,
    setFollow,
    setClock,
    getCornerSel,
    setCornerSel,
    getS,
    setS,
    DEF,
  } = deps;
  return {
    swap: () => {
      const a = getVA(),
        b = getVB();
      setVA(b);
      setVB(a);
      render();
    },
    unzoom: () => {
      setZoom(null);
      getLinked().forEach(paint);
      repaint();
      zoomUI();
    },
    laps: () => {
      setLapsOpen(!getLapsOpen());
      $('chips').hidden = !getLapsOpen();
    },
    fullrace: () => {
      setClip(null);
      setPicked(null);
      setFollow(false);
      setClock(0);
      render();
    },
    play: playPause,
    gadd: () => {
      handGroups();
      getS().groups.push({ id: 'g' + Date.now(), name: 'Group ' + (getS().groups.length + 1), keys: [] });
      keep();
      render();
    },
    cprev: () => {
      setCornerSel((getCornerSel() + corners().length - 1) % corners().length);
      render();
    },
    cnext: () => {
      setCornerSel((getCornerSel() + 1) % corners().length);
      render();
    },
    defaults: () => {
      const S = getS(),
        groups = S.groups,
        groupsAuto = S.groupsAuto;
      setS({ ...DEF, groups, groupsAuto });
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
