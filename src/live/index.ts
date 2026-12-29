// The live telemetry overlay. Draws only while open and only when the game has sent
// something new (or at a capped rate), never takes keyboard focus, and can be locked so
// clicks pass through. Its widgets are typed overlay modules (live/overlay); add-ons add more through
// window.SLPTuningUtils_NFSU2Live.addPart (live/addons.ts). Keys, delta times and themes
// come from the shared page APIs on window, so the overlay stays separate from the recorder;
// without Blackbox it mounts its own standalone host and hides delta, which Blackbox owns.
//
// This file builds the overlay and wires its pieces together; `ctx` is the composition
// root holding the settings (state), elements, current canvas/colours and latest feed.
import { settingsStorage } from '@nfsu2/common/storage/SettingsStorage';
import { profiler } from '@nfsu2/common/diag/Profiler';
import { loadState, STORE_KEY } from './store';
import { createCatalog, SPEEDO } from './catalog';
import { HISTORY_MS } from './overlay/TelemetryFrame';
import { menuHtml, renderLists, setUpSections, placeMenu } from './menu';
import { bindMenuSearch } from '@nfsu2/common/ui/menu-search';
import { createLiveButton } from './live-button';
import { place, refreshControls, lookOf } from './controls';
import { createPainter } from './paint';
import { PART_WIDTH } from './stack-layout';
import { createFreeLayout } from './free-layout';
import { createLoop } from './loop';
import { createFitHint } from './fit-hint';
import { installDevTools } from './dev-tools';
import { installAddonApi } from './addons';
import { installBrakingPoint } from './addons/braking-point';
import { connectCarFeed, listenCarFeed } from '@nfsu2/common/feed';
import { shouldShowLiveOverlay } from './driving-visibility';
import { revsOf } from './engine';
import { commonApi, deltaAvailable, themeApi } from '@nfsu2/common/page-api';
import { returnKeyboardToGame } from '@nfsu2/common/ui/keyboard-return';
import { LiveRuntimeState } from './runtime';
import type { LiveFitHint, LiveRuntime, LiveSetupOptions } from './types';
import { openLiveStorage } from './settings-exchange';
import type { SettingsBackend } from '@nfsu2/common/storage/backends';
import { STANDALONE_FEED_RELAY, createStandaloneLiveHost } from './standalone';

const numeric = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

const STANDALONE_DELAY_MS = 1500;

export function installLive(hostStorage: SettingsBackend | null = null): void {
  let observer: MutationObserver | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let standaloneTimer: ReturnType<typeof setTimeout> | null = null;
  let starting = false;
  const stopWaiting = () => {
    observer?.disconnect();
    observer = null;
    if (timer !== null) clearInterval(timer);
    timer = null;
    if (standaloneTimer !== null) clearTimeout(standaloneTimer);
    standaloneTimer = null;
  };
  const boot = (): boolean => {
    const panel = document.getElementById('nfsu2-blackbox');
    const button = panel && panel.querySelector('.bx-livebtn');
    if (!button || !panel.hasAttribute('data-slp-common-ready')) return false;
    if (document.getElementById('nfsu2-blackbox-live')) { stopWaiting(); return true; }
    if (starting) return true;
    starting = true;
    stopWaiting();
    void openLiveStorage(hostStorage).then(() => {
      if (!document.getElementById('nfsu2-blackbox-live')) attachLive(panel, button);
    }).catch(() => { starting = false; });
    return true;
  };
  const startStandalone = (): void => {
    standaloneTimer = null;
    if (document.getElementById('nfsu2-blackbox-live')) { stopWaiting(); return; }
    // A recorder panel exists but is still loading its shared service: let boot() win.
    if (document.getElementById('nfsu2-blackbox')) return;
    stopWaiting();
    void openLiveStorage(hostStorage).then(() => {
      if (document.getElementById('nfsu2-blackbox-live')) return;
      connectCarFeed(STANDALONE_FEED_RELAY);
      returnKeyboardToGame();
      const host = createStandaloneLiveHost();
      attachLive(host.panel, host.button);
    }).catch(() => { starting = false; });
  };
  if (boot()) return;
  observer = new MutationObserver(() => { boot(); });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-slp-common-ready'] });
  timer = setInterval(() => { if (!boot()) return; stopWaiting(); }, 250);
  standaloneTimer = setTimeout(startStandalone, STANDALONE_DELAY_MS);
  setTimeout(() => { if (standaloneTimer !== null) stopWaiting(); }, 60000);
}

export function attachLive(panel: HTMLElement, button: Element): LiveRuntime {
  return mountLive({ panel, button });
}

export function mountLive(options: LiveSetupOptions): LiveRuntime {
  const embedded = Boolean(options.embedded);
  const panel = options.panel || options.container;
  const button = (options.button as HTMLButtonElement | undefined) ?? document.createElement('button');
  if (!embedded) {
    // A separately installed live module makes the recorder's Live button visible.
    panel.setAttribute('data-slp-live', '1');
    panel.classList.remove('bx-no-live');
  }

  const common = options.common !== undefined ? options.common : commonApi();
  const hasDelta = options.delta ? options.delta.available : deltaAvailable();
  options.delta?.install?.();
  const ctx: LiveRuntime = new LiveRuntimeState(panel as HTMLElement, button as HTMLButtonElement, common, hasDelta);
  ctx.embedded = embedded;
  const catalog = ctx.catalog = createCatalog(hasDelta, () => Boolean(ctx.sectors?.flash()));
  Object.assign(ctx, { WIDGETS: catalog.WIDGETS, STYLES: catalog.STYLES, HEIGHT: catalog.HEIGHT, PRESETS: catalog.PRESETS });
  const store = ctx.store = loadState(ctx.PRESETS);
  const { state, save, saveAtRest, adopt } = store;
  if (!hasDelta) {
    state.show = state.show.filter((id) => id !== 'delta');
    if (!state.show.length) state.show = ctx.PRESETS.Racing.slice();
  }
  ctx.state = state;
  ctx.save = save;
  ctx.saveAtRest = saveAtRest;
  ctx.C = lookOf(ctx);

  let box: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let menu: HTMLDivElement | null;
  let free: HTMLDivElement | null;
  if (embedded) {
    box = ctx.box = options.container as HTMLDivElement;
    box.setAttribute('data-slp-live', '1');
    if (!box.parentElement) document.body.appendChild(box);
    canvas = ctx.canvas = document.createElement('canvas');
    box.appendChild(canvas);
    menu = ctx.menu = null;
    free = ctx.free = null;
    ctx.mainG = ctx.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    ctx.placeMenu = () => {};
  } else {
    box = ctx.box = document.createElement('div');
    box.id = 'nfsu2-blackbox-live';
    box.innerHTML = menuHtml(ctx.PRESETS);
    canvas = ctx.canvas = box.querySelector('canvas') as HTMLCanvasElement;
    menu = ctx.menu = box.querySelector('.bxl-menu') as HTMLDivElement;
    renderLists(ctx);
    const search = menu.querySelector<HTMLInputElement>('.bxl-search');
    if (search) bindMenuSearch(menu, search, 'details.bxl-sec', () => ctx.placeMenu());
    ctx.mainG = ctx.g = canvas.getContext('2d') as CanvasRenderingContext2D;
    // Free layout: every part is its own floating piece in this full-screen layer.
    free = ctx.free = document.createElement('div');
    free.id = 'nfsu2-blackbox-live-free';
    ctx.placeMenu = () => placeMenu(ctx);
  }
  let sectionsReady = false;

  if (!embedded) {
    // Nothing here may steal the keyboard from the game.
    box.querySelectorAll('button,input,summary').forEach((el) => { if (!el.matches('input[type=text]')) (el as HTMLElement).tabIndex = -1; });
    button.tabIndex = -1;
    button.addEventListener('focus', () => button.blur());
    const controls = createLiveButton(button, common);
    Object.assign(ctx, controls);
  } else {
    Object.assign(ctx, { grp: null, setBtn: null, lockBtn: null, tint: () => {}, lockKeyName: () => 'Shift+L' });
  }

  ctx.place = () => place(ctx);
  ctx.refreshControls = embedded ? () => {
    ctx.themeName = common ? common.base('live') : 'ug';
    ctx.deltaVersion = (ctx.deltaVersion || 0) + 1;
    ctx.C = lookOf(ctx);
    document.documentElement.setAttribute('data-bx-live', ctx.themeName);
  } : () => refreshControls(ctx);
  const painter = ctx.painter = createPainter(ctx, options.delta?.read);
  Object.assign(ctx, { paint: painter.paint.bind(painter), draw: painter.draw.bind(painter), drawPart: painter.drawPart.bind(painter), arranged: painter.arranged.bind(painter), RACES_ONLY: painter.racesOnly, READY: painter.ready });
  const freeLayout = embedded ? null : createFreeLayout(ctx);
  ctx.drawPieces = freeLayout ? freeLayout.drawPieces.bind(freeLayout) : () => {};
  const loop = createLoop(ctx);
  const draw = () => ctx.draw();
  const arranged = (ms?: number) => ctx.arranged(ms);
  let fitHint = embedded ? { start() {}, stop() {}, running() { return false; } } : null;

  // --- open, close, settings -------------------------------------------------

  // The overlay (and the free layer) in the page, in the top layer when the recorder is.
  function mount() {
    const host = panel.parentElement || document.body;
    if (box.parentElement !== host) host.appendChild(box);
    // Shared settings are mounted once the overlay menu is in the document, so
    // another content-script world can find it through the page bridge.
    if (!sectionsReady) {
      sectionsReady = true;
      setUpSections(ctx);
      ctx.placeMenu();
    }
    if (state.free) {
      if (free.parentElement !== host) host.appendChild(free);
      if (panel.hasAttribute('popover')) {
        free.setAttribute('popover', 'manual');
        try { free.showPopover(); } catch (_) { /* already open */ }
      } else if (free.hasAttribute('popover')) {
        try { free.hidePopover(); } catch (_) { /* closed */ }
        free.removeAttribute('popover');
      }
    } else if (free.parentElement) {
      free.remove();
    }
    if (panel.hasAttribute('popover')) {
      box.setAttribute('popover', 'manual');
      try { box.showPopover(); } catch (_) { /* already open */ }
    } else if (box.hasAttribute('popover')) {
      try { box.hidePopover(); } catch (_) { /* already closed */ }
      box.removeAttribute('popover');
    }
  }

  function setOpen(open) {
    state.open = open;
    loop.stop();
    fitHint.stop();
    if (open) {
      mount();
      ctx.dirty = true;
      fitHint.start();
      loop.start();
      draw();
      ctx.place();
    } else {
      menu.hidden = true;
      ctx.history = [];
      box.remove();
      free.remove();
      ctx.pieces.forEach((q) => q.el && q.el.remove());
      ctx.pieces.clear();
    }
    ctx.refreshControls();
    save();
  }

  function changed() {
    // TODO(live-rewrite): embedded mount shares this procedure with the overlay;
    // split the shell and content lifecycle when live is rewritten.
    if (embedded) {
      ctx.dirty = true;
      ctx.refreshControls();
      ctx.place();
      draw();
      return;
    }
    panel.setAttribute('data-slp-live-locked', state.locked ? '1' : '0');
    ctx.dirty = true;
    ctx.refreshControls();
    if (state.open) mount();
    save();
    draw();
    ctx.place();
    ctx.placeMenu();
  }
  ctx.changed = changed;
  if (!embedded) {
  panel.setAttribute('data-slp-live-locked', state.locked ? '1' : '0');

  // Settings saved by another tab or window of the game (the lock, the layout, the looks):
  // taken here and shown, without saving them back.
  settingsStorage.onChange((key, value) => {
    if (key !== STORE_KEY || !value || !adopt(value)) return;
    if (state.locked) menu.hidden = true;
    // the recorder reads the overlay's lock here
    panel.setAttribute('data-slp-live-locked', state.locked ? '1' : '0');
    ctx.dirty = true;
    ctx.refreshControls();
    if (state.open) mount();
    draw();
    ctx.place();
  });

  // Reload BLACKBOX: the menu closes, the floating parts are built again (and trimmed
  // afresh), the history starts over and everything is drawn and placed again.
  window.addEventListener('nfsu2-blackbox-reload', () => {
    menu.hidden = true;
    ctx.pieces.forEach((p) => p.el.remove());
    ctx.pieces.clear();
    ctx.history = [];
    ctx.C = lookOf(ctx);
    changed();
  });

  // Live: on and off, however the overlay is set up.
  button.addEventListener('click', () => { button.blur(); setOpen(!state.open); });
  // Shift + the record key locks the recorder and the overlay together; in separate
  // content-script worlds the recorder asks through this document event.
  document.addEventListener('SLPTuningUtils_NFSU2LiveLock', (event) => {
    const detail = (event as CustomEvent).detail;
    if (typeof detail !== 'string') return;
    try {
      const data = JSON.parse(detail);
      if (!data || typeof data.locked !== 'boolean') return;
      state.locked = data.locked;
      if (state.locked) menu.hidden = true;
      changed();
    } catch (_) { /* ignore malformed lock request */ }
  });
  function openMenu(open) {
    if (open && state.locked) { state.locked = false; }
    menu.hidden = !open;
    if (open) {
      window.dispatchEvent(new CustomEvent('nfsu2-blackbox-menu', { detail: 'live' }));
      if (common) common.refresh();
    }
    changed();
  }
  ctx.setBtn!.addEventListener('click', () => {
    ctx.setBtn!.blur();
    if (!state.open) setOpen(true);
    openMenu(menu.hidden);
  });
  ctx.lockBtn!.addEventListener('click', () => { ctx.lockBtn!.blur(); if (!state.open) return; state.locked = !state.locked; if (state.locked) menu.hidden = true; changed(); });
  // Only one menu at a time: the recorder's own menu closes this one, and the other way round.
  window.addEventListener('nfsu2-blackbox-menu', (event) => { if ((event as CustomEvent).detail !== 'live' && !menu!.hidden) { menu!.hidden = true; changed(); } });

  box.addEventListener('mousedown', (event) => {
    const target = event.target as Element;
    if (!target.closest('input[type=range],input[type=text],input[type=number],select')) event.preventDefault();
  });
  // Nothing in the menu keeps the keyboard (Space or Enter in the game would press the
  // last button again), except a text box while you type in it. One listener covers the
  // parts of the menu that are drawn later too (the lap lists, the theme maker, add-ons).
  box.addEventListener('focusin', (event) => {
    const el = event.target;
    if (el instanceof HTMLElement && !el.matches('input[type=text],input[type=number],select')) el.blur();
  });
  box.addEventListener('click', (event) => {
    const el = (event.target as Element).closest('button') as HTMLElement | null;
    if (!el) return;
    if (el.closest('.bxc')) return; // the shared settings handle their own buttons
    if (el.dataset.a === 'resetpos') { state.pos = {}; changed(); }
    else if (el.dataset.a === 'resetsize') { state.wscale = {}; changed(); }
    else if (el.dataset.a === 'rpmzones') { state.rpmComplementary = 0; state.rpmYellow = 0; state.rpmRed = 0; changed(); }
    else if (el.dataset.p) { state.show = ctx.PRESETS[el.dataset.p].slice(); state.noSpeedo = el.dataset.p === 'No speedo'; changed(); }
  });
  const zoneRpm = (value: string): number => {
    const rpm = Number(value);
    return Number.isFinite(rpm) && rpm > 0 ? Math.min(13000, Math.round(rpm)) : 0;
  };
  menu!.addEventListener('input', (event) => {
    const el = event.target as HTMLInputElement;
    if (el.classList.contains('bxl-search')) return;
    // add-on settings first: an add-on's section can sit inside the shared (.bxc) part of the menu
    if (ctx.EXTRA.some((x) => x.input && x.input(el, state))) { changed(); return; }
    if (el.closest('.bxc')) return;
    if (el.dataset.w) {
      state.show = ctx.WIDGETS.map((w) => w[0]).filter((id) => (menu!.querySelector(`[data-w="${id}"]`) as HTMLInputElement).checked);
    } else if ('opacity' in el.dataset) state.opacity = Number(el.value);
    else if ('minimal' in el.dataset) state.minimal = Object.assign({}, state.minimal, { [el.dataset.minimal ?? '']: el.checked });
    else if ('nospeedo' in el.dataset) state.noSpeedo = el.checked;
    else if ('style' in el.dataset) {
      const id = el.dataset.style;
      state.style = Object.assign({}, state.style, { [id]: el.value });
      // A look picked for a part that is off switches it on, so the change shows.
      if (!state.show.includes(id)) state.show = ctx.WIDGETS.map((w) => w[0]).filter((w) => w === id || state.show.includes(w));
      if (state.noSpeedo && SPEEDO.includes(id)) state.noSpeedo = false;
      el.blur();
    }
    else if ('layout' in el.dataset) {
      // The title bar stays exactly where it is; the parts line up under it.
      const r = box.getBoundingClientRect();
      state.x = r.left;
      state.y = r.top;
      state.free = el.value === 'free';
      el.blur();
    }
    else if ('borderless' in el.dataset) state.borderless = el.checked;
    else if ('reversed' in el.dataset) state.reversed = el.checked;
    else if ('rpmComplementary' in el.dataset) state.rpmComplementary = zoneRpm(el.value);
    else if ('rpmYellow' in el.dataset) state.rpmYellow = zoneRpm(el.value);
    else if ('rpmRed' in el.dataset) state.rpmRed = zoneRpm(el.value);
    else if ('bare' in el.dataset) state.bare = el.checked;
    else if ('outline' in el.dataset) { state.outline = el.value as 'off' | 'normal' | 'strong'; el.blur(); }
    else if ('backing' in el.dataset) state.backing = Number(el.value);
    else if ('fps' in el.dataset) { state.fps = el.value === 'game' ? 'game' : Number(el.value); el.blur(); }
    else if ('two' in el.dataset) {
      state.columns = el.checked ? 2 : 1;
      if (!state.free) state.w = Math.max(160, Math.min(900, Math.round(el.checked ? state.w * 2 : state.w / 2)));
    }
    changed();
  });

  // --- moving and sizing the stacked overlay ------------------------------------

  function dragger(handle: Element, apply: (origin: { px: number; py: number; x: number; y: number; w: number }, dx: number, dy: number) => void): void {
    let origin: { px: number; py: number; x: number; y: number; w: number } | null = null;
    handle.addEventListener('pointerdown', (event) => {
      const pointer = event as PointerEvent;
      if (pointer.button !== 0 || (pointer.target as Element).closest('button')) return;
      const b = box.getBoundingClientRect();
      origin = { px: pointer.clientX, py: pointer.clientY, x: b.left, y: b.top, w: b.width };
      handle.setPointerCapture(pointer.pointerId);
      pointer.preventDefault();
      pointer.stopPropagation();
    });
    handle.addEventListener('pointermove', (event) => {
      const pointer = event as PointerEvent;
      if (!origin) return;
      apply(origin, pointer.clientX - origin.px, pointer.clientY - origin.py);
      arranged();
      ctx.place();
      ctx.placeMenu();
      if (ctx.dirty) draw();
    });
    const end = () => { if (origin) { origin = null; save(); } };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
  // Stacked layout: drag the overlay itself to move it (unlocked).
  dragger(canvas, (o, dx, dy) => { if (state.locked || state.free) return; state.x = o.x + dx; state.y = o.y + dy; });
  // Stacked layout: scroll over the overlay to make it bigger or smaller, double-click for the default size.
  let wheelSave = 0;
  canvas.addEventListener('wheel', (event) => {
    if (state.locked || state.free) return;
    event.preventDefault();
    state.w = Math.round(Math.max(160, Math.min(900, state.w * (event.deltaY < 0 ? 1.06 : 1 / 1.06))));
    arranged();
    ctx.place();
    ctx.placeMenu();
    ctx.dirty = true;
    draw();
    clearTimeout(wheelSave);
    wheelSave = setTimeout(save, 300);
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (state.locked || state.free) return; state.w = PART_WIDTH * (state.columns === 2 ? 2 : 1); ctx.place(); ctx.placeMenu(); ctx.dirty = true; draw(); save(); });

  fitHint = createFitHint(ctx);
  dragger(box.querySelector('.bxl-grip') as Element, (o, dx) => {
    state.x = o.x;
    state.y = o.y;
    state.w = Math.max(160, Math.min(900, (o.w + dx) / painter.widthShare));
    ctx.dirty = true;
  });
  }

  // --- the game's messages and the page -------------------------------------------

  listenCarFeed((m) => {
    const handle = (): void => {
      if (!m) return;
      if (m.nfsu2 === 'car-info') { ctx.carInfo = m; return; }
      if (m.nfsu2 === 'sector') { ctx.sectors.take(m); ctx.dirty = true; return; }
      if (m.nfsu2 !== 'car') return;
      const firstMessage = !ctx.message;
      ctx.message = m;
      const visible = shouldShowLiveOverlay(m);
      box.classList.toggle('bxl-idle', !visible);
      ctx.free?.classList.toggle('bxl-idle', !visible);
      ctx.dirty = true;
      ctx.nosSeen = Math.max(ctx.nosSeen, Number.isFinite(Number(m.nitrous)) ? Number(m.nitrous) : 0);
      if (!state.open) return;
      if (firstMessage) { ctx.refreshControls(); ctx.place(); loop.wake(); }
      const time = performance.now();
      const history = ctx.history;
      history.push({ time, speed: numeric(m.speed) * 3.6, r: numeric(m.rpm) / revsOf(m, ctx.carInfo).limit, t: numeric(m.throttle), b: numeric(m.brake) });
      while (history.length && time - history[0].time > HISTORY_MS) history.shift();
    };
    if (__PROFILE__) profiler.time('live.feed', handle);
    else handle();
  });

  window.addEventListener('resize', () => { if (state.open) { ctx.place(); ctx.placeMenu(); ctx.dirty = true; draw(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.open) { ctx.dirty = true; loop.wake(); draw(); } });
  if (!embedded) {
    // A key pressed while one of the menu's lists still has focus goes to the game, not to the list.
    window.addEventListener('keydown', (event) => {
      const a = document.activeElement as HTMLElement | null;
      if (a && a.tagName === 'SELECT' && box.contains(a)) { event.preventDefault(); a.blur(); }
      // Enter or Esc in a text box hands the keyboard back to the game
      else if (a && a.matches && a.matches('input[type=text],input[type=number]') && box.contains(a) && (event.key === 'Enter' || event.key === 'Escape')) { event.preventDefault(); a.blur(); }
    }, true);
    document.addEventListener('pointerdown', (event) => {
      if (menu && !menu.hidden && !box.contains(event.target as Node) && !ctx.grp?.contains(event.target as Node)) { menu.hidden = true; const a = document.activeElement as HTMLElement | null; if (a && box.contains(a)) a.blur(); ctx.refreshControls(); }
    }, true);
    menu!.addEventListener('change', (event) => { const target = event.target as HTMLElement; if (target.tagName === 'SELECT' || target.matches('input[type=number]')) target.blur(); });
    document.addEventListener('fullscreenchange', () => {
      setTimeout(() => { if (state.open) { mount(); ctx.dirty = true; ctx.place(); } }, 0);
    });
  }

  const readSplitSetting = () => { ctx.sectors.enabled = !common || common.get('secFlash') !== false; };
  readSplitSetting();
  if (common) common.on(() => { readSplitSetting(); ctx.dirty = true; ctx.refreshControls(); if (state.open) draw(); });

  const addonApi = installAddonApi(ctx, !embedded);
  installBrakingPoint(addonApi, options.braking);
  if (!embedded) themeApi().refresh();
  if (embedded) {
    // Widget/content mode: the surface is always on and has no window, menu or button.
    // TODO(live-rewrite): replace this shared mountLive branch with a dedicated
    // content component once the live overlay is rebuilt.
    state.open = true;
    ctx.refreshControls();
    ctx.place();
    loop.start();
    ctx.dirty = true;
    draw();
  } else {
    if (state.open) setOpen(true);
    ctx.refreshControls();
    installDevTools(ctx, loop, fitHint as LiveFitHint);
    panel.classList.remove('bx-no-live');
  }
  document.dispatchEvent(new CustomEvent('SLPTuningUtils_NFSU2LiveReady'));
  return ctx;
}
