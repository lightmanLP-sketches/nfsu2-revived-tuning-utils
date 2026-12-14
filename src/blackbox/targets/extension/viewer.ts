// Extension View: analyzer.html in an iframe, moved with the take over the
// postMessage protocol. Only this target can do that (the userscript page CSP
// forbids frames, and a widget has no iframes at all).
const ANALYZER_URL = 'analyzer.html';
const VIEW_GEOMETRY_KEY = 'nfsu2-blackbox-view';
const ANALYZER_MESSAGE = {
  TAKE: 'nfsu2-blackbox-csv',
  READY: 'nfsu2-blackbox-ready',
  CLOSE: 'nfsu2-blackbox-close',
  LOADING: 'nfsu2-blackbox-loading',
  LOADED: 'nfsu2-blackbox-loaded',
};

export interface ViewerTake {
  csv: string;
  name: string;
}

export function createExtensionViewer(panel: HTMLElement, getTake: () => ViewerTake) {
  const viewer: {
    element: HTMLElement | null;
    frame: HTMLIFrameElement | null;
    ready: boolean;
    note: HTMLElement | null;
    fileLabel: HTMLElement | null;
    resizeObserver: ResizeObserver | null;
  } = {
    element: null,
    frame: null,
    ready: false,
    note: null,
    fileLabel: null,
    resizeObserver: null,
  };

  let savedGeometry: any = null;

  function loadSavedGeometry() {
    if (!savedGeometry) {
      try {
        savedGeometry = JSON.parse(localStorage.getItem(VIEW_GEOMETRY_KEY) || '{}') || {};
      } catch (_) {
        savedGeometry = {};
      }
    }
    return savedGeometry;
  }

  function persistGeometry(patch: any) {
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

  function setImportantStyle(element: HTMLElement, property: string, value: string) {
    element.style.setProperty(property, value, 'important');
  }

  // The preview is a window over the game: it can be moved and resized, and
  // keeps its place and size like the panel does.
  function positionViewer(left: number, top: number, width?: number, height?: number) {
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
    const take = getTake();
    if (!viewer.element || !viewer.frame || !viewer.ready || !take.csv) return;
    if (viewer.note) viewer.note.textContent = 'loading\u2026';
    viewer.frame.contentWindow!.postMessage(
      { type: ANALYZER_MESSAGE.TAKE, csv: take.csv, name: take.name },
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

  // When the game fullscreens an element that cannot hold children, the panel
  // goes into the top layer with the Popover API instead; the preview has to go
  // there too or it would paint below the fullscreen element.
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

  function open() {
    const take = getTake();
    if (!take.csv) return;

    // Already open: show the take it holds now and reload it.
    if (viewer.element) {
      if (viewer.fileLabel) viewer.fileLabel.textContent = take.name;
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

    const frame = element.querySelector('.bxv-frame') as HTMLIFrameElement;
    const note = element.querySelector('.bxv-note') as HTMLElement;
    const fileLabel = element.querySelector('.bxv-file') as HTMLElement;
    const closeButton = element.querySelector('.bxv-close') as HTMLElement;
    const bar = element.querySelector('.bxv-bar') as HTMLElement;
    const grip = element.querySelector('.bxv-grip') as HTMLElement;

    viewer.element = element;
    viewer.frame = frame;
    viewer.ready = false;
    viewer.note = note;
    viewer.fileLabel = fileLabel;
    viewer.resizeObserver = null;

    frame.src = url;
    fileLabel.textContent = take.name;
    closeButton.addEventListener('click', closeViewer);

    bindViewerDrag(bar);
    bindViewerResize(grip);

    // Next to the panel, so it lives in the game's fullscreen element too when
    // the game is full screen (the listener below puts the preview back beside
    // it).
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
      viewer.note!.textContent = 'the analyzer page did not load';
    }, 8000);
  }

  // Drag by the bar, resize by the corner grip: no native resize box, which
  // the iframe would cover.
  function bindViewerDrag(bar: HTMLElement) {
    let dragOrigin: { offsetX: number; offsetY: number } | null = null;

    bar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button') || !viewer.element) return;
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

  function bindViewerResize(grip: HTMLElement) {
    let resizeOrigin: {
      pointerX: number; pointerY: number; width: number; height: number; left: number; top: number;
    } | null = null;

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
      if (viewer.element!.parentElement !== host) host.appendChild(viewer.element!);
      syncTopLayer();
    }, 0);
  });

  return { open, close: closeViewer };
}
