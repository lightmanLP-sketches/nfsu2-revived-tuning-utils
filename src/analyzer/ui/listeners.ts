// Every listener and timer the screen installs: the click, change, input and
// keydown handlers, the per-control onclick/onchange assignments, drag and drop,
// the resize timer, and teardown. app.ts owns the state they read, and the state
// that belongs to this module (the drag timer, the resize timer, the torn flag)
// stays here.
//
// `x = v` became `setX(v)`, which returns the value just like an assignment, so
// the arrow bodies that used to return it still do.
type CreateListenersDeps = {
  $: any;
  ACT: any;
  PKEYS: any;
  QUESTIONS: any;
  SETUP: any;
  addEventListener: any;
  applyLook: any;
  applyPreset: any;
  armed: any;
  ask: any;
  autoFill: any;
  canAsk: any;
  copyBrief: any;
  corners: any;
  curRoute: any;
  custom: any;
  document: any;
  getAnswers: any;
  handGroups: any;
  jumpTo: any;
  keep: any;
  load: any;
  msg: any;
  playPause: any;
  refresh: any;
  removeRecording: any;
  render: any;
  replayFrame: any;
  restoreRecordings: any;
  run: any;
  saveRun: any;
  screens: any;
  scroll: any;
  selected: any;
  setAnswers: any;
  setDraft: any;
  setPendingGroup: any;
  setRef: any;
  showTab: any;
  span: any;
  stop: any;
  store: any;
  toast: any;
  view: any;
  visibleTabs: any;
  watch: any;
  getALL: any;
  getREPORT: any;
  getS: any;
  getSEGS: any;
  getVALID: any;
  getClock: any;
  getIsCircuit: any;
  getJobStop: any;
  getLapsOpen: any;
  getLibrary: any;
  getRouteId: any;
  getSort: any;
  getTab: any;
  setALL: any;
  setCarSel: any;
  setClip: any;
  setClock: any;
  setCornerSel: any;
  setExtra: any;
  setFollow: any;
  setJobStop: any;
  setLapsOpen: any;
  setLeader: any;
  setPicked: any;
  setRate: any;
  setRouteId: any;
  setSort: any;
  setSuspKey: any;
  setTab: any;
  setVa: any;
  setVb: any;
};
export function createListeners(deps: CreateListenersDeps) {
  const {
    $,
    ACT,
    PKEYS,
    QUESTIONS,
    SETUP,
    addEventListener,
    applyLook,
    applyPreset,
    armed,
    ask,
    autoFill,
    canAsk,
    copyBrief,
    corners,
    curRoute,
    custom,
    document,
    getAnswers,
    handGroups,
    jumpTo,
    keep,
    load,
    msg,
    playPause,
    refresh,
    removeRecording,
    render,
    replayFrame,
    restoreRecordings,
    run,
    saveRun,
    screens,
    scroll,
    selected,
    setAnswers,
    setDraft,
    setPendingGroup,
    setRef,
    showTab,
    span,
    stop,
    store,
    toast,
    view,
    visibleTabs,
    watch,
  } = deps;

  // app.ts still owns these bindings, so they arrive as accessors.
  const {
    getALL,
    getREPORT,
    getS,
    getSEGS,
    getVALID,
    getClock,
    getIsCircuit,
    getJobStop,
    getLapsOpen,
    getLibrary,
    getRouteId,
    getSort,
    getTab,
    setALL,
    setCarSel,
    setClip,
    setClock,
    setCornerSel,
    setExtra,
    setFollow,
    setJobStop,
    setLapsOpen,
    setLeader,
    setPicked,
    setRate,
    setRouteId,
    setSort,
    setSuspKey,
    setTab,
    setVa,
    setVb,
  } = deps;

  document.addEventListener('click', async (e) => {
    if (getLapsOpen() && !e.target.closest('.lapsbox') && e.target.isConnected) {
      setLapsOpen(false);
      const c = $('chips');
      if (c) c.hidden = true;
    }
    const t = e.target.closest('button,tr[data-lib],tr[data-corner],th[data-sort]');
    if (!t) return;
    const d = t.dataset;
    if (d.watch) {
      const [k, o, a, b, title] = d.watch.split('|');
      return watch(k, o, +a, +b, title);
    }
    if (d.ref != null) return setRef(d.ref);
    if (d.tab) return showTab(d.tab);
    if (d.act) return ACT[d.act]?.();
    if (d.sort) {
      setSort({
        k: d.sort,
        dir: getSort().k === d.sort ? -getSort().dir : d.sort === 'top' || d.sort === 'avg' || d.sort === 'thr' ? -1 : 1,
      });
      return render();
    }
    if (d.lib != null) {
      const x = getLibrary()[+d.lib];
      setRouteId(x.g.id);
      setCarSel(x.car);
      refresh(true);
      return showTab('overview');
    }
    if (d.corner != null) {
      setCornerSel(+d.corner);
      if (getTab() !== 'corners') showTab('corners');
      else render();
      if (innerWidth < 1000) jumpTo($('closeup'));
      return;
    }
    if (d.q != null) {
      $('question').value = QUESTIONS[+d.q][1];
      if (canAsk()) ask(QUESTIONS[+d.q][1]);
      else copyBrief(QUESTIONS[+d.q][1]);
      return;
    }
    if (d.auto) {
      autoFill(d.auto);
      return handGroups();
    }
    if (d.gfiles) {
      handGroups();
      setPendingGroup(d.gfiles);
      $('file').click();
      return;
    }
    if (d.gclear) {
      handGroups();
      getS().groups.find((g) => g.id === d.gclear).keys = [];
      keep();
      return render();
    }
    if (d.gdel) {
      handGroups();
      getS().groups = getS().groups.filter((g) => g.id !== d.gdel);
      keep();
      return render();
    }
    if (d.preset) return applyPreset(d.preset);
    if (d.pick) {
      const by = (a) =>
        [...getVALID()]
          .sort(a)
          .slice(0, 3)
          .map((s) => s.key);
      setClip(null);
      setPicked(d.pick === 'auto'
          ? null
          : new Set(
              d.pick === 'all'
                ? getSEGS().map((s) => s.key)
                : d.pick === 'best'
                  ? by((a, b) => a.time - b.time)
                  : by((a, b) =>
                      b.run.id + String(b.lap).padStart(3, '0') > a.run.id + String(a.lap).padStart(3, '0') ? 1 : -1,
                    ),
            ));
      return render();
    }
    if (d.del) return armed(t, 'Click again to delete', () => removeRecording(d.del));
    if (d.copy) {
      const src = run(d.copy);
      let n = 0;
      for (const r of new Set<any>(getSEGS().map((s) => s.run)))
        if (r !== src && !SETUP.some((k) => r.setup[k])) {
          r.setup = { ...src.setup };
          await saveRun(r);
          n++;
        }
      render();
      msg('Setup copied to ' + n + ' recording' + (n === 1 ? '' : 's') + '.');
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target,
      d = t.dataset,
      v = t.value;
    if (t.id === 'file') {
      const f = [...t.files];
      t.value = '';
      return f.length && load(f);
    }
    if (t.id === 'preset') return applyPreset(v);
    if (t.id === 'refsel') return setRef(v);
    if (t.id === 'jump') {
      const el = view().querySelectorAll('h3,.card>b')[+v];
      t.value = '';
      return jumpTo(el);
    }
    if (t.id === 'route') {
      setRouteId(v);
      setCarSel('all');
      refresh(true);
      return render();
    }
    if (t.id === 'car') {
      setCarSel(v);
      refresh(true);
      return render();
    }
    if (t.id === 'circuit') {
      getS().circuit = v;
      custom();
      refresh(true);
      msg(
        v === 'on' && !getIsCircuit()
          ? 'No lap found on this route (the car never passed its start again), so it is shown as a point-to-point run.'
          : '',
      );
      return render();
    }
    if (t.id === 'crop') {
      getS().crop = t.checked;
      custom();
      refresh(true);
      return render();
    }
    if (t.id === 'finish') {
      const m = +v * 1000;
      if (!(m > 50)) return render();
      for (const r of curRoute().runs) {
        r.fin = m;
        saveRun(r);
      }
      refresh();
      return render();
    }
    if (d.incl) {
      const s = getSEGS().find((q) => q.key === d.incl),
        r = s.run;
      r.excl = t.checked ? r.excl.filter((x) => x !== s.lap) : [...r.excl, s.lap];
      saveRun(r);
      refresh();
      return render();
    }
    if (d.chip) {
      const set = new Set(selected().map((s) => s.key));
      t.checked ? set.add(d.chip) : set.delete(d.chip);
      if (!set.size) {
        t.checked = true;
        return;
      }
      setPicked(set);
      setClip(null);
      return render();
    }
    if (d.gkey) {
      handGroups();
      const g = getS().groups.find((x) => x.id === d.gkey);
      g.keys = t.checked ? [...g.keys, v] : g.keys.filter((k) => k !== v);
      keep();
      const box = t.closest('div').scrollTop;
      render();
      const el = document.querySelector('[data-gkey="' + d.gkey + '"]');
      if (el) el.closest('div').scrollTop = box;
      return;
    }
    if (d.gname) {
      handGroups();
      getS().groups.find((x) => x.id === d.gname).name = v || 'Group';
      keep();
      return render();
    }
    if (d.name) {
      const r = run(d.name);
      r.name = v.trim() || r.name;
      saveRun(r);
      return render();
    }
    if (d.setup) {
      const r = run(d.setup);
      r.setup[d.k] = v.trim();
      saveRun(r);
      return toast('Setup saved.');
    }
    if (d.notes) {
      const r = run(d.notes);
      r.notes = v;
      saveRun(r);
      return toast('Note saved.');
    }
    if (d.set) {
      const k = d.set;
      let val = v;
      if (k === 'simple') val = v === 'true';
      else if (!['units', 'theme', 'accent'].includes(k)) {
        val = +v;
        if (!isFinite(val) || v === '' || val < +t.min) return render();
      }
      getS()[k] = val;
      if (PKEYS.includes(k)) custom();
      else keep();
      refresh();
      return render();
    }
    const simple = {
      va: () => (setVa(v)),
      vb: () => (setVb(v)),
      ga: () => {
        getS().ga = v;
        keep();
      },
      gb: () => {
        getS().gb = v;
        keep();
      },
      cornersel: () => (setCornerSel(+v)),
      susp: () => (setSuspKey(v)),
      extra: () => (setExtra(v)),
      pdfstyle: () => {
        getS().pdf = v;
        keep();
      },
    };
    if (simple[t.id]) {
      simple[t.id]();
      return render();
    }
    if (t.id === 'rate') setRate(+v);
    if (t.id === 'follow') {
      setFollow(t.checked);
      replayFrame();
    }
    if (t.id === 'leader') {
      setLeader(v);
      replayFrame();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'question') setDraft(e.target.value);
    if (e.target.id === 'scrub') {
      stop();
      setClock(+e.target.value);
      replayFrame();
    }
  });

  $('add').onclick = () => {
    setPendingGroup(null);
    $('file').click();
  };

  $('clearall').onclick = () =>
    armed($('clearall'), 'Click again: delete all ' + getALL().length, async () => {
      const gone = getALL(),
        groups = getS().groups,
        talk = getAnswers(),
        back = getRouteId();
      setALL([]);
      setAnswers([]);
      getS().groups = [];
      keep();
      await store('readwrite', (s) => s.clear());
      setRouteId(null);
      setCarSel('all');
      setTab('overview');
      refresh(true);
      render();
      toast('Removed all ' + gone.length + ' recordings.', () => restoreRecordings(gone, groups, back, talk));
    });

  $('undo').onclick = () => {
    const f = screens.getUndo();
    toast('');
    f?.();
  };

  $('toastx').onclick = () => toast('');

  $('jobstop').onclick = () => getJobStop()?.();

  $('topbtn').onclick = () => scroll.to({ top: 0, behavior: 'smooth' });

  addEventListener(
    'scroll',
    () => {
      $('topbtn').hidden = scroll.y < 500 || $('layout').hidden;
    },
    { passive: true },
  );

  $('helpbtn').onclick = () => $('help').showModal();

  $('helpclose').onclick = () => $('help').close();

  $('help').onclick = (e) => {
    if (e.target === $('help')) $('help').close();
  };

  $('themebtn').onclick = () => {
    getS().theme = getS().theme === 'dark' ? 'light' : 'dark';
    keep();
    if (getSEGS().length) render();
    else applyLook();
  };

  $('drop').onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      $('file').click();
    }
  };

  $('rename').onclick = () => {
    const b = $('rename'),
      g = curRoute(),
      i = document.createElement('input');
    i.value = g.name;
    i.setAttribute('aria-label', 'Route name');
    b.replaceWith(i);
    i.focus();
    i.select();
    let done = false;
    const end = (save) => {
      if (done) return;
      done = true;
      const name = i.value.trim();
      i.replaceWith(b);
      if (save && name) {
        for (const r of g.runs) {
          r.routeName = name;
          saveRun(r);
        }
        refresh();
        render();
      }
    };
    i.onkeydown = (e) => {
      if (e.key === 'Enter') end(true);
      if (e.key === 'Escape') end(false);
    };
    i.onblur = () => end(true);
  };

  $('finauto').onclick = () => {
    for (const r of curRoute().runs) {
      r.fin = null;
      saveRun(r);
    }
    refresh();
    render();
  };

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('help').open) return;
    if (e.key === '?') return $('help').showModal();
    if (e.key === 'Escape' && getLapsOpen()) {
      setLapsOpen(false);
      const c = $('chips');
      if (c) c.hidden = true;
      return;
    }
    if (!getSEGS().length) return;
    const list = visibleTabs(),
      i = list.findIndex((t) => t[0] === getTab());
    if (e.key >= '1' && e.key <= '9' && list[e.key - 1]) showTab(list[e.key - 1][0]);
    else if (e.key === '[' || e.key === ']')
      showTab(list[(i + (e.key === ']' ? 1 : list.length - 1)) % list.length][0]);
    else if (e.key === 'z') {
      ACT.unzoom();
    } else if (getTab() === 'corners' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && corners().length) {
      e.preventDefault();
      ACT[e.key === 'ArrowLeft' ? 'cprev' : 'cnext']();
    } else if (getTab() === 'replay' && e.key === ' ' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      playPause();
    } else if (getTab() === 'replay' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      stop();
      setClock(Math.max(0, Math.min(span(selected()), getClock() + (e.key === 'ArrowRight' ? 1 : -1))));
      replayFrame();
    }
  });

  let dragTimer = 0;

  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');

  addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (getREPORT()) return;
    $('dragover').hidden = false;
    clearTimeout(dragTimer);
    dragTimer = setTimeout(() => ($('dragover').hidden = true), 200);
  });

  addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    $('dragover').hidden = true;
    if (getREPORT()) return;
    setPendingGroup(null);
    if (e.dataTransfer.files.length) load([...e.dataTransfer.files]);
  });

  let rt,
    lastW = innerWidth;

  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (innerWidth !== lastW) {
        lastW = innerWidth;
        render();
      }
    }, 200);
  });

  let torn = false;

  function teardown() {
    torn = true;
    stop();
    screens.clearTimer();
    clearTimeout(dragTimer);
    clearTimeout(rt);
    const stopping = getJobStop();
    setJobStop(null);
    if (stopping)
      try {
        stopping();
      } catch (_) {}
  }

  return { teardown, isTorn: () => torn };
}
