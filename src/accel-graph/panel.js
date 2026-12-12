// Drag the panel by its header, minimize it, and keep it in view in full screen.
// The panel is [data-panel], its header [data-panel-head]; the position and the
// minimized state are remembered per panel in localStorage.
//
// Two extensions of this repository can be installed at once, and each one only
// sees its own scripts: this file therefore names its own panel by id. Set
// PANEL_ID to the panel this copy belongs to (it is the only line that differs
// between the folders).
//
// Full screen: the game puts #stage in the browser's top layer, which no z-index
// can reach over, so the panel is moved inside whatever element is fullscreen
// (and back to the page when full screen ends). If that element cannot hold
// children (canvas, video, iframe...), the panel is put in the top layer itself
// with the Popover API instead. Nothing here reads or changes the game.
(() => {
  'use strict';

  const PANEL_ID = 'nfsu2-accel';

  function start(panel) {
    const head = panel.querySelector('[data-panel-head]');
    if (!head || head.querySelector('.p-btn')) return;

    const KEY = 'nfsu2-panel:' + (panel.dataset.panel || panel.id || 'panel');
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { /* ignore */ }
    const save = () => {
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (_) { /* ignore */ }
    };

    const style = document.createElement('style');
    style.textContent =
      '[data-panel-head]{display:flex;align-items:center;cursor:move;pointer-events:auto;' +
        'user-select:none;touch-action:none}' +
      '[data-panel] .p-btn{margin-left:auto;padding:0 6px;border:0;background:none;color:inherit;' +
        'font:inherit;line-height:1;cursor:pointer;pointer-events:auto}' +
      '[data-panel].p-min > :not([data-panel-head]){display:none !important}' +
      // A [popover] gets its own UA box model: keep this panel's own anchoring.
      '[data-panel][popover]{inset:auto;margin:0;overflow:visible}';
    document.documentElement.appendChild(style);

    const btn = Object.assign(document.createElement('button'), {
      type: 'button',
      className: 'p-btn',
      tabIndex: -1,
    });
    head.appendChild(btn);

    // Keep the whole panel on screen.
    function place(x, y) {
      const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - panel.offsetHeight);
      const set = (k, v) => panel.style.setProperty(k, v, 'important');
      set('left', Math.min(Math.max(0, x), maxX) + 'px');
      set('top', Math.min(Math.max(0, y), maxY) + 'px');
      set('right', 'auto');
      set('bottom', 'auto');
    }

    function minimize(on) {
      panel.classList.toggle('p-min', on);
      btn.textContent = on ? '+' : '\u2013';
      btn.title = on ? 'Restore' : 'Minimize';
      if (typeof saved.x === 'number') place(saved.x, saved.y);
    }

    // --- full screen -------------------------------------------------------

    const HOLDERLESS = /^(CANVAS|VIDEO|AUDIO|IMG|OBJECT|EMBED|IFRAME|INPUT|TEXTAREA|SELECT)$/;
    let popover = false;

    function popoverOff() {
      if (!popover) return;
      popover = false;
      try { panel.hidePopover(); } catch (_) { /* ignore */ }
      panel.removeAttribute('popover');
    }

    function popoverOn() {
      popover = true;
      // Pinned where it is, so the popover's own inset rules cannot move it.
      const r = panel.getBoundingClientRect();
      // Shown once the fullscreen element is in the top layer, so it stacks
      // above it: every fullscreenchange shows it again for that reason.
      panel.setAttribute('popover', 'manual');
      try {
        panel.showPopover();
        place(r.left, r.top);
      } catch (_) {
        // A closed [popover] is display:none: never leave the panel like that.
        popover = false;
        panel.removeAttribute('popover');
      }
    }

    function reparent() {
      const el = document.fullscreenElement;
      if (!el) {
        popoverOff();
        if (panel.parentElement !== document.body) document.body.appendChild(panel);
      } else if (HOLDERLESS.test(el.tagName)) {
        if (typeof panel.showPopover !== 'function') return; // nothing else can be done
        popoverOff();
        popoverOn();
      } else {
        popoverOff();
        if (panel.parentElement !== el) el.appendChild(panel);
      }
      // The viewport is the screen now: keep the panel where it belongs.
      if (typeof saved.x === 'number') place(saved.x, saved.y);
    }

    // --- input -------------------------------------------------------------

    // preventDefault keeps keyboard focus on the game.
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      saved.min = !panel.classList.contains('p-min');
      minimize(saved.min);
      save();
    });

    let grab = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.p-btn')) return;
      const r = panel.getBoundingClientRect();
      grab = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      head.setPointerCapture(e.pointerId);
      e.preventDefault();
      e.stopPropagation();
    });
    head.addEventListener('pointermove', (e) => {
      if (grab) place(e.clientX - grab.dx, e.clientY - grab.dy);
    });
    const drop = () => {
      if (!grab) return;
      grab = null;
      const r = panel.getBoundingClientRect();
      saved.x = r.left;
      saved.y = r.top;
      save();
    };
    head.addEventListener('pointerup', drop);
    head.addEventListener('pointercancel', drop);

    window.addEventListener('resize', () => {
      if (typeof saved.x === 'number') place(saved.x, saved.y);
    });

    document.addEventListener('fullscreenchange', reparent);
    reparent(); // the game may already be fullscreen when this loads

    minimize(!!saved.min);
  }

  const panel = document.getElementById(PANEL_ID);
  if (panel) start(panel);
  else document.addEventListener('DOMContentLoaded', () => {
    const late = document.getElementById(PANEL_ID);
    if (late) start(late);
  }, { once: true });
})();
