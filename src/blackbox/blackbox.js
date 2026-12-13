// Blackbox keeps every car feed message as raw CSV: every field the feed sends,
// exactly as sent. No calculations and no derived columns.
(() => {
  'use strict';

  if (document.getElementById('nfsu2-blackbox') || !window.NFSU2CSV) return;

  const CSV = window.NFSU2CSV;
  const FEED_EVENT = window.NFSU2Feed ? window.NFSU2Feed.eventName : 'nfsu2-blackbox-feed';
  const MAX_ROWS = 300000;

  // The car's own fields: only these are recorded, with their children. Every
  // other part of the car message is left out - the feed envelope, the game
  // state, the race and police, where the car is, the view and the weather.
  // A car field the game adds later is ignored until it is listed here.
  const CAR_FIELDS = [
    // frame and car
    'frame', 'time', 'dt', 'car', 'carModel', 'carKey',
    // engine and controls
    'speed', 'speedFwd', 'distance',
    'rpm', 'rpmIdle', 'rpmRedline', 'rpmMax', 'gear', 'manual',
    'throttle', 'brake', 'handbrake', 'steer', 'steerAngle', 'clutch',
    'engineLoad', 'nitrous', 'nitrousOn', 'turbo', 'boost',
    // lamps, body and damage
    'lights', 'signals', 'body', 'horn', 'neon', 'damage',
    // motion and wheels
    'pos', 'vel', 'velLocal', 'accel', 'angVel', 'yaw', 'pitch', 'roll',
    'airborne', 'slipAngle', 'wheels',
    // driving modes
    'drift', 'cruise',
    // the car's events, without the police ones
    'events.shiftsUp', 'events.shiftsDown', 'events.impacts',
    'events.impactDv', 'events.impactDir', 'events.impactSpeed',
    'events.impactWith', 'events.landings', 'events.landingSpeed',
    'events.landingAir', 'events.nitrousStarts', 'events.resets',
    'events.repairs',
  ];

  const ANALYZER_URL = 'analyzer.html';
  const VIEW_GEOMETRY_KEY = 'nfsu2-blackbox-view';
  const ANALYZER_MESSAGE = {
    TAKE: 'nfsu2-blackbox-csv',
    READY: 'nfsu2-blackbox-ready',
    CLOSE: 'nfsu2-blackbox-close',
    LOADING: 'nfsu2-blackbox-loading',
    LOADED: 'nfsu2-blackbox-loaded',
  };

  const recorder = {
    feedReady: false,
    latestMessage: null,
    columns: null,
    rows: [],
    recording: false,
    startedAt: 0,
    lastRowCount: 0,
    lastDurationMs: 0,
    csv: '',
    fileName: '',
    armed: false, // true once the car has stood still since the last stop
  };

  // --- panel ---------------------------------------------------------------

  const panel = document.createElement('div');
  panel.id = 'nfsu2-blackbox';
  panel.innerHTML = `
    <div class="bx-head">
      <span class="bx-dot"></span>
      <span class="bx-title">BLACKBOX</span>
    </div>
    <div class="bx-row">
      <button type="button" class="bx-rec" tabindex="-1">Record</button>
      <button type="button" class="bx-dl" tabindex="-1" disabled>CSV</button>
      <button type="button" class="bx-view" tabindex="-1" disabled title="Open the take in the analyzer">View</button>
    </div>
    <label class="bx-auto"><input type="checkbox" class="bx-auto-cb" tabindex="-1"> start when the car moves</label>
    <div class="bx-stats">no feed</div>
    <div class="bx-car"></div>
    <div class="bx-hint">car fields only, every message, nothing derived</div>
  `;

  const elements = {
    recordButton: panel.querySelector('.bx-rec'),
    downloadButton: panel.querySelector('.bx-dl'),
    viewButton: panel.querySelector('.bx-view'),
    autoCheckbox: panel.querySelector('.bx-auto-cb'),
    stats: panel.querySelector('.bx-stats'),
    car: panel.querySelector('.bx-car'),
  };

  // The panel must not take keyboard focus: the game listens on the page, so a
  // focused button would swallow Space / arrows and break driving.
  function keepKeyboardOnGame(element) {
    element.tabIndex = -1;
    element.addEventListener('focus', () => element.blur());
    element.addEventListener('click', () => element.blur());
  }
  [
    elements.recordButton,
    elements.downloadButton,
    elements.viewButton,
    elements.autoCheckbox,
  ].forEach(keepKeyboardOnGame);

  // --- CSV file ------------------------------------------------------------

  function timestampForFileName() {
    return new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .replace('Z', '');
  }

  function downloadCsv(text, fileName) {
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    (document.body || document.documentElement).appendChild(link);
    link.click();
    setTimeout(() => {
      link.remove();
      URL.revokeObjectURL(url);
    }, 2000);
  }

  // --- recording -----------------------------------------------------------

  function startRecording() {
    if (recorder.recording) return;
    recorder.recording = true;
    recorder.columns = null;
    recorder.rows = [];
    // The last finished take stays downloadable until a new Stop replaces it.
    recorder.startedAt = performance.now();
    recorder.lastRowCount = 0;
    recorder.lastDurationMs = 0;
    updatePanel();
  }

  function stopRecording() {
    if (!recorder.recording) return;
    recorder.recording = false;
    recorder.lastRowCount = recorder.rows.length;
    recorder.lastDurationMs = performance.now() - recorder.startedAt;
    recorder.csv = CSV.makeCsv(recorder.columns || [], recorder.rows);
    recorder.fileName = 'nfsu2-blackbox-' + timestampForFileName() + '.csv';
    recorder.rows = [];
    recorder.armed = false; // do not auto-start again until the car has stood still
    // No automatic download: the result waits for the CSV button.
    updatePanel();
  }

  // While a new take is recording, the CSV button still holds the previous one:
  // its name says so (-prev-) so an old file cannot pass for this run.
  function outputFileName() {
    return recorder.recording
      ? recorder.fileName.replace('nfsu2-blackbox-', 'nfsu2-blackbox-prev-')
      : recorder.fileName;
  }

  // --- analyzer preview ----------------------------------------------------
  // View opens the bundled analyzer page in an overlay over the game and hands
  // it the finished take - the same CSV the CSV button downloads. The page is
  // a copy of analyzer.html with a small postMessage hook added; opened on its
  // own it still works as before.

  const viewer = {
    element: null,       // the window element while open
    frame: null,         // its <iframe>
    ready: false,
    note: null,
    fileLabel: null,
    resizeObserver: null,
  };

  let savedGeometry = null;

  function loadSavedGeometry() {
    if (!savedGeometry) {
      try {
        savedGeometry = JSON.parse(localStorage.getItem(VIEW_GEOMETRY_KEY)) || {};
      } catch (_) {
        savedGeometry = {};
      }
    }
    return savedGeometry;
  }

  function persistGeometry(patch) {
    Object.assign(loadSavedGeometry(), patch);
    try {
      localStorage.setItem(VIEW_GEOMETRY_KEY, JSON.stringify(savedGeometry));
    } catch (_) {
      // Storage may be full or blocked; the viewer still works this session.
    }
  }

  function persistCurrentViewerGeometry() {
    if (!viewer.element) return;
    const bounds = viewer.element.getBoundingClientRect();
    persistGeometry({
      x: bounds.left,
      y: bounds.top,
      w: bounds.width,
      h: bounds.height,
    });
  }

  function setImportantStyle(element, property, value) {
    element.style.setProperty(property, value, 'important');
  }

  // The preview is a window over the game: it can be moved and resized, and
  // keeps its place and size like the panel does.
  function positionViewer(left, top, width, height) {
    const element = viewer.element;
    if (!element) return;

    if (typeof width === 'number' && width > 0) {
      setImportantStyle(element, 'width', Math.min(width, window.innerWidth - 24) + 'px');
    }
    if (typeof height === 'number' && height > 0) {
      setImportantStyle(element, 'height', Math.min(height, window.innerHeight - 24) + 'px');
    }

    const maxLeft = Math.max(0, window.innerWidth - element.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - element.offsetHeight);
    setImportantStyle(element, 'left', Math.min(Math.max(0, left), maxLeft) + 'px');
    setImportantStyle(element, 'top', Math.min(Math.max(0, top), maxTop) + 'px');
    setImportantStyle(element, 'right', 'auto');
    setImportantStyle(element, 'bottom', 'auto');
  }

  function defaultGeometry() {
    const width = Math.min(1100, Math.round(window.innerWidth * 0.8));
    const height = Math.min(780, Math.round(window.innerHeight * 0.82));
    return {
      w: width,
      h: height,
      x: Math.round((window.innerWidth - width) / 2),
      y: Math.round((window.innerHeight - height) / 2),
    };
  }

  function analyzerPageUrl() {
    try {
      return chrome.runtime.getURL(ANALYZER_URL) + '?embed=1';
    } catch (_) {
      return '';
    }
  }

  function postTakeToAnalyzer() {
    if (!viewer.element || !viewer.frame || !viewer.ready || !recorder.csv) return;
    if (viewer.note) viewer.note.textContent = 'loading\u2026';
    viewer.frame.contentWindow.postMessage(
      {
        type: ANALYZER_MESSAGE.TAKE,
        csv: recorder.csv,
        name: outputFileName(),
      },
      '*'
    );
  }

  function closeViewer() {
    if (!viewer.element) return;

    persistCurrentViewerGeometry();

    if (viewer.resizeObserver) {
      viewer.resizeObserver.disconnect();
      viewer.resizeObserver = null;
    }

    if (viewer.element.hasAttribute('popover')) {
      try {
        viewer.element.hidePopover();
      } catch (_) {
        // Already closed.
      }
    }

    viewer.element.remove();
    viewer.element = null;
    viewer.frame = null;
    viewer.ready = false;
    viewer.note = null;
    viewer.fileLabel = null;
  }

  // When the game fullscreens an element that cannot hold children, panel.js
  // puts the panel in the top layer with the Popover API instead; the preview
  // has to go there too or it would paint below the fullscreen element.
  function syncTopLayer() {
    if (!viewer.element) return;

    if (panel.hasAttribute('popover')) {
      if (!viewer.element.hasAttribute('popover')) {
        viewer.element.setAttribute('popover', 'manual');
      }
      try {
        viewer.element.showPopover();
      } catch (_) {
        // Already open or unavailable.
      }
    } else if (viewer.element.hasAttribute('popover')) {
      try {
        viewer.element.hidePopover();
      } catch (_) {
        // Already closed.
      }
      viewer.element.removeAttribute('popover');
    }
  }

  function openViewer() {
    if (!recorder.csv) return;

    // Already open: show the take it holds now and reload it.
    if (viewer.element) {
      if (viewer.fileLabel) viewer.fileLabel.textContent = outputFileName();
      postTakeToAnalyzer();
      return;
    }

    const url = analyzerPageUrl();
    if (!url) return;

    const element = document.createElement('div');
    element.id = 'nfsu2-blackbox-view';
    element.innerHTML = `
      <div class="bxv-bar">
        <span class="bxv-title">ANALYZER</span>
        <span class="bxv-file"></span>
        <span class="bxv-note"></span>
        <button type="button" class="bxv-close" tabindex="-1">Close</button>
      </div>
      <iframe class="bxv-frame" title="Blackbox analyzer"></iframe>
      <div class="bxv-grip" title="Resize"></div>
    `;

    const frame = element.querySelector('.bxv-frame');
    const note = element.querySelector('.bxv-note');
    const fileLabel = element.querySelector('.bxv-file');
    const closeButton = element.querySelector('.bxv-close');
    const bar = element.querySelector('.bxv-bar');
    const grip = element.querySelector('.bxv-grip');

    viewer.element = element;
    viewer.frame = frame;
    viewer.ready = false;
    viewer.note = note;
    viewer.fileLabel = fileLabel;
    viewer.resizeObserver = null;

    frame.src = url;
    fileLabel.textContent = outputFileName();
    closeButton.addEventListener('click', closeViewer);

    bindViewerDrag(bar);
    bindViewerResize(grip);

    // Next to the panel, so it lives in the game's fullscreen element too when
    // the game is full screen (panel.js moves the panel; the listener below
    // puts the preview back beside it).
    (panel.parentElement || document.body).appendChild(element);

    const geometry = loadSavedGeometry();
    const fallback = defaultGeometry();
    positionViewer(
      typeof geometry.x === 'number' ? geometry.x : fallback.x,
      typeof geometry.y === 'number' ? geometry.y : fallback.y,
      geometry.w || fallback.w,
      geometry.h || fallback.h
    );
    syncTopLayer();

    if (typeof ResizeObserver === 'function') {
      let frameRequest = 0;
      const observer = new ResizeObserver(() => {
        if (frameRequest) return;
        frameRequest = requestAnimationFrame(() => {
          frameRequest = 0;
          persistCurrentViewerGeometry();
        });
      });
      observer.observe(element);
      viewer.resizeObserver = observer;
    }

    // A page that blocks extension frames leaves the window empty: say so.
    setTimeout(() => {
      if (!viewer.element || viewer.ready) return;
      viewer.note.textContent = 'the analyzer page did not load';
    }, 8000);
  }

  // Drag by the bar, resize by the corner grip: no native resize box, which
  // the iframe would cover.
  function bindViewerDrag(bar) {
    let dragOrigin = null;

    bar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('button') || !viewer.element) return;
      const bounds = viewer.element.getBoundingClientRect();
      dragOrigin = {
        offsetX: event.clientX - bounds.left,
        offsetY: event.clientY - bounds.top,
      };
      bar.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    bar.addEventListener('pointermove', (event) => {
      if (!dragOrigin) return;
      positionViewer(event.clientX - dragOrigin.offsetX, event.clientY - dragOrigin.offsetY);
    });

    function finishDrag() {
      if (!dragOrigin) return;
      dragOrigin = null;
      persistCurrentViewerGeometry();
    }

    bar.addEventListener('pointerup', finishDrag);
    bar.addEventListener('pointercancel', finishDrag);
  }

  function bindViewerResize(grip) {
    let resizeOrigin = null;

    grip.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !viewer.element) return;
      const bounds = viewer.element.getBoundingClientRect();
      resizeOrigin = {
        pointerX: event.clientX,
        pointerY: event.clientY,
        width: bounds.width,
        height: bounds.height,
        left: bounds.left,
        top: bounds.top,
      };
      grip.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    });

    grip.addEventListener('pointermove', (event) => {
      if (!resizeOrigin) return;
      const width = Math.max(
        360,
        Math.min(window.innerWidth - 24, resizeOrigin.width + event.clientX - resizeOrigin.pointerX)
      );
      const height = Math.max(
        220,
        Math.min(window.innerHeight - 24, resizeOrigin.height + event.clientY - resizeOrigin.pointerY)
      );
      positionViewer(resizeOrigin.left, resizeOrigin.top, width, height);
    });

    function finishResize() {
      if (!resizeOrigin) return;
      resizeOrigin = null;
      persistCurrentViewerGeometry();
    }

    grip.addEventListener('pointerup', finishResize);
    grip.addEventListener('pointercancel', finishResize);
  }

  // Keep the moved window on screen when the viewport changes.
  window.addEventListener('resize', () => {
    if (!viewer.element) return;
    const bounds = viewer.element.getBoundingClientRect();
    positionViewer(bounds.left, bounds.top);
  });

  window.addEventListener('message', (event) => {
    if (!viewer.frame || event.source !== viewer.frame.contentWindow) return;

    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === ANALYZER_MESSAGE.READY) {
      viewer.ready = true;
      postTakeToAnalyzer();
    } else if (data.type === ANALYZER_MESSAGE.CLOSE) {
      closeViewer();
    } else if (data.type === ANALYZER_MESSAGE.LOADING) {
      if (viewer.note) viewer.note.textContent = 'loading\u2026';
    } else if (data.type === ANALYZER_MESSAGE.LOADED) {
      if (viewer.note) viewer.note.textContent = 'loaded ' + String(data.name || '');
    }
  });

  // Escape closes the preview even when the iframe is not the focused frame.
  document.addEventListener('keydown', (event) => {
    if (viewer.element && event.key === 'Escape') closeViewer();
  });

  // The game moves its fullscreen element in and out of the top layer; the
  // overlay has to sit in the same place as the panel to stay visible.
  document.addEventListener('fullscreenchange', () => {
    if (!viewer.element) return;
    setTimeout(() => {
      const host = panel.parentElement || document.body;
      if (viewer.element.parentElement !== host) host.appendChild(viewer.element);
      syncTopLayer();
    }, 0);
  });

  // --- recording input -----------------------------------------------------

  function handleCarMessage(message) {
    recorder.feedReady = true;
    recorder.latestMessage = message;

    // Auto only arms again after the car has stood still: stopping a recording
    // mid-run does not start a new one while still rolling.
    if (!message.car || typeof message.speed !== 'number' || message.speed <= 1) {
      recorder.armed = true;
    }

    if (!recorder.recording) {
      // Start when the car actually moves, not when it spawns on the grid.
      // One shot: firing turns the option off, so it never starts on its own
      // again until it is ticked again.
      const shouldAutoStart =
        elements.autoCheckbox.checked &&
        recorder.armed &&
        message.car &&
        message.state &&
        message.state.driving &&
        typeof message.speed === 'number' &&
        message.speed > 1;

      if (shouldAutoStart) {
        elements.autoCheckbox.checked = false;
        startRecording();
      } else {
        return;
      }
    }

    if (!recorder.columns) recorder.columns = CSV.columnsOf(message, CAR_FIELDS);
    recorder.rows.push(CSV.rowFrom(message, recorder.columns));
    if (recorder.rows.length >= MAX_ROWS) stopRecording();
  }

  // --- panel updates -------------------------------------------------------

  function updatePanel() {
    elements.recordButton.textContent = recorder.recording ? 'Stop' : 'Record';
    elements.downloadButton.disabled = !recorder.csv;
    elements.viewButton.disabled = !recorder.csv;

    // While a new take records, CSV (and View) hold the previous one: say so on
    // the button, not only in the file name.
    const holdsPreviousTake = recorder.recording && Boolean(recorder.csv);
    elements.downloadButton.textContent = holdsPreviousTake ? 'CSV (last)' : 'CSV';
    elements.downloadButton.title = holdsPreviousTake
      ? 'The previous take, recorded before this one - Stop to finish this run'
      : recorder.csv
        ? 'Download the take'
        : 'Record a take first';
    elements.viewButton.title = holdsPreviousTake
      ? 'View the previous take'
      : 'Open the take in the analyzer';

    panel.classList.toggle('bx-prev', holdsPreviousTake);
    panel.classList.toggle('bx-live', recorder.recording);

    const rowCount = recorder.recording ? recorder.rows.length : recorder.lastRowCount;
    const durationMs = recorder.recording
      ? performance.now() - recorder.startedAt
      : recorder.lastDurationMs;
    const durationSeconds = durationMs / 1000;
    const rate = durationSeconds > 0.5 ? Math.round(rowCount / durationSeconds) : 0;

    elements.stats.textContent = recorder.feedReady
      ? rowCount.toLocaleString() +
        ' rows · ' +
        durationSeconds.toFixed(1) +
        ' s' +
        (rate ? ' · ' + rate + ' Hz' : '') +
        (!recorder.recording && recorder.csv ? ' · CSV ready' : '')
      : 'no feed';

    const message = recorder.latestMessage;
    elements.car.textContent =
      message && message.car
        ? message.carModel +
          ' · gear ' +
          message.gear +
          ' · ' +
          Math.round(message.rpm) +
          ' rpm · ' +
          Math.round(message.speed * 3.6) +
          ' km/h'
        : '';
  }

  elements.recordButton.addEventListener('click', () => {
    if (recorder.recording) stopRecording();
    else startRecording();
  });

  elements.downloadButton.addEventListener('click', () => {
    if (!recorder.csv) return;
    const suggested = outputFileName().replace(/\.csv$/i, '');
    const entered = window.prompt('Enter a file name for the CSV:', suggested);
    if (entered === null) return;
    const safeName = entered.trim()
      .replace(/\.csv$/i, '')
      .replace(/[\\/:*?\"<>|\x00-\x1f]/g, '-')
      .replace(/[. ]+$/g, '')
      .trim();
    if (!safeName) {
      window.alert('Please enter a valid file name.');
      return;
    }
    downloadCsv(recorder.csv, safeName + '.csv');
  });

  elements.viewButton.addEventListener('click', openViewer);

  window.addEventListener(FEED_EVENT, (event) => {
    const message = event.detail;
    if (!message) return;
    if (message.nfsu2 === 'car') handleCarMessage(message);
  });

  function mountPanel() {
    (document.body || document.documentElement).appendChild(panel);
    setInterval(updatePanel, 500);
    updatePanel();
  }

  if (document.body) mountPanel();
  else document.addEventListener('DOMContentLoaded', mountPanel, { once: true });
})();
