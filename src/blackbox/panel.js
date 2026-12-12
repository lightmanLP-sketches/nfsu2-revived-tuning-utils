// Panel extras: drag the BLACKBOX window by its title bar, or minimize it.
// Recording is not touched. Only the window position and state are remembered.
(() => {
  'use strict';

  const panel = document.getElementById('nfsu2-blackbox');
  const titleBar = panel && panel.querySelector('.bx-head');
  if (!titleBar || titleBar.querySelector('.bx-min-btn')) return;

  const STORAGE_KEY = 'nfsu2-blackbox-panel';
  const MINIMIZE_LABEL = { open: '–', closed: '+' };
  // A fullscreen element lives in the browser's top layer, where no z-index can
  // reach it. The panel is moved *inside* that element instead. Elements that
  // cannot hold children need the Popover API as a fallback.
  const ELEMENTS_WITHOUT_CHILDREN =
    /^(CANVAS|VIDEO|AUDIO|IMG|OBJECT|EMBED|IFRAME|INPUT|TEXTAREA|SELECT)$/;

  let panelState = {};
  try {
    panelState = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch (_) {
    panelState = {};
  }

  function savePanelState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(panelState));
    } catch (_) {
      // Storage may be full or blocked; the panel still works this session.
    }
  }

  function setImportantStyle(element, property, value) {
    element.style.setProperty(property, value, 'important');
  }

  // Keep the whole window on screen.
  function placePanel(left, top) {
    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);
    setImportantStyle(panel, 'left', Math.min(Math.max(0, left), maxLeft) + 'px');
    setImportantStyle(panel, 'top', Math.min(Math.max(0, top), maxTop) + 'px');
    setImportantStyle(panel, 'right', 'auto');
    setImportantStyle(panel, 'bottom', 'auto');
  }

  // --- fullscreen ----------------------------------------------------------

  let usingPopover = false;

  function disablePopover() {
    if (!usingPopover) return;
    usingPopover = false;
    try {
      panel.hidePopover();
    } catch (_) {
      // Already closed.
    }
    panel.removeAttribute('popover');
  }

  function enablePopover() {
    usingPopover = true;
    // Shown once the fullscreen element is in the top layer, so it stacks above
    // it: every fullscreenchange shows it again for that reason.
    panel.setAttribute('popover', 'manual');
    try {
      panel.showPopover();
    } catch (_) {
      // A closed [popover] is display:none: never leave the panel like that.
      usingPopover = false;
      panel.removeAttribute('popover');
    }
  }

  function followFullscreenHost() {
    const fullscreenElement = document.fullscreenElement;

    if (!fullscreenElement) {
      disablePopover();
      if (panel.parentElement !== document.body) document.body.appendChild(panel);
    } else if (ELEMENTS_WITHOUT_CHILDREN.test(fullscreenElement.tagName)) {
      if (typeof panel.showPopover !== 'function') return;
      disablePopover();
      enablePopover();
    } else {
      disablePopover();
      if (panel.parentElement !== fullscreenElement) {
        fullscreenElement.appendChild(panel);
      }
    }

    // The viewport is the screen now: put the window back where it belongs.
    if (typeof panelState.x === 'number') placePanel(panelState.x, panelState.y);
  }

  // --- minimize ------------------------------------------------------------

  const minimizeButton = document.createElement('button');
  minimizeButton.type = 'button';
  minimizeButton.className = 'bx-min-btn';
  minimizeButton.tabIndex = -1;
  titleBar.appendChild(minimizeButton);

  function setMinimized(minimized) {
    panel.classList.toggle('bx-min', minimized);
    minimizeButton.textContent = minimized ? MINIMIZE_LABEL.closed : MINIMIZE_LABEL.open;
    minimizeButton.title = minimized ? 'Restore' : 'Minimize';
    if (typeof panelState.x === 'number') placePanel(panelState.x, panelState.y);
  }

  // preventDefault keeps keyboard focus on the game.
  minimizeButton.addEventListener('mousedown', (event) => event.preventDefault());
  minimizeButton.addEventListener('click', () => {
    panelState.min = !panel.classList.contains('bx-min');
    setMinimized(panelState.min);
    savePanelState();
  });

  // --- dragging ------------------------------------------------------------

  let dragOrigin = null;

  titleBar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target === minimizeButton) return;
    const bounds = panel.getBoundingClientRect();
    dragOrigin = {
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
    };
    titleBar.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
  });

  titleBar.addEventListener('pointermove', (event) => {
    if (!dragOrigin) return;
    placePanel(event.clientX - dragOrigin.offsetX, event.clientY - dragOrigin.offsetY);
  });

  function finishDrag() {
    if (!dragOrigin) return;
    dragOrigin = null;
    const bounds = panel.getBoundingClientRect();
    panelState.x = bounds.left;
    panelState.y = bounds.top;
    savePanelState();
  }

  titleBar.addEventListener('pointerup', finishDrag);
  titleBar.addEventListener('pointercancel', finishDrag);

  window.addEventListener('resize', () => {
    if (typeof panelState.x === 'number') placePanel(panelState.x, panelState.y);
  });

  document.addEventListener('fullscreenchange', followFullscreenHost);
  followFullscreenHost(); // the game may already be fullscreen when this loads

  setMinimized(Boolean(panelState.min));
})();
