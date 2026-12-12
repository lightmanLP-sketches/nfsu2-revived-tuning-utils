// ==UserScript==
// @name        NFSU2 Blackbox
// @version     1.2.0
// @description Records every car feed message as raw CSV for tuning analysis.
// @namespace   nfsu2-blackbox
// @author      Converter Script
// @match       *://nfsu2.xyz/*
// @match       *://*.nfsu2.xyz/*
// @grant       GM_setValue
// @grant       GM_getValue
// @grant       GM_listValues
// @grant       GM_deleteValue
// @grant       GM_xmlhttpRequest
// @grant       GM_registerMenuCommand
// @grant       GM_openInTab
// @run-at      document-idle
// @downloadURL https://raw.githubusercontent.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/master/build/nfsu2-blackbox.user.js
// @updateURL   https://raw.githubusercontent.com/lightmanLP-sketches/nfsu2-revived-tuning-utils/master/build/nfsu2-blackbox.user.js
// ==/UserScript==
// --- Blackbox View: analyzer in a Shadow DOM window ------------------------
(() => {
  // node_modules/shadow-html-renderer/dist/shadow-html-renderer.js
  function uid() {
    return `uid-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
  function normalizeHtml(e) {
    return e ? e.trim() : "";
  }
  function normalizeAttr(e) {
    return e ? e.trim() : "";
  }
  function findPlaceholderNode(e, c) {
    let l = document.createTreeWalker(e, NodeFilter.SHOW_COMMENT, null), u;
    for (; u = l.nextNode(); ) {
      let e2 = u;
      if (e2.nodeValue?.includes(`SCRIPT_PLACEHOLDER:${c}`)) return e2;
    }
    return null;
  }
  function stripComments(e) {
    return e.replace(/\/\*[\s\S]*?\*\//g, "");
  }
  function extractFontFaceBlocks(e) {
    let c = [], l = 0;
    for (; l < e.length; ) {
      let u = e.indexOf("@font-face", l);
      if (u === -1) break;
      let d = e.indexOf("{", u);
      if (d === -1) break;
      let f = 1, p = d + 1;
      for (; p < e.length && f > 0; ) {
        let c2 = e[p];
        c2 === "{" ? f++ : c2 === "}" && f--, p++;
      }
      if (f === 0) {
        let l2 = e.substring(u, p).trim();
        c.push(l2);
      }
      l = p;
    }
    return c;
  }
  function createImportRegex() {
    return /@import\s+(?:url\(\s*(["']?)([^)"']+)\1\s*\)|(["'])([^"']+)\3)[^;]*;/gi;
  }
  function resolveUrl(e, c) {
    try {
      return new URL(e, c).toString();
    } catch {
      return e;
    }
  }
  function rebaseUrls(e, c) {
    return e.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']+))\s*\)/gi, (e2, l, u, d) => {
      let f = (l ?? u ?? d ?? "").trim(), p = l == null ? u == null ? "" : "'" : '"';
      if (/^(data:|blob:|http:|https:|\/\/|#)/i.test(f)) return `url(${p}${f}${p})`;
      let m = f;
      try {
        m = new URL(f, c).toString();
      } catch {
      }
      return `url(${p}${m}${p})`;
    });
  }
  function getDocBaseUrl(e) {
    let c = e.querySelector("base[href]")?.getAttribute("href")?.trim();
    try {
      if (c) return new URL(c, document.baseURI).toString();
    } catch {
    }
    return document.baseURI || (typeof location < "u" ? location.href : "");
  }
  async function collectFontFaceRulesFromDocument(e) {
    let c = /* @__PURE__ */ new Set(), l = /* @__PURE__ */ new Set(), u = createImportRegex();
    async function _(e2, p) {
      let g = stripComments(e2);
      for (let e3 of extractFontFaceBlocks(g)) c.add(rebaseUrls(e3, p));
      let v2;
      for (u.lastIndex = 0; v2 = u.exec(g); ) {
        let e3 = (v2[2] || v2[4] || "").trim();
        if (!e3) continue;
        let c2 = resolveUrl(e3, p);
        if (!l.has(c2)) {
          l.add(c2);
          try {
            let e4 = await fetch(c2);
            if (!e4.ok) continue;
            await _(await e4.text(), c2);
          } catch {
          }
        }
      }
    }
    let v = getDocBaseUrl(e), y = e.querySelectorAll("style");
    for (let e2 of Array.from(y)) await _(e2.textContent || "", v);
    try {
      let c2 = e.querySelectorAll('link[rel~="stylesheet"][href], link[rel="preload"][as="style"][href]');
      for (let e2 of Array.from(c2)) {
        if ((e2.getAttribute("rel") || "").toLowerCase().includes("alternate") || e2.hasAttribute("disabled")) continue;
        let c3 = e2.getAttribute("media")?.trim();
        if (c3) try {
          if (typeof window < "u" && typeof window.matchMedia == "function" && !window.matchMedia(c3).matches) continue;
        } catch {
        }
        let u2 = e2.getAttribute("href")?.trim() || "";
        if (!u2) continue;
        let d = resolveUrl(u2, v);
        if (!l.has(d)) {
          l.add(d);
          try {
            let e3 = await fetch(d);
            if (!e3.ok) continue;
            await _(await e3.text(), d);
          } catch {
          }
        }
      }
    } catch {
    }
    return c;
  }
  function injectFontFaces(e, c = "shadow-dom-fonts") {
    let l = document.getElementById(c);
    l || (l = document.createElement("style"), l.id = c, document.head.appendChild(l));
    let u = l.textContent || "", d = "";
    for (let c2 of e) u.includes(c2) || (d += (d ? "\n" : "") + c2);
    d && (l.textContent += (l.textContent ? "\n" : "") + d);
  }
  function extractScriptsWithPlaceholders(c) {
    let l = [], u = Array.from(c.querySelectorAll("script"));
    for (let c2 of u) {
      let u2 = uid(), d = {};
      for (let e of Array.from(c2.attributes)) d[e.name] = e.value;
      let f = c2.hasAttribute("async"), p = c2.hasAttribute("defer"), m = (d.type || "").trim().toLowerCase() === "module", h = c2.src ? null : c2.textContent ?? "", g = document.createComment(`SCRIPT_PLACEHOLDER:${u2}`);
      c2.replaceWith(g), l.push({
        id: u2,
        attrs: d,
        code: h,
        hasSrc: !!c2.src,
        isAsync: f,
        isDefer: p,
        isModule: m
      });
    }
    return l;
  }
  function createExecutableScript(e) {
    let c = document.createElement("script");
    for (let [l, u] of Object.entries(e.attrs)) l === "async" || l === "defer" || l === "type" || l === "src" || c.setAttribute(l, u);
    return e.isModule && (c.type = "module"), e.isAsync && (c.async = true), e.isDefer && (c.defer = true), e.hasSrc && e.attrs.src ? c.src = normalizeAttr(e.attrs.src) : e.code != null && (c.textContent = e.code), c;
  }
  function insertScriptAtPlaceholder(e, c) {
    return new Promise((l) => {
      let d = findPlaceholderNode(e, c.id);
      if (!d) {
        l();
        return;
      }
      let f = createExecutableScript(c);
      c.hasSrc && c.attrs.src ? (f.addEventListener("load", () => l(), { once: true }), f.addEventListener("error", (e2) => {
        console.error(`Error loading script ${c.attrs.src}`, e2), l();
      }, { once: true }), d.replaceWith(f)) : (d.replaceWith(f), queueMicrotask(() => l()));
    });
  }
  async function extractAndInjectFontFaces(e, c = "shadow-dom-fonts") {
    let l = await collectFontFaceRulesFromDocument(e);
    l.size > 0 && injectFontFaces(l, c);
  }
  async function renderIntoShadowRoot(e, l) {
    for (; e.firstChild; ) e.removeChild(e.firstChild);
    let u = new DOMParser().parseFromString(normalizeHtml(l), "text/html");
    await extractAndInjectFontFaces(u);
    let d = extractScriptsWithPlaceholders(u.documentElement), f = document.importNode(u.documentElement, true);
    e.appendChild(f);
    let p = [], m = [], h = [];
    for (let e2 of d) e2.isAsync ? m.push(e2) : e2.isDefer ? h.push(e2) : p.push(e2);
    for (let c of p) await insertScriptAtPlaceholder(e, c);
    for (let c of m) insertScriptAtPlaceholder(e, c);
    await Promise.resolve();
    for (let c of h) await insertScriptAtPlaceholder(e, c);
  }

  // analyzer-view.js
  var ANALYZER_HTML = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Blackbox Analyzer</title>\n<meta name="claude:search" content="A racing telemetry viewer. Load car data CSV recordings from your own computer to see a lap or sprint breakdown, a route map, charts over distance, corner by corner tables and a comparison between runs. Dark dashboard style, works like a data logger analysis tool.">\n\n</head>\n<body>\n<h1>Blackbox Analyzer</h1>\n<div class="dim">Your CSV files are read and saved in this browser only. Nothing is uploaded.</div>\n<label id="drop">Drop Blackbox CSV files here, or click to choose (one for a breakdown, two or more to compare)\n<input id="file" type="file" accept=".csv,text/csv" multiple hidden></label>\n<div id="msg" class="warn"></div>\n<div id="app" hidden>\n  <div class="tabs"><button id="t-compare" class="on">Compare all</button><button id="t-details">Details</button></div>\n  <div class="chips" style="margin-top:12px"><span class="dim">Finish at</span><input type="number" id="finish" step="0.01" min="0.1" style="width:90px"><span class="dim">km</span><button id="finishauto">Auto</button><button id="finishzoom">Use zoom end</button></div>\n  <div id="compare">\n    <div class="tiles" id="tiles" style="margin-top:12px"></div>\n    <h2>Leaderboard</h2><div class="dim">Click a column title to sort. Tick a run to include it in the Details charts.</div><div class="card tw"><table id="board"></table></div>\n    <div id="others" class="dim"></div>\n    <h2>Section by section</h2><div class="dim">Seconds lost to the fastest run in each 500 m. Blue is the fastest; the redder, the more lost.</div><div class="card tw"><table id="heat" class="heat"></table></div>\n    <h2>Progress, oldest run to newest</h2><div class="card"><canvas id="trend"></canvas></div>\n    <h2>Theoretical best</h2><div class="card" id="theory"></div>\n    <h2>Consistency</h2><div class="card tw"><table id="consist"></table></div>\n  </div>\n  <div id="details" hidden>\n  <div class="chips" id="chips"></div>\n  <h2>Where to gain time</h2><div class="chips"><span class="dim">For</span><select id="focus"></select><span class="dim">compared with your fastest run through each corner. Click a row for a close-up.</span></div>\n  <div class="card tw"><table id="gain"></table></div>\n  <h2>Summary</h2><div class="card tw"><table id="summary"></table></div>\n  <h2>Route</h2>\n  <div class="chips"><span class="dim">Colour by</span><select id="mapmode"></select></div>\n  <div class="card"><canvas id="map"></canvas><div id="mapkey" class="dim"></div></div>\n  <h2>Ghost replay</h2>\n  <div class="chips"><button id="play">Play</button><select id="rate"><option value="1">1\xD7</option><option value="2">2\xD7</option><option value="5" selected>5\xD7</option><option value="10">10\xD7</option></select><input type="range" id="scrub" min="0" step="0.05" value="0"><span id="clock"></span></div>\n  <div class="card"><canvas id="ghost"></canvas></div>\n  <h2>Handling by corner speed</h2><div class="dim">Front against rear side slip while steering. An estimate: the labels use my own cut-offs (over 1.5\xD7 understeer, under 0.75\xD7 oversteer).</div>\n  <div class="card tw"><table id="handling"></table></div>\n  <h2>Setup notes</h2><div class="dim">Type in the values used for each run. Settings that differ are highlighted.</div>\n  <div class="card tw"><table id="setup"></table></div>\n  <h2>Corner close-up</h2><div class="chips"><select id="cornersel"></select></div>\n  <div class="card"><canvas id="close"></canvas><div id="closekey" class="dim"></div></div>\n  <h2>Charts over distance</h2>\n  <div class="chips"><span class="dim">Drag across a chart to zoom.</span><button id="unzoom">Reset zoom</button>\n    <select id="extra"></select></div>\n  <div id="readout" class="dim"></div>\n  <div id="charts"></div>\n  <h2>Corners</h2><div class="dim">Linked bends are merged, and each time includes the braking zone. Speeds are entry / slowest / exit in km/h. Click a row to zoom there. <select id="cornersort"><option value="loss">Biggest time differences first</option><option value="order">Route order</option></select></div>\n  <div class="card tw"><table id="corners"></table></div>\n  <h2>Sections (every 500 m)</h2><div class="card tw"><table id="sections"></table></div>\n  <h2>Events</h2><div class="card tw"><table id="events"></table></div>\n  </div>\n</div>\n\n</body>\n</html>\n';
  var ANALYZER_CSS = "\n:host{--bg:#141517;--card:#1d1f22;--line:#34373d;--fg:#e8eaee;--dim:#949aa4;--acc:#6f8cf0}\n*{box-sizing:border-box}\nbody{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif;padding:16px;max-width:1200px;margin:auto}\nh1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 8px}\n.dim{color:var(--dim)}\n#drop{display:block;border:2px dashed var(--line);border-radius:10px;padding:20px;text-align:center;cursor:pointer;margin:12px 0}\n#drop.on{border-color:var(--acc)}\n.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px}\nbutton,select{background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:4px 10px;font:inherit;cursor:pointer}\n.chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center}\n.sw{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}\n.tw{overflow-x:auto}\ntable{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}\nth,td{padding:4px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}\nth:first-child,td:first-child{text-align:left}\nth{color:var(--dim);font-weight:500}\n.best{color:var(--acc);font-weight:600}\ncanvas{display:block;width:100%;touch-action:pan-y}\n.ch{margin-bottom:8px}.ch b{font-weight:500}.ch span{margin-left:12px;font-variant-numeric:tabular-nums}\n#readout{position:sticky;top:0;background:var(--bg);padding:6px 0;z-index:2;min-height:30px}\n.warn{color:#e5a04b}\ninput:not([type]),input[type=number]{background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:3px 6px;font:inherit}\ntd.wrap{white-space:normal;text-align:left}tr.diff td:first-child{color:var(--acc)}input[type=range]{flex:1;min-width:160px}\n.tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:14px 0}.tabs button{border-radius:8px 8px 0 0;border-bottom:0;padding:8px 18px}.tabs button.on{background:var(--acc);border-color:var(--acc);color:#fff}\n.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.tiles b{display:block;font-size:24px}\nth[data-s]{cursor:pointer}#board th,#board td{padding:4px 6px;white-space:normal}#board td{white-space:nowrap}.bar{display:inline-block;height:8px;border-radius:4px;vertical-align:middle;margin-left:8px}.heat td,.heat th{text-align:center;padding:4px 6px}label.card{padding:4px 10px;cursor:pointer}\n\n:host{display:block;height:100%;overflow:auto;box-sizing:border-box}\n";
  var GEOMETRY_KEY = "nfsu2-blackbox-view";
  var session = null;
  function geometry() {
    try {
      return JSON.parse(localStorage.getItem(GEOMETRY_KEY)) || {};
    } catch (_) {
      return {};
    }
  }
  function saveGeometry(patch) {
    const saved = geometry();
    Object.assign(saved, patch);
    try {
      localStorage.setItem(GEOMETRY_KEY, JSON.stringify(saved));
    } catch (_) {
    }
  }
  function setImportant(element, key, value) {
    element.style.setProperty(key, value, "important");
  }
  function place(element, left, top, width, height) {
    if (typeof width === "number" && width > 0) {
      setImportant(element, "width", Math.min(width, window.innerWidth - 24) + "px");
    }
    if (typeof height === "number" && height > 0) {
      setImportant(element, "height", Math.min(height, window.innerHeight - 24) + "px");
    }
    const maxLeft = Math.max(0, window.innerWidth - element.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - element.offsetHeight);
    setImportant(element, "left", Math.min(Math.max(0, left), maxLeft) + "px");
    setImportant(element, "top", Math.min(Math.max(0, top), maxTop) + "px");
    setImportant(element, "right", "auto");
    setImportant(element, "bottom", "auto");
  }
  function close() {
    if (!session) return;
    const current = session;
    session = null;
    for (const [type, fn, opts] of current.listeners) {
      window.removeEventListener(type, fn, opts);
    }
    document.removeEventListener("keydown", onKey);
    current.element.remove();
  }
  function onKey(event) {
    if (event.key === "Escape") close();
  }
  function bindDrag(bar, element) {
    let grab = null;
    bar.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || event.target.closest("button")) return;
      const bounds = element.getBoundingClientRect();
      grab = { dx: event.clientX - bounds.left, dy: event.clientY - bounds.top };
      bar.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    bar.addEventListener("pointermove", (event) => {
      if (grab) place(element, event.clientX - grab.dx, event.clientY - grab.dy);
    });
    const drop = () => {
      if (!grab) return;
      grab = null;
      const bounds = element.getBoundingClientRect();
      saveGeometry({ x: bounds.left, y: bounds.top });
    };
    bar.addEventListener("pointerup", drop);
    bar.addEventListener("pointercancel", drop);
  }
  function bindResize(grip, element) {
    let start = null;
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const bounds = element.getBoundingClientRect();
      start = { x: event.clientX, y: event.clientY, w: bounds.width, h: bounds.height, left: bounds.left, top: bounds.top };
      grip.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    });
    grip.addEventListener("pointermove", (event) => {
      if (!start) return;
      place(element, start.left, start.top, start.w + event.clientX - start.x, start.h + event.clientY - start.y);
    });
    const drop = () => {
      if (!start) return;
      start = null;
      const bounds = element.getBoundingClientRect();
      saveGeometry({ x: bounds.left, y: bounds.top, w: bounds.width, h: bounds.height });
    };
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", drop);
  }
  function runAnalyzer(byIdRoot, listeners) {
    const addEventListener = (type, fn, opts) => {
      window.addEventListener(type, fn, opts);
      listeners.push([type, fn, opts]);
    };
    "use strict";
    const PALETTE = ["#6f8cf0", "#f0a04b", "#4cc38a", "#e5668a", "#b48cf0", "#d8d45a", "#4fc3d9", "#e5604d", "#a3d65c", "#d98ad6", "#c9a27a", "#9aa5b8"];
    const COLORS = [...PALETTE];
    const byId = (id) => byIdRoot.getElementById(id);
    let all = [];
    let cmp = [];
    let refId = null;
    let tab = "compare";
    let sortKey = "time";
    let sortDir = 1;
    let runs = [];
    let ref = 0;
    let zoom = null;
    let cursor = null;
    let extra = "";
    let finish = 0;
    let focus = null;
    const REQUIRED_COLUMNS = ["time", "speed", "pos.0", "pos.1"];
    function parse(text, name) {
      const lines = text.split(/\r?\n/).filter((l) => l);
      const head = lines[0].split(",");
      const miss = REQUIRED_COLUMNS.filter((c2) => !head.includes(c2));
      if (miss.length) throw new Error(name + " is not a Blackbox CSV (missing " + miss.join(", ") + ")");
      const c = {};
      head.forEach((h) => c[h] = []);
      for (let i = 1; i < lines.length; i++) {
        const v = lines[i].split(",");
        if (v.length !== head.length) continue;
        for (let j = 0; j < head.length; j++) {
          const s = v[j];
          c[head[j]].push(s === "true" ? 1 : s === "false" ? 0 : s !== "" && !isNaN(s) ? +s : s);
        }
      }
      if (!c.time.length) throw new Error(name + " has no data rows");
      return { name, c };
    }
    function prepare(r) {
      const c = r.c;
      let s0 = c.speed.findIndex((v) => v > 0.5);
      if (s0 < 0) s0 = 0;
      for (const k in c) c[k] = c[k].slice(s0);
      const n = r.n = c.time.length;
      r.t = c.time.map((v) => v - c.time[0]);
      r.kmh = c.speed.map((v) => v * 3.6);
      r.d = new Array(n).fill(0);
      for (let i = 1; i < n; i++) {
        const s = Math.hypot(c["pos.0"][i] - c["pos.0"][i - 1], c["pos.1"][i] - c["pos.1"][i - 1]);
        r.d[i] = r.d[i - 1] + (s < 25 ? s : 0);
      }
      const avg = (a, b) => c[a] ? c[a].map((v, i) => (Math.abs(v) + Math.abs(c[b][i])) / 2) : null;
      r.slipF = avg("wheels.slipLat.0", "wheels.slipLat.1");
      r.slipR = avg("wheels.slipLat.2", "wheels.slipLat.3");
    }
    function align() {
      const A = runs[ref], ax = A.c["pos.0"], ay = A.c["pos.1"];
      for (const r of runs) {
        if (r === A) {
          r.x = A.d;
          r.off = 0;
          continue;
        }
        const bx = r.c["pos.0"], by = r.c["pos.1"];
        let j = 0, best = 0;
        const off = [];
        r.x = [];
        for (let i = 0; i < r.n; i++) {
          let lo = Math.max(j - 50, 0), hi = Math.min(j + 250, A.n), m = 1e18;
          for (let k = lo; k < hi; k++) {
            const q = (ax[k] - bx[i]) ** 2 + (ay[k] - by[i]) ** 2;
            if (q < m) {
              m = q;
              j = k;
            }
          }
          if (m > 900) {
            for (let k = 0; k < A.n; k += 3) {
              const q = (ax[k] - bx[i]) ** 2 + (ay[k] - by[i]) ** 2;
              if (q < m) {
                m = q;
                j = k;
              }
            }
          }
          off.push(Math.sqrt(m));
          best = Math.max(best, A.d[j]);
          r.x.push(best);
        }
        off.sort((a, b) => a - b);
        r.off = off[off.length >> 1];
      }
    }
    function valueAt(run, values, x) {
      const positions = run.x;
      let low = 0;
      let high = positions.length - 1;
      if (x < positions[0] - 1 || x > positions[high] + 1) return null;
      while (low < high) {
        const middle = low + high >> 1;
        if (positions[middle] < x) low = middle + 1;
        else high = middle;
      }
      if (!low) return values[0];
      const fraction = positions[low] === positions[low - 1] ? 0 : (x - positions[low - 1]) / (positions[low] - positions[low - 1]);
      return typeof values[low] === "number" ? values[low - 1] + (values[low] - values[low - 1]) * Math.max(0, Math.min(1, fraction)) : values[low];
    }
    const average = (values) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    const median = (values) => {
      if (!values.length) return 0;
      const sorted = [...values].sort((a, b) => a - b);
      return sorted[sorted.length >> 1];
    };
    const maxValue = (values) => values.reduce((max, value) => value > max ? value : max, -Infinity);
    const formatTime = (seconds) => seconds == null ? "\u2013" : seconds >= 60 ? Math.floor(seconds / 60) + ":" + (seconds % 60).toFixed(2).padStart(5, "0") : seconds.toFixed(2) + " s";
    const timeShare = (run, predicate) => {
      let matched = 0;
      let total = 0;
      for (let i = 1; i < run.n; i++) {
        const dt = Math.max(0, run.t[i] - run.t[i - 1]);
        total += dt;
        if (predicate(i)) matched += dt;
      }
      return total ? 100 * matched / total : 0;
    };
    function eventsOf(r) {
      return r.ev || (r.ev = findEvents(r));
    }
    function findEvents(r) {
      const c = r.c, out = [];
      const inc = (k, label, extraTxt) => {
        if (!c[k]) return;
        for (let i = 1; i < r.n; i++) if (c[k][i] > c[k][i - 1]) out.push({ i, label, info: extraTxt ? extraTxt(i) : "" });
      };
      inc("events.impacts", "Impact", (i) => (c["events.impactWith"] ? c["events.impactWith"][i] + ", " : "") + "force " + (+c["events.impactDv"]?.[i] || 0).toFixed(1));
      inc("events.resets", "Reset");
      inc("events.landings", "Landing");
      inc("events.repairs", "Repair");
      inc("events.nitrousStarts", "Nitrous");
      return out.sort((a, b) => a.i - b.i);
    }
    const hard = (r, e) => e.label === "Impact" && r.c["events.impactDv"] && r.c["events.impactDv"][e.i] > 5;
    function summary() {
      const end = finish;
      const rows = [
        ["Car", (r) => r.c.carModel ? r.c.carModel[0] : "\u2013"],
        ["Time to finish (" + (end / 1e3).toFixed(2) + " km)", (r) => valueAt(r, r.t, end), formatTime, -1],
        ["Recording length", (r) => r.t[r.n - 1], formatTime],
        ["Distance driven (km)", (r) => r.d[r.n - 1] / 1e3, (v) => v.toFixed(2)],
        ["Top speed (km/h)", (r) => maxValue(r.kmh), (v) => v.toFixed(0), 1],
        ["Average speed (km/h)", (r) => r.d[r.n - 1] / r.t[r.n - 1] * 3.6, (v) => v.toFixed(0), 1],
        ["Full throttle (% time)", (r) => r.c.throttle && timeShare(r, (i) => r.c.throttle[i] > 0.98)],
        ["Braking (% time)", (r) => r.c.brake && timeShare(r, (i) => r.c.brake[i] > 0.5)],
        ["Coasting (% time)", (r) => r.c.throttle && timeShare(r, (i) => r.c.throttle[i] < 0.05 && r.c.brake[i] < 0.05)],
        ["Full steering (% time)", (r) => r.c.steer && timeShare(r, (i) => Math.abs(r.c.steer[i]) > 0.95)],
        ["Handbrake (% time)", (r) => r.c.handbrake && timeShare(r, (i) => r.c.handbrake[i] > 0.5)],
        ["Max rpm", (r) => r.c.rpm && maxValue(r.c.rpm), (v) => v.toFixed(0)],
        ["Gear changes up / down", (r) => r.c["events.shiftsUp"] && [r.c["events.shiftsUp"], r.c["events.shiftsDown"]].map((a) => a[r.n - 1] - a[0]).join(" / "), (v) => v],
        ["Time in each gear (%)", (r) => r.c.gear && [...new Set(r.c.gear)].sort((a, b) => a - b).map((g) => (g < 0 ? "R" : g === 0 ? "N" : g) + ": " + timeShare(r, (i) => r.c.gear[i] === g).toFixed(0)).join("  "), (v) => v],
        ["Hard hits", (r) => eventsOf(r).filter((e) => hard(r, e)).length, (v) => v, -1],
        ["All impacts", (r) => eventsOf(r).filter((e) => e.label === "Impact").length, (v) => v, -1],
        ["Any wheel on rough road (% time)", (r) => r.c["wheels.surface.0"] && timeShare(r, (i) => [0, 1, 2, 3].some((w) => String(r.c["wheels.surface." + w][i]).startsWith("ROUGH")))],
        ["In the air (s)", (r) => r.c.airborne && timeShare(r, (i) => r.c.airborne[i]) / 100 * r.t[r.n - 1], (v) => v.toFixed(2)],
        ["Peak turning force, 95th percentile (g)", (r) => {
          if (!r.c["angVel.2"]) return null;
          const a = r.c.speed.map((v, i) => Math.abs(v * r.c["angVel.2"][i]) / 9.81).sort((x, y) => x - y);
          return a[Math.floor(a.length * 0.95)];
        }, (v) => v.toFixed(2)],
        ["Front \xF7 rear side slip when turning", (r) => {
          if (!r.slipF) return null;
          const k = [...r.kmh.keys()].filter((i) => r.kmh[i] > 60 && Math.abs(r.c.steer[i]) > 0.5);
          return k.length ? median(k.map((i) => r.slipF[i])) / (median(k.map((i) => r.slipR[i])) || 1) : null;
        }, (v) => v.toFixed(1) + "\xD7"]
      ];
      let h = "<tr><th></th>" + runs.map((r, i) => '<th><span class="sw" style="background:' + COLORS[i % COLORS.length] + '"></span>' + escapeHtml(r.name) + "</th>").join("") + "</tr>";
      for (const [label, get, fmt, dir] of rows) {
        const v = runs.map(get);
        const nums = v.filter((x) => typeof x === "number");
        const best = dir && nums.length > 1 && new Set(nums).size > 1 ? dir > 0 ? Math.max(...nums) : Math.min(...nums) : null;
        h += "<tr><td>" + label + "</td>" + v.map((x) => "<td" + (x === best ? ' class="best"' : "") + ">" + (x == null || x === false ? "\u2013" : escapeHtml((fmt || ((n) => typeof n === "number" ? n.toFixed(1) : n))(x))) + "</td>").join("") + "</tr>";
      }
      byId("summary").innerHTML = h;
    }
    function escapeHtml(text) {
      return String(text).replace(/[&<>"]/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;"
      })[character]);
    }
    const CHARTS = [
      ["Speed (km/h)", (r) => r.kmh, 190],
      ["Time gap to reference (s, below 0 is ahead)", null, 120],
      ["Throttle", (r) => r.c.throttle, 80],
      ["Brake", (r) => r.c.brake, 80],
      ["Steering", (r) => r.c.steer, 100],
      ["RPM", (r) => r.c.rpm, 110],
      ["Gear", (r) => r.c.gear, 90],
      ["Front tyre side slip", (r) => r.slipF, 110],
      ["Rear tyre side slip", (r) => r.slipR, 110],
      ["Slide angle", (r) => r.c.slipAngle, 100]
    ];
    let drawn = [];
    function range() {
      return zoom || [0, finish];
    }
    function fitCanvas(canvas, height) {
      const density = devicePixelRatio || 1;
      const width = canvas.clientWidth;
      canvas.width = width * density;
      canvas.height = height * density;
      canvas.style.height = height + "px";
      const context = canvas.getContext("2d");
      context.scale(density, density);
      return [context, width];
    }
    function buildCharts() {
      const box = byId("charts");
      box.innerHTML = "";
      drawn = [];
      const list = CHARTS.slice();
      if (extra) list.push([extra, (r) => r.c[extra], 150]);
      for (const [title, get, h] of list) {
        if (get ? !runs.some((r) => get(r) && typeof get(r)[0] === "number") : runs.length < 2) continue;
        const el = document.createElement("div");
        el.className = "card ch";
        el.innerHTML = "<b>" + escapeHtml(title) + "</b><canvas></canvas>";
        box.appendChild(el);
        const cv = el.querySelector("canvas");
        const item = { cv, get, h, title };
        drawn.push(item);
        hook(cv);
      }
      drawCharts();
    }
    function series(item, r, x) {
      if (item.get) {
        const v = item.get(r);
        return v ? valueAt(r, v, x) : null;
      }
      const A = runs[ref], a = valueAt(r, r.t, x), b = valueAt(A, A.t, x);
      return a == null || b == null ? null : a - b;
    }
    function drawCharts() {
      const [x0, x1] = range();
      for (const it of drawn) {
        const L = 44, key = x0 + ":" + x1 + ":" + it.cv.clientWidth + ":" + ref + ":" + finish;
        const overlay = (g2, W2) => {
          const mark = (x, c) => {
            if (x < x0 || x > x1) return;
            const px = L + W2 * (x - x0) / (x1 - x0);
            g2.strokeStyle = c;
            g2.lineWidth = 1;
            g2.beginPath();
            g2.moveTo(px, 0);
            g2.lineTo(px, it.h - 14);
            g2.stroke();
          };
          if (cursor != null) mark(cursor, "#e8eaee");
          if (it.drag) {
            mark(it.drag[0], "#6f8cf0");
            mark(it.drag[1], "#6f8cf0");
          }
        };
        if (it.key === key) {
          const g2 = it.cv.getContext("2d");
          g2.save();
          g2.setTransform(1, 0, 0, 1, 0, 0);
          g2.clearRect(0, 0, it.cv.width, it.cv.height);
          g2.drawImage(it.base, 0, 0);
          g2.restore();
          overlay(g2, it.cv.clientWidth - L - 4);
          continue;
        }
        const [g, w] = fitCanvas(it.cv, it.h), W = w - L - 4, N = Math.max(2, Math.floor(W));
        const data = runs.map((r) => Array.from({ length: N }, (_, i) => series(it, r, x0 + (x1 - x0) * i / (N - 1))));
        let lo = Infinity, hi = -Infinity;
        for (const s of data) for (const v of s) if (v != null) {
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
        if (lo > hi) {
          lo = 0;
          hi = 1;
        }
        if (hi - lo < 1e-6) {
          hi = lo + 1;
        }
        const Y = (v) => it.h - 16 - (v - lo) / (hi - lo) * (it.h - 22);
        g.font = "11px system-ui";
        g.fillStyle = "#949aa4";
        g.strokeStyle = "#34373d";
        g.lineWidth = 1;
        for (const v of [lo, (lo + hi) / 2, hi]) {
          g.beginPath();
          g.moveTo(L, Y(v));
          g.lineTo(w, Y(v));
          g.stroke();
          g.fillText(Math.abs(hi - lo) > 20 ? v.toFixed(0) : v.toFixed(2), 2, Y(v) + 4);
        }
        for (let i = 0; i <= 5; i++) {
          const x = x0 + (x1 - x0) * i / 5;
          g.textAlign = i === 5 ? "right" : i ? "center" : "left";
          g.fillText((x / 1e3).toFixed(2) + " km", L + W * i / 5, it.h - 2);
        }
        g.textAlign = "left";
        data.forEach((s, k) => {
          g.strokeStyle = COLORS[k % COLORS.length];
          g.lineWidth = 1.3;
          g.beginPath();
          let pen = false;
          s.forEach((v, i) => {
            if (v == null) {
              pen = false;
              return;
            }
            const x = L + W * i / (N - 1);
            pen ? g.lineTo(x, Y(v)) : g.moveTo(x, Y(v));
            pen = true;
          });
          g.stroke();
        });
        it.base = document.createElement("canvas");
        it.base.width = it.cv.width;
        it.base.height = it.cv.height;
        it.base.getContext("2d").drawImage(it.cv, 0, 0);
        it.key = key;
        overlay(g, W);
      }
    }
    function hook(cv) {
      const it = () => drawn.find((d) => d.cv === cv);
      const toX = (e) => {
        const b = cv.getBoundingClientRect(), [x0, x1] = range();
        return x0 + (x1 - x0) * Math.max(0, Math.min(1, (e.clientX - b.left - 44) / (b.width - 48)));
      };
      let start = null;
      cv.onpointerdown = (e) => {
        start = toX(e);
        cv.setPointerCapture(e.pointerId);
      };
      cv.onpointermove = (e) => {
        cursor = toX(e);
        if (start != null) it().drag = [start, cursor];
        update();
      };
      cv.onpointerup = (e) => {
        const end = toX(e);
        if (start != null && Math.abs(end - start) > 15) zoom = [Math.min(start, end), Math.max(start, end)];
        start = null;
        it().drag = null;
        update();
      };
      cv.onpointercancel = () => {
        start = null;
        it().drag = null;
      };
    }
    let pending = false;
    function update() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        drawCharts();
        drawMap();
        readout();
      });
    }
    function readout() {
      if (cursor == null) {
        byId("readout").textContent = "Point at a chart to read values.";
        return;
      }
      byId("readout").innerHTML = "<b>" + (cursor / 1e3).toFixed(3) + " km</b> " + runs.map((r, i) => {
        const v = valueAt(r, r.kmh, cursor);
        if (v == null) return "";
        const f = (a, d) => a ? (+valueAt(r, a, cursor)).toFixed(d) : "\u2013";
        if (runs.length > 4) return '<span style="margin-left:14px;color:' + COLORS[i % COLORS.length] + '">' + escapeHtml(r.name) + ": " + v.toFixed(0) + " km/h, " + formatTime(valueAt(r, r.t, cursor)) + "</span>";
        return '<span style="margin-left:14px;color:' + COLORS[i % COLORS.length] + '">' + escapeHtml(r.name) + ": " + v.toFixed(0) + " km/h, gear " + f(r.c.gear && r.c.gear, 0) + ", throttle " + f(r.c.throttle, 1) + ", brake " + f(r.c.brake, 1) + ", steer " + f(r.c.steer, 1) + ", " + formatTime(valueAt(r, r.t, cursor)) + "</span>";
      }).join("");
    }
    const MODES = { speed: "Speed", diff: "Which run is faster", pedal: "Throttle and brake", gear: "Gear", slip: "Front tyre slip" };
    let mapPts = null;
    function drawMap() {
      const cv = byId("map"), [g, w] = fitCanvas(cv, 420), A = runs[ref], X = A.c["pos.0"], Y = A.c["pos.1"];
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
      for (let i = 0; i < A.n; i++) {
        a = Math.min(a, X[i]);
        b = Math.max(b, X[i]);
        c = Math.min(c, Y[i]);
        d = Math.max(d, Y[i]);
      }
      const k = Math.min((w - 30) / (b - a || 1), 390 / (d - c || 1)), ox = (w - (b - a) * k) / 2, oy = (420 - (d - c) * k) / 2;
      const P = (i) => [ox + (X[i] - a) * k, 420 - oy - (Y[i] - c) * k];
      let mode = byId("mapmode").value;
      const other = runs.findIndex((r, i) => i !== ref);
      const hue = (t) => "hsl(" + (230 - 230 * Math.max(0, Math.min(1, t))) + ",75%,60%)";
      const top = maxValue(A.kmh), sm = A.slipF ? maxValue(A.slipF) : 1;
      g.lineWidth = 5;
      g.lineCap = "round";
      for (let i = 3; i < A.n; i += 3) {
        let col = "#888";
        if (mode === "speed") col = hue(A.kmh[i] / top);
        else if (mode === "diff" && other >= 0) {
          const v = valueAt(runs[other], runs[other].kmh, A.d[i]);
          if (v != null) {
            const q = Math.max(-1, Math.min(1, (v - A.kmh[i]) / 30));
            col = Math.abs(q) < 0.1 ? "#777" : q > 0 ? COLORS[other % COLORS.length] : COLORS[ref % COLORS.length];
          }
        } else if (mode === "pedal") col = A.c.brake && A.c.brake[i] > 0.5 ? "#e5484d" : A.c.throttle && A.c.throttle[i] > 0.98 ? "#4cc38a" : "#d8d45a";
        else if (mode === "gear" && A.c.gear) col = COLORS[Math.max(0, A.c.gear[i]) % COLORS.length];
        else if (mode === "slip" && A.slipF) col = hue(A.slipF[i] / sm * 1.5);
        g.strokeStyle = col;
        g.beginPath();
        g.moveTo(...P(i - 3));
        g.lineTo(...P(i));
        g.stroke();
      }
      g.fillStyle = "#e8eaee";
      g.font = "11px system-ui";
      for (let km = 0; km * 1e3 < A.d[A.n - 1]; km++) {
        const i = A.d.findIndex((v) => v >= km * 1e3), p = P(i);
        g.fillText(km ? km + " km" : "Start", p[0] + 6, p[1] - 6);
      }
      runs.forEach((r, n) => eventsOf(r).filter((e) => hard(r, e)).forEach((e) => {
        const i = Math.max(0, A.d.findIndex((v) => v >= r.x[e.i])), p = P(i);
        g.strokeStyle = COLORS[n % COLORS.length];
        g.lineWidth = 2;
        const s = 4 + n * 2;
        g.beginPath();
        g.moveTo(p[0] - s, p[1] - s);
        g.lineTo(p[0] + s, p[1] + s);
        g.moveTo(p[0] + s, p[1] - s);
        g.lineTo(p[0] - s, p[1] + s);
        g.stroke();
      }));
      if (cursor != null) {
        let i = A.d.findIndex((v) => v >= cursor);
        if (i < 0) i = A.n - 1;
        const p = P(i);
        g.beginPath();
        g.arc(p[0], p[1], 7, 0, 7);
        g.strokeStyle = "#fff";
        g.lineWidth = 2;
        g.stroke();
      }
      mapPts = { P, A };
      byId("mapkey").textContent = { speed: "Blue is slow, red is fast (reference run).", diff: other < 0 ? "Load a second run to compare." : "Coloured by the run that is faster there (Run " + (other + 1) + " against Run " + (ref + 1) + "). Grey is within 3 km/h.", pedal: "Green full throttle, red braking, yellow partial or coasting.", gear: "One colour per gear.", slip: "Warmer means the front tyres slide more." }[mode] + " Crosses mark hard hits.";
    }
    byId("map").onpointermove = (e) => {
      if (!mapPts) return;
      const b = e.target.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top;
      let best = 1e9, bi = -1;
      for (let i = 0; i < mapPts.A.n; i += 2) {
        const p = mapPts.P(i), q = (p[0] - mx) ** 2 + (p[1] - my) ** 2;
        if (q < best) {
          best = q;
          bi = i;
        }
      }
      if (best < 900) {
        cursor = mapPts.A.d[bi];
        update();
      }
    };
    function corners() {
      const A = runs[ref], w = A.c["angVel.2"], out = [];
      if (!w) return out;
      let start = null, sign = 0;
      for (let i = 0; i <= A.n; i++) {
        let s = 0;
        if (i < A.n) {
          let t = 0, n = 0;
          for (let k = Math.max(0, i - 8); k < Math.min(A.n, i + 8); k++) {
            t += w[k];
            n++;
          }
          t /= n;
          s = Math.abs(t) > 0.3 && A.kmh[i] > 30 ? Math.sign(t) : 0;
        }
        if (s !== sign) {
          if (sign && A.d[i - 1] - A.d[start] > 35) out.push([A.d[start], A.d[i - 1], sign]);
          start = i;
          sign = s;
        }
      }
      const m = [];
      for (const [a, b, dir] of out) {
        const p = m[m.length - 1];
        if (p && a - p.b < 90 && b - p.a < 450) {
          p.b = b;
          if (p.dir !== (dir > 0 ? "left" : "right")) p.dir = "S-bend";
        } else m.push({ a, b, dir: dir > 0 ? "left" : "right" });
      }
      const res = [];
      for (const c of m) {
        if (c.a >= finish) break;
        const prev = res.length ? res[res.length - 1].b : 0;
        res.push({ a: Math.max(prev, c.a - 90), b: Math.min(finish, c.b + 40), dir: c.dir, n: res.length });
      }
      return res.filter((c) => c.b - c.a > 30);
    }
    function segment(r, a, b) {
      const t0 = valueAt(r, r.t, a), t1 = valueAt(r, r.t, b);
      if (t0 == null || t1 == null) return null;
      let min = Infinity;
      for (let x = a; x <= b; x += 3) min = Math.min(min, valueAt(r, r.kmh, x));
      return { time: t1 - t0, in: valueAt(r, r.kmh, a), min, out: valueAt(r, r.kmh, b) };
    }
    function segTable(el, head, list, first) {
      let h = "<tr><th>" + head + "</th>" + runs.map((r, i) => '<th style="color:' + COLORS[i % COLORS.length] + '">' + escapeHtml(r.name) + ' time</th><th style="color:' + COLORS[i % COLORS.length] + '">speeds</th>').join("") + "</tr>";
      list.forEach((s, n) => {
        const v = runs.map((r) => segment(r, s[0], s[1]));
        const ts = v.filter(Boolean).map((x) => x.time), best = ts.length > 1 ? Math.min(...ts) : null;
        h += '<tr data-a="' + s[0] + '" data-b="' + s[1] + '"><td>' + first(s, n) + "</td>" + v.map((x) => x ? "<td" + (x.time === best ? ' class="best"' : "") + ">" + x.time.toFixed(2) + "</td><td>" + x.in.toFixed(0) + " / " + x.min.toFixed(0) + " / " + x.out.toFixed(0) + "</td>" : "<td>\u2013</td><td>\u2013</td>").join("") + "</tr>";
      });
      el.innerHTML = h;
    }
    function tables() {
      const spread = (c) => {
        const t = runs.map((r) => segment(r, c.a, c.b)).filter(Boolean).map((x) => x.time);
        return Math.max(...t) - Math.min(...t);
      };
      const list = corners();
      if (byId("cornersort").value === "loss" && runs.length > 1) list.sort((x, y) => spread(y) - spread(x));
      segTable(byId("corners"), "Corner", list.map((c) => [c.a, c.b, c]), (s) => cornerName(s[2]));
      const secs = [];
      for (let a = 0; a < finish; a += 500) secs.push([a, Math.min(a + 500, finish)]);
      segTable(byId("sections"), "Section", secs, (s) => (s[0] / 1e3).toFixed(1) + " to " + (s[1] / 1e3).toFixed(1) + " km");
      let h = "<tr><th>Run</th><th>Time</th><th>Where (km)</th><th>Event</th><th>Speed (km/h)</th><th>Detail</th></tr>";
      runs.forEach((r, n) => eventsOf(r).forEach((e) => {
        h += '<tr data-a="' + Math.max(0, r.x[e.i] - 150) + '" data-b="' + (r.x[e.i] + 150) + '"><td style="color:' + COLORS[n % COLORS.length] + '">' + escapeHtml(r.name) + "</td><td>" + formatTime(r.t[e.i]) + "</td><td>" + (r.x[e.i] / 1e3).toFixed(2) + "</td><td>" + (hard(r, e) ? "<b>Hard hit</b>" : e.label) + "</td><td>" + r.kmh[e.i].toFixed(0) + "</td><td>" + escapeHtml(e.info) + "</td></tr>";
      }));
      byId("events").innerHTML = h;
    }
    for (const id of ["corners", "sections", "events"]) byId(id).onclick = (e) => {
      const tr = e.target.closest("tr[data-a]");
      if (!tr) return;
      zoom = [+tr.dataset.a, +tr.dataset.b];
      cursor = null;
      drawCharts();
      drawMap();
      byId("charts").scrollIntoView();
    };
    function render() {
      byId("app").hidden = !all.length;
      byId("msg").textContent = "";
      stop();
      if (!all.length) return;
      all.forEach((r, i) => r.color = PALETTE[i % PALETTE.length]);
      if (!all.some((r) => r.id === refId)) {
        try {
          refId = localStorage.getItem("bbx-ref");
        } catch (e) {
        }
      }
      if (!all.some((r) => r.id === refId)) {
        const len = (r) => r.n > 1 ? r.kmh.length && Math.round(r.c["pos.0"].length) : 0;
        refId = [...all].sort((a, b) => len(b) - len(a))[0].id;
      }
      runs = all;
      ref = all.findIndex((r) => r.id === refId);
      all.forEach((r) => r.sk = null);
      align();
      cmp = all.filter((r) => r.off <= 30);
      let f = 0;
      try {
        f = +localStorage.getItem("bbx-finish-" + refId);
      } catch (e) {
      }
      finish = Math.min(f || autoFinish(), all[ref].d[all[ref].n - 1]);
      byId("finish").value = (finish / 1e3).toFixed(3);
      if (cmp.every((r) => r.show == null)) {
        const fastest = [...cmp].sort((a, b) => (timeOf(a) ?? 1e9) - (timeOf(b) ?? 1e9));
        const pick = /* @__PURE__ */ new Set([all[ref], ...fastest.slice(0, 3), cmp[cmp.length - 1]]);
        cmp.forEach((r) => r.show = cmp.length <= 4 || pick.has(r));
      }
      cmp.forEach((r) => {
        if (r.show == null) r.show = true;
      });
      choose();
      zoom = null;
      cursor = null;
      clock = 0;
      refresh();
    }
    function choose() {
      runs = cmp.filter((r) => r.show || r.id === refId);
      ref = runs.findIndex((r) => r.id === refId);
      const keys = Object.keys(runs[ref].c).filter((k) => typeof runs[ref].c[k][0] === "number").sort();
      byId("extra").innerHTML = '<option value="">Add any other channel\u2026</option>' + keys.map((k) => "<option" + (k === extra ? " selected" : "") + ">" + escapeHtml(k) + "</option>").join("");
      byId("chips").innerHTML = '<span class="dim">Charted:</span>' + cmp.map((r) => '<label class="card"><input type="checkbox" data-show="' + r.id + '"' + (r.show || r.id === refId ? " checked" : "") + (r.id === refId ? " disabled" : "") + '> <span class="sw" style="background:' + r.color + '"></span>' + escapeHtml(r.name) + (r.id === refId ? ' <span class="dim">(reference)</span>' : "") + "</label>").join("") + '<button data-pick="all">All</button><button data-pick="few">Fastest 3</button>';
    }
    const findRunById = (id) => all.find((run) => run.id === id);
    function clicks(e) {
      const t = e.target.dataset;
      if (t.ref) {
        refId = t.ref;
        try {
          localStorage.setItem("bbx-ref", refId);
        } catch (x) {
        }
        all.forEach((r) => r.show = null);
        render();
      } else if (t.del) {
        const r = findRunById(t.del);
        if (!e.target.dataset.sure) {
          e.target.dataset.sure = 1;
          e.target.textContent = "Delete?";
          return;
        }
        dropRun(r.id);
        all.splice(all.indexOf(r), 1);
        render();
      } else if (t.pick) {
        const top = [...cmp].sort((a, b) => (timeOf(a) ?? 1e9) - (timeOf(b) ?? 1e9)).slice(0, 3);
        cmp.forEach((r) => r.show = t.pick === "all" || top.includes(r));
        choose();
        refresh();
      } else if (t.s) {
        sortDir = sortKey === t.s ? -sortDir : ["top", "avg", "thr"].includes(t.s) ? -1 : 1;
        sortKey = t.s;
        withAll(overview);
      }
    }
    function changes(e) {
      const t = e.target.dataset;
      if (t.show) {
        findRunById(t.show).show = e.target.checked;
        if (tab === "details") {
          choose();
          refresh();
        } else choose();
      } else if (t.name) {
        const r = findRunById(t.name);
        r.name = e.target.value.trim() || r.name;
        saveRun(r);
        choose();
        refresh();
      }
    }
    for (const id of ["chips", "board", "others"]) {
      byId(id).onclick = clicks;
      byId(id).onchange = changes;
    }
    byId("extra").onchange = (e) => {
      extra = e.target.value;
      buildCharts();
    };
    byId("mapmode").innerHTML = Object.entries(MODES).map(([k, v]) => '<option value="' + k + '">' + v + "</option>").join("");
    byId("mapmode").onchange = drawMap;
    byId("unzoom").onclick = () => {
      zoom = null;
      drawCharts();
    };
    async function load(files) {
      const errors = [];
      files = [...files].sort((a, b) => a.name.replace(/^.*?nfsu2/, "").localeCompare(b.name.replace(/^.*?nfsu2/, "")));
      let n = 0;
      for (const f of files) {
        byId("msg").textContent = "Loading " + ++n + " of " + files.length + "\u2026";
        await new Promise((r) => setTimeout(r, 20));
        try {
          const text = await f.text(), stamp = f.name.match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)/);
          if (all.some((r2) => r2.text === text)) throw new Error(f.name + " is already loaded");
          const r = makeRun({ id: Date.now() + "-" + String(n).padStart(3, "0"), name: stamp ? stamp[3] + "/" + stamp[2] + " " + stamp[4] + ":" + stamp[5] : f.name.replace(/\.csv$/i, ""), text });
          if (r.n < 2) throw new Error(f.name + " has too little driving to analyze");
          all.push(r);
          focus = r.id;
          await saveRun(r);
        } catch (e) {
          errors.push(e.message);
        }
      }
      render();
      byId("msg").textContent = errors.join(". ");
    }
    byId("file").onchange = (e) => {
      load([...e.target.files]);
      e.target.value = "";
    };
    const drop = byId("drop");
    addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.classList.add("on");
    });
    addEventListener("dragleave", () => drop.classList.remove("on"));
    addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("on");
      load([...e.dataTransfer.files]);
    });
    let rt;
    addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        if (runs.length) {
          if (tab === "details") {
            drawCharts();
            drawMap();
            closeup();
            ghost();
          } else withAll(trend);
        }
      }, 150);
    });
    const SETUP = ["Front lowering", "Rear lowering", "Front spring", "Rear spring", "Front shock", "Rear shock", "Front sway", "Rear sway", "Steering ratio"];
    let dbp = null;
    function db() {
      return dbp || (dbp = new Promise((ok, no) => {
        const q = indexedDB.open("blackbox-analyzer", 1);
        q.onupgradeneeded = () => q.result.createObjectStore("runs", { keyPath: "id" });
        q.onsuccess = () => ok(q.result);
        q.onerror = () => no(q.error);
      }));
    }
    async function store(mode, fn) {
      try {
        const d = await db();
        return await new Promise((ok, no) => {
          const tx = d.transaction("runs", mode), q = fn(tx.objectStore("runs"));
          tx.oncomplete = () => ok(q && q.result);
          tx.onerror = tx.onabort = () => no(tx.error);
        });
      } catch (e) {
        byId("msg").textContent = "This browser would not save the runs, so they will be gone after a reload.";
      }
    }
    const saveRun = (r) => store("readwrite", (s) => s.put({ id: r.id, name: r.name, text: r.text, setup: r.setup, notes: r.notes }));
    const dropRun = (id) => store("readwrite", (s) => s.delete(id));
    const makeRun = (rec) => {
      const r = parse(rec.text, rec.name);
      Object.assign(r, { id: rec.id, text: rec.text, setup: rec.setup || {}, notes: rec.notes || "" });
      prepare(r);
      return r;
    };
    async function restore() {
      const saved = await store("readonly", (s) => s.getAll()) || [];
      saved.sort((a, b) => a.id < b.id ? -1 : 1);
      for (const rec of saved) {
        try {
          all.push(makeRun(rec));
        } catch (e) {
        }
      }
      if (all.length) render();
    }
    function autoFinish() {
      const A = runs[ref], end = A.d[A.n - 1], dv = A.c["events.impactDv"];
      if (dv) {
        for (let i = 1; i < A.n; i++) if (A.d[i] > end * 0.9 && dv[i] > 30 && A.c["events.impacts"][i] > A.c["events.impacts"][i - 1]) return Math.max(0, A.d[i] - 40);
      }
      return median(runs.filter((r) => r.off <= 30).map((r) => r.x[r.n - 1]));
    }
    function setFinish(v) {
      const end = runs[ref].d[runs[ref].n - 1];
      all.forEach((r) => r.sk = null);
      finish = Math.max(100, Math.min(end, v || end));
      try {
        localStorage.setItem("bbx-finish-" + runs[ref].id, finish);
      } catch (e) {
      }
      byId("finish").value = (finish / 1e3).toFixed(3);
      zoom = null;
      refresh();
    }
    function detail(r, a, b) {
      const s = segment(r, a, b);
      if (!s) return null;
      let brake = null, apex = a, full = null, min = 1e9;
      for (let x = a; x <= b; x += 2) {
        const v = valueAt(r, r.kmh, x);
        if (v < min) {
          min = v;
          apex = x;
        }
        if (brake == null && r.c.brake && valueAt(r, r.c.brake, x) > 0.5) brake = x;
      }
      if (r.c.throttle) {
        let lifted = false;
        for (let x = a; x <= b; x += 2) {
          const t = valueAt(r, r.c.throttle, x);
          if (t < 0.5) lifted = true;
          else if (lifted && t > 0.95 && x >= apex - 20) {
            full = x;
            break;
          }
        }
      }
      const hit = eventsOf(r).some((e) => e.label === "Impact" && hard(r, e) && r.x[e.i] >= a && r.x[e.i] <= b);
      return Object.assign(s, { brake, apex, full, hit });
    }
    function reasons(me, best) {
      const w = [];
      if (me.hit && !best.hit) w.push("hit a wall");
      if (me.brake != null && best.brake == null) w.push("braked where the faster run did not");
      else if (me.brake != null && best.brake - me.brake > 8) w.push("braked " + Math.round(best.brake - me.brake) + " m earlier");
      if (best.in - me.in > 5) w.push("arrived " + Math.round(best.in - me.in) + " km/h slower");
      if (best.min - me.min > 4) w.push("slowest point " + Math.round(best.min - me.min) + " km/h lower");
      if (me.full != null && best.full != null && me.full - best.full > 10) w.push("full throttle " + Math.round(me.full - best.full) + " m later");
      if (best.out - me.out > 5) w.push("left " + Math.round(best.out - me.out) + " km/h slower");
      return w.join(", ") || "small losses throughout";
    }
    function cornerName(c) {
      return "Corner " + (c.n + 1) + " (" + c.dir + ") at " + (c.a / 1e3).toFixed(2) + " km";
    }
    function gains() {
      const el = byId("gain");
      if (cmp.length < 2) {
        el.innerHTML = "<tr><td>Load a second run of the same route to see where time can be gained.</td></tr>";
        return;
      }
      const who = cmp.find((r) => r.id === focus) || cmp[cmp.length - 1];
      focus = who.id;
      byId("focus").innerHTML = cmp.map((r) => '<option value="' + r.id + '"' + (r === who ? " selected" : "") + ">" + escapeHtml(r.name) + "</option>").join("");
      const rows = [];
      for (const c of corners()) {
        const d = cmp.map((r) => detail(r, c.a, c.b)), me = d[cmp.indexOf(who)];
        if (!me) continue;
        let k = -1;
        d.forEach((x, i) => {
          if (x && (k < 0 || x.time < d[k].time)) k = i;
        });
        const loss = me.time - d[k].time;
        if (loss > 0.03) rows.push({ c, loss, k, why: reasons(me, d[k]) });
      }
      rows.sort((a, b) => b.loss - a.loss);
      el.innerHTML = rows.length ? "<tr><th>Where</th><th>Lost</th><th>Fastest</th><th>Likely reason</th></tr>" + rows.slice(0, 5).map((x) => '<tr data-c="' + x.c.n + '"><td>' + cornerName(x.c) + "</td><td>" + x.loss.toFixed(2) + ' s</td><td style="color:' + cmp[x.k].color + '">' + escapeHtml(cmp[x.k].name) + '</td><td class="wrap">' + x.why + "</td></tr>").join("") : "<tr><td>This run is the fastest, or within 0.03 s, in every corner.</td></tr>";
    }
    function theoretical() {
      const done = runs.map((r) => valueAt(r, r.t, finish));
      if (runs.length < 2 || !done.some((v) => v != null)) {
        byId("theory").textContent = "Needs two or more runs, at least one reaching the finish.";
        return;
      }
      let sum = 0;
      for (let a = 0; a < finish; a += 500) {
        const b = Math.min(a + 500, finish);
        const ts = runs.map((r) => segment(r, a, b)).filter(Boolean).map((s) => s.time);
        sum += Math.min(...ts);
      }
      const best = Math.min(...done.filter((v) => v != null));
      byId("theory").innerHTML = "<b>" + formatTime(sum) + "</b> from your fastest 500 m sections, " + (best - sum).toFixed(2) + " s under your best full run (" + formatTime(best) + "). Treat it as optimistic: sections from different runs do not always join up at the same speed.";
    }
    let cornerSel = 0;
    function closeup() {
      const list = corners(), c = list.find((k2) => k2.n === cornerSel) || list[0];
      byId("cornersel").innerHTML = list.map((k2) => '<option value="' + k2.n + '"' + (c && k2.n === c.n ? " selected" : "") + ">" + cornerName(k2) + "</option>").join("");
      if (!c) return;
      const [g, w] = fitCanvas(byId("close"), 340);
      const lines = runs.map((r) => {
        const p = [];
        for (let x = c.a; x <= c.b; x += 3) {
          const px = valueAt(r, r.c["pos.0"], x), py = valueAt(r, r.c["pos.1"], x);
          if (px != null) p.push([px, py, x]);
        }
        return p;
      });
      const all2 = lines.flat();
      const xs = all2.map((p) => p[0]), ys = all2.map((p) => p[1]);
      const a = Math.min(...xs), b = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys), k = Math.min((w - 60) / (b - a || 1), 300 / (hi - lo || 1));
      const P = (p) => [(w - (b - a) * k) / 2 + (p[0] - a) * k, 340 - (340 - (hi - lo) * k) / 2 - (p[1] - lo) * k];
      lines.forEach((l, i) => {
        if (!l.length) return;
        g.strokeStyle = COLORS[i % COLORS.length];
        g.lineWidth = 2;
        g.beginPath();
        l.forEach((p, j) => j ? g.lineTo(...P(p)) : g.moveTo(...P(p)));
        g.stroke();
        const d = detail(runs[i], c.a, c.b);
        if (!d) return;
        const mark = (x, sq) => {
          if (x == null) return;
          const p = l.find((q) => q[2] >= x);
          if (!p) return;
          const [u, v] = P(p);
          g.fillStyle = COLORS[i % COLORS.length];
          g.beginPath();
          sq ? g.rect(u - 5, v - 5, 10, 10) : g.arc(u, v, 5, 0, 7);
          g.fill();
        };
        mark(d.brake, true);
        mark(d.full, false);
      });
      if (lines[ref].length) {
        const [u, v] = P(lines[ref][0]);
        g.fillStyle = "#e8eaee";
        g.font = "12px system-ui";
        g.fillText("entry", u + 8, v - 8);
      }
      byId("closekey").innerHTML = "Square: braking starts. Circle: back to full throttle. " + runs.map((r, i) => {
        const d = detail(r, c.a, c.b);
        return d ? '<span style="color:' + COLORS[i % COLORS.length] + ';margin-left:10px">' + escapeHtml(r.name) + ": " + d.time.toFixed(2) + " s, slowest " + d.min.toFixed(0) + " km/h</span>" : "";
      }).join("");
    }
    function handling() {
      const bands = [["Slow (40 to 120 km/h)", 40, 120], ["Medium (120 to 200)", 120, 200], ["Fast (over 200)", 200, 1e9]];
      let h = "<tr><th>Corner speed</th>" + runs.map((r, i) => '<th style="color:' + COLORS[i % COLORS.length] + '">' + escapeHtml(r.name) + "</th>").join("") + "</tr>";
      for (const [label, lo, hi] of bands) {
        h += "<tr><td>" + label + "</td>" + runs.map((r) => {
          if (!r.slipF || !r.c.steer) return "<td>\u2013</td>";
          const k = [];
          for (let i = 0; i < r.n; i++) if (r.kmh[i] >= lo && r.kmh[i] < hi && Math.abs(r.c.steer[i]) > 0.5 && r.d[i] < r.d[r.n - 1]) k.push(i);
          if (k.length < 30) return '<td class="dim">too little data</td>';
          const q = median(k.map((i) => r.slipF[i])) / (median(k.map((i) => r.slipR[i])) || 1);
          return "<td>" + (q > 1.5 ? "Understeer" : q < 0.75 ? "Oversteer" : "Balanced") + ' <span class="dim">' + q.toFixed(1) + "\xD7</span></td>";
        }).join("") + "</tr>";
      }
      byId("handling").innerHTML = h;
    }
    function setups() {
      let h = "<tr><th>Setting</th>" + runs.map((r, i) => '<th style="color:' + COLORS[i % COLORS.length] + '">' + escapeHtml(r.name) + "</th>").join("") + "</tr>";
      for (const k of SETUP) {
        const differs = new Set(runs.map((r) => r.setup[k] || "").filter(Boolean)).size > 1;
        h += "<tr" + (differs ? ' class="diff"' : "") + "><td>" + k + (differs ? " (changed)" : "") + "</td>" + runs.map((r, i) => '<td><input data-run="' + i + '" data-key="' + k + '" value="' + escapeHtml(r.setup[k] || "") + '" inputmode="decimal" size="6"></td>').join("") + "</tr>";
      }
      h += "<tr><td>Notes</td>" + runs.map((r, i) => '<td><input data-run="' + i + '" data-key="notes" value="' + escapeHtml(r.notes) + '" size="18"></td>').join("") + "</tr>";
      byId("setup").innerHTML = h;
    }
    function consistency() {
      const el = byId("consist");
      if (runs.length < 3) {
        el.innerHTML = "<tr><td>Needs three or more runs of the same route. You have " + runs.length + ".</td></tr>";
        return;
      }
      const rows = corners().map((c) => {
        const t = runs.map((r) => segment(r, c.a, c.b)).filter(Boolean).map((s) => s.time);
        const m = average(t);
        return { c, n: t.length, sd: Math.sqrt(average(t.map((v) => (v - m) ** 2))), lo: Math.min(...t), hi: Math.max(...t) };
      }).filter((x) => x.n > 2).sort((a, b) => b.sd - a.sd).slice(0, 8);
      el.innerHTML = "<tr><th>Least consistent</th><th>Best</th><th>Worst</th><th>Typical spread</th></tr>" + rows.map((x) => '<tr data-c="' + x.c.n + '"><td>' + cornerName(x.c) + "</td><td>" + x.lo.toFixed(2) + "</td><td>" + x.hi.toFixed(2) + "</td><td>\xB1" + x.sd.toFixed(2) + " s</td></tr>").join("");
    }
    let clock = 0, playing = false, last = 0;
    const length = () => Math.max(...runs.map((r) => valueAt(r, r.t, finish) ?? r.t[r.n - 1]));
    function ghost() {
      if (!runs.length) return;
      const [g, w] = fitCanvas(byId("ghost"), 380), A = runs[ref], X = A.c["pos.0"], Y = A.c["pos.1"];
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
      for (let i = 0; i < A.n; i++) {
        a = Math.min(a, X[i]);
        b = Math.max(b, X[i]);
        c = Math.min(c, Y[i]);
        d = Math.max(d, Y[i]);
      }
      const k = Math.min((w - 30) / (b - a || 1), 350 / (d - c || 1)), P = (x, y) => [(w - (b - a) * k) / 2 + (x - a) * k, 380 - (380 - (d - c) * k) / 2 - (y - c) * k];
      g.strokeStyle = "#4a4e55";
      g.lineWidth = 5;
      g.beginPath();
      for (let i = 0; i < A.n && A.d[i] <= finish; i += 3) i ? g.lineTo(...P(X[i], Y[i])) : g.moveTo(...P(X[i], Y[i]));
      g.stroke();
      runs.forEach((r, n) => {
        const t = Math.min(clock, valueAt(r, r.t, finish) ?? r.t[r.n - 1]);
        let lo = 0, hi = r.n - 1;
        while (lo < hi) {
          const m = lo + hi >> 1;
          if (r.t[m] < t) lo = m + 1;
          else hi = m;
        }
        g.fillStyle = COLORS[n % COLORS.length];
        g.beginPath();
        g.arc(...P(r.c["pos.0"][lo], r.c["pos.1"][lo]), 7 - Math.min(n, 3), 0, 7);
        g.fill();
      });
      byId("scrub").max = length();
      byId("scrub").value = clock;
      byId("clock").textContent = formatTime(clock);
    }
    function tick(now) {
      if (!playing) return;
      clock = Math.min(length(), clock + (now - last) / 1e3 * +byId("rate").value);
      last = now;
      if (clock >= length()) stop();
      ghost();
      if (playing) requestAnimationFrame(tick);
    }
    function stop() {
      playing = false;
      byId("play").textContent = "Play";
    }
    function withAll(fn) {
      const k = runs, i = ref;
      runs = cmp;
      ref = cmp.findIndex((r) => r.id === refId);
      try {
        fn();
      } finally {
        runs = k;
        ref = i;
      }
    }
    function refresh() {
      if (!cmp.length) return;
      if (tab === "compare") {
        withAll(() => {
          overview();
          theoretical();
          consistency();
        });
        return;
      }
      runs.forEach((r, i) => COLORS[i] = r.color);
      COLORS.length = runs.length;
      summary();
      gains();
      tables();
      closeup();
      handling();
      setups();
      buildCharts();
      drawMap();
      ghost();
      readout();
    }
    function showTab(t) {
      tab = t;
      stop();
      for (const k of ["compare", "details"]) {
        byId(k).hidden = k !== t;
        byId("t-" + k).className = k === t ? "on" : "";
      }
      refresh();
    }
    byId("t-compare").onclick = () => showTab("compare");
    byId("t-details").onclick = () => showTab("details");
    const timeOf = (r) => valueAt(r, r.t, finish);
    function stats(r) {
      const key = finish.toFixed(1) + refId;
      if (r.sk === key) return r.st;
      const inside = (i) => r.x[i] <= finish, pc = (f) => timeShare(r, (i) => inside(i) && f(i)) * timeShare(r, () => true) / (timeShare(r, inside) || 1);
      const k = [];
      for (let i = 0; i < r.n; i++) if (inside(i) && r.kmh[i] > 60 && r.c.steer && Math.abs(r.c.steer[i]) > 0.5) k.push(i);
      const t = timeOf(r);
      let top = 0;
      for (let i = 0; i < r.n; i++) if (inside(i)) top = Math.max(top, r.kmh[i]);
      r.sk = key;
      return r.st = {
        time: t,
        top,
        avg: t ? finish / t * 3.6 : null,
        thr: r.c.throttle ? pc((i) => r.c.throttle[i] > 0.98) : null,
        brk: r.c.brake ? pc((i) => r.c.brake[i] > 0.5) : null,
        hits: eventsOf(r).filter((e) => inside(e.i) && hard(r, e)).length,
        rough: r.c["wheels.surface.0"] ? pc((i) => [0, 1, 2, 3].some((w) => String(r.c["wheels.surface." + w][i]).startsWith("ROUGH"))) : null,
        us: r.slipF && k.length > 30 ? median(k.map((i) => r.slipF[i])) / (median(k.map((i) => r.slipR[i])) || 1) : null
      };
    }
    const COLS = [["time", "Time"], ["gap", "Gap"], ["top", "Top km/h"], ["avg", "Avg km/h"], ["thr", "Full throttle %"], ["brk", "Braking %"], ["hits", "Hard hits"], ["rough", "Rough road %"], ["us", "Front/rear slip"]];
    function overview() {
      const done = cmp.filter((r) => timeOf(r) != null), bestT = done.length ? Math.min(...done.map(timeOf)) : null, fast = done.find((r) => timeOf(r) === bestT);
      const last2 = cmp[cmp.length - 1], tile = (l, v, sub) => '<div class="card"><span class="dim">' + l + "</span><b>" + v + '</b><span class="dim">' + sub + "</span></div>";
      byId("tiles").innerHTML = tile("Fastest", fast ? formatTime(bestT) : "\u2013", fast ? escapeHtml(fast.name) : "no run reached the finish") + tile("Latest run", timeOf(last2) != null ? formatTime(timeOf(last2)) : "Did not finish", timeOf(last2) != null && fast ? last2 === fast ? "your best so far" : "+" + (timeOf(last2) - bestT).toFixed(2) + " s off your best" : escapeHtml(last2.name)) + tile("Typical run", done.length ? formatTime(median(done.map(timeOf))) : "\u2013", "middle of " + done.length + " finished") + tile("Runs on this route", cmp.length, (finish / 1e3).toFixed(2) + " km to the finish");
      const rows = cmp.map((r) => {
        const v = stats(r);
        return { r, v: Object.assign({}, v, { gap: v.time != null ? v.time - bestT : null }) };
      });
      rows.sort((a, b) => {
        const x = a.v[sortKey], y = b.v[sortKey];
        return x == null ? 1 : y == null ? -1 : (x - y) * sortDir;
      });
      const maxGap = Math.max(1e-3, ...rows.map((x) => x.v.gap || 0));
      const f = (k, v) => v == null ? "\u2013" : k === "time" ? formatTime(v) : k === "gap" ? v ? "+" + v.toFixed(2) + '<span class="bar" style="width:' + Math.max(2, 60 * v / maxGap) + 'px;background:var(--dim)"></span>' : "best" : k === "us" ? v.toFixed(1) + "\xD7" : k === "top" || k === "avg" ? v.toFixed(0) : k === "hits" ? v : v.toFixed(1);
      byId("board").innerHTML = "<tr><th>Run</th>" + COLS.map((c) => '<th data-s="' + c[0] + '">' + c[1] + (sortKey === c[0] ? sortDir > 0 ? " \u25B2" : " \u25BC" : "") + "</th>").join("") + "<th></th></tr>" + rows.map(({ r, v }) => '<tr><td><input type="checkbox" data-show="' + r.id + '" title="Show in Details charts"' + (r.show || r.id === refId ? " checked" : "") + (r.id === refId ? " disabled" : "") + '> <span class="sw" style="background:' + r.color + '"></span><input data-name="' + r.id + '" value="' + escapeHtml(r.name) + '" size="11" aria-label="Run name"> <span class="dim">' + escapeHtml(r.c.carModel ? r.c.carModel[0] : "") + "</span></td>" + COLS.map(([k]) => "<td" + (k === "time" && v.time === bestT ? ' class="best"' : "") + ">" + (k === "time" && v.time == null ? '<span class="warn">stopped at ' + (r.x[r.n - 1] / 1e3).toFixed(1) + " km</span>" : f(k, v[k])) + "</td>").join("") + "<td>" + (r.id === refId ? "<b>reference</b>" : '<button data-ref="' + r.id + '" title="Compare the others against this run">Set ref</button>') + ' <button data-del="' + r.id + '" title="Delete">\xD7</button></td></tr>').join("");
      const other = all.filter((r) => !cmp.includes(r));
      byId("others").innerHTML = other.length ? "<p>Other routes, left out: " + other.map((r) => escapeHtml(r.name) + (r.d[r.n - 1] < 200 ? " (too short to compare)" : ' <button data-ref="' + r.id + '">Compare this route</button>') + ' <button data-del="' + r.id + '">\xD7</button>').join(" &nbsp; ") + "</p>" : "";
      const secs = [];
      for (let a = 0; a < finish - 50; a += 500) secs.push([a, a + 500 > finish - 50 ? finish : a + 500]);
      const grid = rows.map((x) => secs.map((s) => segment(x.r, s[0], s[1])?.time ?? null));
      const mins = secs.map((_, j) => Math.min(...grid.map((g) => g[j] ?? Infinity)));
      byId("heat").innerHTML = "<tr><th>Run</th>" + secs.map((s) => "<th>" + (s[0] / 1e3).toFixed(1) + " km</th>").join("") + "</tr>" + rows.map((x, i) => '<tr><td style="color:' + x.r.color + '">' + escapeHtml(x.r.name) + "</td>" + grid[i].map((t, j) => {
        if (t == null) return '<td class="dim">\u2013</td>';
        const l = t - mins[j];
        return '<td style="background:' + (l < 5e-3 ? "#6f8cf055" : "rgba(229,72,77," + Math.min(0.65, l / 1.2).toFixed(2) + ")") + '">' + (l < 5e-3 ? "best" : "+" + l.toFixed(2)) + "</td>";
      }).join("") + "</tr>").join("");
      trend();
    }
    function trend() {
      const [g, w] = fitCanvas(byId("trend"), 200), pts = cmp.map((r, i) => ({ r, i, t: timeOf(r) })).filter((p) => p.t != null);
      g.font = "11px system-ui";
      g.fillStyle = "#949aa4";
      if (pts.length < 2) {
        g.fillText("Needs two or more finished runs.", 10, 20);
        return;
      }
      const lo = Math.min(...pts.map((p) => p.t)), hi = Math.max(...pts.map((p) => p.t)) || lo + 1;
      const X = (i) => 60 + (w - 90) * i / (pts.length - 1), Y = (t) => 20 + 150 * (t - lo) / (hi - lo || 1);
      g.fillText(formatTime(lo), 4, 24);
      g.fillText(formatTime(hi), 4, 174);
      g.fillText("faster is higher", 60, 196);
      g.strokeStyle = "#4a4e55";
      g.beginPath();
      pts.forEach((p, i) => i ? g.lineTo(X(i), Y(p.t)) : g.moveTo(X(i), Y(p.t)));
      g.stroke();
      pts.forEach((p, i) => {
        g.fillStyle = p.r.color;
        g.beginPath();
        g.arc(X(i), Y(p.t), 5, 0, 7);
        g.fill();
        if (pts.length <= 12) {
          g.fillStyle = "#949aa4";
          g.textAlign = "center";
          g.fillText(String(p.r.name).slice(0, 14), X(i), Y(p.t) - 9);
          g.textAlign = "left";
        }
      });
    }
    byId("play").onclick = () => {
      if (playing) return stop();
      if (clock >= length()) clock = 0;
      playing = true;
      byId("play").textContent = "Pause";
      last = performance.now();
      requestAnimationFrame(tick);
    };
    byId("scrub").oninput = (e) => {
      stop();
      clock = +e.target.value;
      ghost();
    };
    byId("finish").onchange = (e) => setFinish(e.target.value * 1e3);
    byId("finishauto").onclick = () => setFinish(autoFinish());
    byId("finishzoom").onclick = () => {
      if (zoom) setFinish(zoom[1]);
      else byId("msg").textContent = "Drag across a chart first. The finish goes at the right edge of the zoom.";
    };
    byId("focus").onchange = (e) => {
      focus = e.target.value;
      gains();
    };
    byId("cornersel").onchange = (e) => {
      cornerSel = +e.target.value;
      closeup();
    };
    byId("cornersort").onchange = () => tables();
    for (const id of ["gain", "consist"]) byId(id).onclick = (e) => {
      const tr = e.target.closest("tr[data-c]");
      if (!tr) return;
      cornerSel = +tr.dataset.c;
      closeup();
      byId("close").scrollIntoView({ block: "center" });
    };
    byId("setup").onchange = (e) => {
      const d = e.target.dataset, r = runs[+d.run];
      if (d.key === "notes") r.notes = e.target.value;
      else r.setup[d.key] = e.target.value;
      saveRun(r);
      const rows = byId("setup").rows;
      SETUP.forEach((k, i) => {
        const diff = new Set(runs.map((q) => q.setup[k] || "").filter(Boolean)).size > 1;
        rows[i + 1].className = diff ? "diff" : "";
        rows[i + 1].cells[0].textContent = k + (diff ? " (changed)" : "");
      });
    };
    restore();
    return load;
  }
  async function open(csv, name) {
    close();
    const saved = geometry();
    const element = document.createElement("div");
    element.id = "nfsu2-blackbox-view";
    element.innerHTML = '<div class="bxv-bar"><span class="bxv-title">ANALYZER</span><span class="bxv-file"></span><span class="bxv-note"></span><button type="button" class="bxv-close" tabindex="-1">Close</button></div><div class="bxv-frame"></div><div class="bxv-grip" title="Resize"></div>';
    const bar = element.querySelector(".bxv-bar");
    const fileLabel = element.querySelector(".bxv-file");
    const note = element.querySelector(".bxv-note");
    const host = element.querySelector(".bxv-frame");
    const grip = element.querySelector(".bxv-grip");
    const closeButton = element.querySelector(".bxv-close");
    fileLabel.textContent = name || "";
    closeButton.addEventListener("click", close);
    (document.body || document.documentElement).appendChild(element);
    const width = Math.min(1100, Math.round(window.innerWidth * 0.8));
    const height = Math.min(780, Math.round(window.innerHeight * 0.82));
    place(
      element,
      typeof saved.x === "number" ? saved.x : Math.round((window.innerWidth - width) / 2),
      typeof saved.y === "number" ? saved.y : Math.round((window.innerHeight - height) / 2),
      saved.w || width,
      saved.h || height
    );
    const shadow = host.attachShadow({ mode: "open" });
    try {
      await renderIntoShadowRoot(shadow, ANALYZER_HTML);
    } catch (error) {
      note.textContent = "the analyzer page did not load";
      console.error(error);
      return;
    }
    if (typeof CSSStyleSheet === "function") {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(ANALYZER_CSS);
      shadow.adoptedStyleSheets = [sheet];
    }
    const listeners = [];
    let load;
    try {
      load = runAnalyzer(shadow, listeners);
    } catch (error) {
      note.textContent = "the analyzer failed to start";
      console.error(error);
      return;
    }
    session = { element, listeners };
    bindDrag(bar, element);
    bindResize(grip, element);
    document.addEventListener("keydown", onKey);
    note.textContent = "loading\u2026";
    load([{ name: name || "blackbox.csv", text: async () => csv }]).then(() => {
      note.textContent = "loaded";
    }).catch((error) => {
      note.textContent = "could not load the take";
      console.error(error);
    });
  }
  window.__nfsu2AnalyzerOpen = open;
})();

// --- end Blackbox View -----------------------------------------------------

// --- CSP: adopt <style> elements as constructable stylesheets ---------------
// nfsu2.xyz's style-src does not allow inline styles, which blocks <style>
// elements. Constructable stylesheets are not affected by CSP, so they are used
// instead. This is added by the packaging step, not by the extension sources.
(() => {
  'use strict';
  if (typeof CSSStyleSheet !== 'function') return;
  const appendChild = Node.prototype.appendChild;
  const insertBefore = Node.prototype.insertBefore;

  function adopt(node) {
    if (!node || node.tagName !== 'STYLE' || typeof node.textContent !== 'string') {
      return false;
    }
    const doc = node.ownerDocument;
    if (!doc || !('adoptedStyleSheets' in doc)) return false;
    const css = node.textContent;
    if (!css.trim()) return false;
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
      return true;
    } catch (_) {
      return false;
    }
  }

  Node.prototype.appendChild = function (node) {
    return adopt(node) ? node : appendChild.call(this, node);
  };
  Node.prototype.insertBefore = function (node, reference) {
    return adopt(node) ? node : insertBefore.call(this, node, reference);
  };
})();
// --- end CSP shim -----------------------------------------------------------



console.log("Script start:",performance.now());const e=!0,t=e=>e,o="passthrough";let s,c={createHTML:t,createScript:t,createScriptURL:t},i=!1;const r=()=>{try{void 0!==window.isSecureContext&&window.isSecureContext&&window.trustedTypes&&window.trustedTypes.createPolicy&&(i=!0,trustedTypes.defaultPolicy?(l("TT Default Policy exists"),c=window.trustedTypes.createPolicy("default",c),s=trustedTypes.defaultPolicy,l(`Created custom passthrough policy, in case the default policy is too restrictive: Use Policy '${o}' in var 'TTP':`,c)):s=c=window.trustedTypes.createPolicy("default",c),l("Trusted-Type Policies: TTP:",c,"TTP_default:",s))}catch(e){l(e)}},l=(...e)=>{console.log(...e)};r();

(function() {
    // #region Logging
	
	  const SCRIPT_NAME = "NFSU2 Blackbox";
	  const _log = (...args) => {};
	  const _warn = (...args) => console.warn(`[${typeof SCRIPT_NAME === 'string' ? SCRIPT_NAME : '[USERSCRIPT_CONVERTED]'}]`, ...args);
	  const _error = (...args) => {
	    let e = args[0];
	    console.error(`[${typeof SCRIPT_NAME === 'string' ? SCRIPT_NAME : '[USERSCRIPT_CONVERTED]'}]`, ...args);
	  }
	  
    // #endregion
    // #region Unified Polyfill
	
// #region Messaging implementation
		
		function createEventBus(
		  scopeId,
		  type = "page", // "page" or "iframe"
		  { allowedOrigin = "*", children = [], parentWindow = null } = {}
		) {
		  if (!scopeId) throw new Error("createEventBus requires a scopeId");
		
		  const handlers = {};
		
		  function handleIncoming(ev) {
		    if (allowedOrigin !== "*" && ev.origin !== allowedOrigin) return;
		
		    const msg = ev.data;
		    if (!msg || msg.__eventBus !== true || msg.scopeId !== scopeId) return;
		
		    const { event, payload } = msg;
		
		    // PAGE: if it's an INIT from an iframe, adopt it
		    if (type === "page" && event === "__INIT__") {
		      const win = ev.source;
		      if (win && !children.includes(win)) {
		        children.push(win);
		      }
		      return;
		    }
		
		    (handlers[event] || []).forEach((fn) =>
		      fn(payload, { origin: ev.origin, source: ev.source })
		    );
		  }
		
		  window.addEventListener("message", handleIncoming);
		
		  function emitTo(win, event, payload) {
		    const envelope = {
		      __eventBus: true,
		      scopeId,
		      event,
		      payload,
		    };
		    win.postMessage(envelope, allowedOrigin);
		  }
		
		  // IFRAME: announce to page on startup
		  if (type === "iframe") {
		    setTimeout(() => {
		      const pw = parentWindow || window.parent;
		      if (pw && pw.postMessage) {
		        emitTo(pw, "__INIT__", null);
		      }
		    }, 0);
		  }
		
		  return {
		    on(event, fn) {
		      handlers[event] = handlers[event] || [];
		      handlers[event].push(fn);
		    },
		    off(event, fn) {
		      if (!handlers[event]) return;
		      handlers[event] = handlers[event].filter((h) => h !== fn);
		    },
		    /**
		     * Emits an event.
		     * @param {string} event - The event name.
		     * @param {any} payload - The event payload.
		     * @param {object} [options] - Emission options.
		     * @param {Window} [options.to] - A specific window to target. If provided, message is ONLY sent to the target.
		     */
		    emit(event, payload, { to } = {}) {
		      // If a specific target window is provided, send only to it and DO NOT dispatch locally.
		      // This prevents a port from receiving its own messages.
		      if (to) {
		        if (to && typeof to.postMessage === "function") {
		          emitTo(to, event, payload);
		        }
		        return; // Exit after targeted send.
		      }
		
		      // For broadcast messages (no 'to' target), dispatch locally first.
		      (handlers[event] || []).forEach((fn) =>
		        fn(payload, { origin: location.origin, source: window })
		      );
		
		      // Then propagate the broadcast to other windows.
		      if (type === "page") {
		        children.forEach((win) => emitTo(win, event, payload));
		      } else {
		        const pw = parentWindow || window.parent;
		        if (pw && pw.postMessage) {
		          emitTo(pw, event, payload);
		        }
		      }
		    },
		  };
		}
		
		function createRuntime(type = "background", bus) {
		  let nextId = 1;
		  const pending = {};
		  const msgListeners = [];
		
		  let nextPortId = 1;
		  const ports = {};
		  const onConnectListeners = [];
		
		  function parseArgs(args) {
		    let target, message, options, callback;
		    const arr = [...args];
		    if (arr.length === 0) {
		      throw new Error("sendMessage requires at least one argument");
		    }
		    if (arr.length === 1) {
		      return { message: arr[0] };
		    }
		    // last object could be options
		    if (
		      arr.length &&
		      typeof arr[arr.length - 1] === "object" &&
		      !Array.isArray(arr[arr.length - 1])
		    ) {
		      options = arr.pop();
		    }
		    // last function is callback
		    if (arr.length && typeof arr[arr.length - 1] === "function") {
		      callback = arr.pop();
		    }
		    if (
		      arr.length === 2 &&
		      (typeof arr[0] === "string" || typeof arr[0] === "number")
		    ) {
		      [target, message] = arr;
		    } else {
		      [message] = arr;
		    }
		    return { target, message, options, callback };
		  }
		
		  if (type === "background") {
		    bus.on("__REQUEST__", ({ id, message }, { source }) => {
		      let responded = false,
		        isAsync = false;
		      function sendResponse(resp) {
		        if (responded) return;
		        responded = true;
		        // Target the response directly back to the window that sent the request.
		        bus.emit("__RESPONSE__", { id, response: resp }, { to: source });
		      }
		      const results = msgListeners
		        .map((fn) => {
		          try {
		            // msg, sender, sendResponse
		            const ret = fn(message, { id, tab: { id: source } }, sendResponse);
		            if (ret === true || (ret && typeof ret.then === "function")) {
		              isAsync = true;
		              return ret;
		            }
		            return ret;
		          } catch (e) {
		            _error(e);
		          }
		        })
		        .filter((r) => r !== undefined);
		
		      const promises = results.filter((r) => r && typeof r.then === "function");
		      if (!isAsync && promises.length === 0) {
		        const out = results.length === 1 ? results[0] : results;
		        sendResponse(out);
		      } else if (promises.length) {
		        Promise.all(promises).then((vals) => {
		          if (!responded) {
		            const out = vals.length === 1 ? vals[0] : vals;
		            sendResponse(out);
		          }
		        });
		      }
		    });
		  }
		
		  if (type !== "background") {
		    bus.on("__RESPONSE__", ({ id, response }) => {
		      const entry = pending[id];
		      if (!entry) return;
		      entry.resolve(response);
		      if (entry.callback) entry.callback(response);
		      delete pending[id];
		    });
		  }
		
		  function sendMessage(...args) {
		    // Background should be able to send message to itself
		    // if (type === "background") {
		    //   throw new Error("Background cannot sendMessage to itself");
		    // }
		    const { target, message, callback } = parseArgs(args);
		    const id = nextId++;
		    const promise = new Promise((resolve) => {
		      pending[id] = { resolve, callback };
		      bus.emit("__REQUEST__", { id, message });
		    });
		    return promise;
		  }
		
		  bus.on("__PORT_CONNECT__", ({ portId, name }, { source }) => {
		    if (type !== "background") return;
		    const backgroundPort = makePort("background", portId, name, source);
		    ports[portId] = backgroundPort;
		
		    onConnectListeners.forEach((fn) => fn(backgroundPort));
		
		    // send back a CONNECT_ACK so the client can
		    // start listening on its end:
		    bus.emit("__PORT_CONNECT_ACK__", { portId, name }, { to: source });
		  });
		
		  // Clients handle the ACK and finalize their Port object by learning the remote window.
		  bus.on("__PORT_CONNECT_ACK__", ({ portId, name }, { source }) => {
		    if (type === "background") return; // ignore
		    const p = ports[portId];
		    if (!p) return;
		    // Call the port's internal finalize method to complete the handshake
		    if (p._finalize) {
		      p._finalize(source);
		    }
		  });
		
		  // Any port message travels via "__PORT_MESSAGE__"
		  bus.on("__PORT_MESSAGE__", (envelope, { source }) => {
		    const { portId } = envelope;
		    const p = ports[portId];
		    if (!p) return;
		    p._receive(envelope, source);
		  });
		
		  // Any port disconnect:
		  bus.on("__PORT_DISCONNECT__", ({ portId }) => {
		    const p = ports[portId];
		    if (!p) return;
		    p._disconnect();
		    delete ports[portId];
		  });
		
		  // Refactored makePort to correctly manage internal state and the connection handshake.
		  function makePort(side, portId, name, remoteWindow) {
		    let onMessageHandlers = [];
		    let onDisconnectHandlers = [];
		    let buffer = [];
		    // Unique instance ID for this port instance
		    const instanceId = Math.random().toString(36).slice(2) + Date.now();
		    // These state variables are part of the closure and are updated by _finalize
		    let _ready = side === "background";
		
		    function _drainBuffer() {
		      buffer.forEach((m) => _post(m));
		      buffer = [];
		    }
		
		    function _post(msg) {
		      // Always use the 'to' parameter for port messages, making them directional.
		      // Include senderInstanceId
		      bus.emit(
		        "__PORT_MESSAGE__",
		        { portId, msg, senderInstanceId: instanceId },
		        { to: remoteWindow }
		      );
		    }
		
		    function postMessage(msg) {
		      if (!_ready) {
		        buffer.push(msg);
		      } else {
		        _post(msg);
		      }
		    }
		
		    function _receive(envelope, source) {
		      // envelope: { msg, senderInstanceId }
		      if (envelope.senderInstanceId === instanceId) return; // Don't dispatch to self
		      onMessageHandlers.forEach((fn) =>
		        fn(envelope.msg, { id: portId, tab: { id: source } })
		      );
		    }
		
		    function disconnect() {
		      // Also use the 'to' parameter for disconnect messages
		      bus.emit("__PORT_DISCONNECT__", { portId }, { to: remoteWindow });
		      _disconnect();
		      delete ports[portId];
		    }
		
		    function _disconnect() {
		      onDisconnectHandlers.forEach((fn) => fn());
		      onMessageHandlers = [];
		      onDisconnectHandlers = [];
		    }
		
		    // This function is called on the client port when the ACK is received from background.
		    // It updates the port's state, completing the connection.
		    function _finalize(win) {
		      remoteWindow = win; // <-- This is the crucial part: learn the destination
		      _ready = true;
		      _drainBuffer();
		    }
		
		    return {
		      name,
		      sender: {
		        id: portId,
		      },
		      onMessage: {
		        addListener(fn) {
		          onMessageHandlers.push(fn);
		        },
		        removeListener(fn) {
		          onMessageHandlers = onMessageHandlers.filter((x) => x !== fn);
		        },
		      },
		      onDisconnect: {
		        addListener(fn) {
		          onDisconnectHandlers.push(fn);
		        },
		        removeListener(fn) {
		          onDisconnectHandlers = onDisconnectHandlers.filter((x) => x !== fn);
		        },
		      },
		      postMessage,
		      disconnect,
		      // Internal methods used by the runtime
		      _receive,
		      _disconnect,
		      _finalize, // Expose the finalizer for the ACK handler
		    };
		  }
		
		  function connect(connectInfo = {}) {
		    if (type === "background") {
		      throw new Error("Background must use onConnect, not connect()");
		    }
		    const name = connectInfo.name || "";
		    const portId = nextPortId++;
		    // create the client side port
		    // remoteWindow is initially null; it will be set by _finalize upon ACK.
		    const clientPort = makePort("client", portId, name, null);
		    ports[portId] = clientPort;
		
		    // fire the connect event across the bus
		    bus.emit("__PORT_CONNECT__", { portId, name });
		    return clientPort;
		  }
		
		  function onConnect(fn) {
		    if (type !== "background") {
		      throw new Error("connect event only fires in background");
		    }
		    onConnectListeners.push(fn);
		  }
		
		  return {
		    // rpc:
		    sendMessage,
		    onMessage: {
		      addListener(fn) {
		        msgListeners.push(fn);
		      },
		      removeListener(fn) {
		        const i = msgListeners.indexOf(fn);
		        if (i >= 0) msgListeners.splice(i, 1);
		      },
		    },
		
		    // port API:
		    connect,
		    onConnect: {
		      addListener(fn) {
		        onConnect(fn);
		      },
		      removeListener(fn) {
		        const i = onConnectListeners.indexOf(fn);
		        if (i >= 0) onConnectListeners.splice(i, 1);
		      },
		    },
		  };
		}
		
		
// #region Abstraction layer Handle postmesage for
			(function () {
			  const pendingRequests = new Map(); // requestId -> { resolve, reject, timeout }
			  let nextRequestId = 1;
			
			  window.addEventListener("message", async (event) => {
			    const { type, requestId, method, args } = event.data;
			
			    if (type === "abstraction-request") {
			      try {
			        let result;
			
			        switch (method) {
			          case "_storageSet":
			            result = await _storageSet(args[0]);
			            break;
			          case "_storageGet":
			            result = await _storageGet(args[0]);
			            break;
			          case "_storageRemove":
			            result = await _storageRemove(args[0]);
			            break;
			          case "_storageClear":
			            result = await _storageClear();
			            break;
			          case "_cookieList":
			            result = await _cookieList(args[0]);
			            break;
			          case "_cookieSet":
			            result = await _cookieSet(args[0]);
			            break;
			          case "_cookieDelete":
			            result = await _cookieDelete(args[0]);
			            break;
			          case "_fetch":
			            result = await _fetch(args[0], args[1]);
			            break;
			          case "_registerMenuCommand":
			            result = _registerMenuCommand(args[0], args[1]);
			            break;
			          case "_openTab":
			            result = _openTab(args[0], args[1]);
			            break;
			          case "_initStorage":
			            result = await _initStorage();
			            break;
			          default:
			            throw new Error(`Unknown abstraction method: ${method}`);
			        }
			
			        event.source.postMessage({
			          type: "abstraction-response",
			          requestId,
			          success: true,
			          result,
			        });
			      } catch (error) {
			        event.source.postMessage({
			          type: "abstraction-response",
			          requestId,
			          success: false,
			          error: {
			            message: error.message,
			            stack: error.stack,
			          },
			        });
			      }
			    }
			  });
			
			  _log("[PostMessage Handler] Abstraction layer message handler initialized");
			})();
			
			
// #endregion
// #region Abstraction Layer Userscript Target
			
			async function _storageSet(items) {
			  try {
			    for (const key in items) {
			      if (items.hasOwnProperty(key)) {
			        await GM_setValue(key, items[key]);
			      }
			    }
			    return Promise.resolve();
			  } catch (e) {
			    _error("GM_setValue error:", e);
			    return Promise.reject(e);
			  }
			}
			
			async function _storageGet(keys) {
			  if (!keys) {
			    keys = null;
			  }
			  if (
			    Array.isArray(keys) &&
			    (keys.length === 0 || [null, undefined].includes(keys[0]))
			  ) {
			    keys = null;
			  }
			  try {
			    const results = {};
			    let keyList = [];
			    let defaults = {};
			    let requestedKeys = [];
			
			    if (keys === null) {
			      keyList = await GM_listValues();
			      requestedKeys = [...keyList];
			    } else if (typeof keys === "string") {
			      keyList = [keys];
			      requestedKeys = [keys];
			    } else if (Array.isArray(keys)) {
			      keyList = keys;
			      requestedKeys = [...keys];
			    } else if (typeof keys === "object" && keys !== null) {
			      keyList = Object.keys(keys);
			      requestedKeys = [...keyList];
			      defaults = keys;
			    } else {
			      _error("_storageGet error: Invalid keys format", keys);
			      return Promise.reject(new Error("Invalid keys format for get"));
			    }
			
			    for (const key of keyList) {
			      const defaultValue = defaults.hasOwnProperty(key)
			        ? defaults[key]
			        : undefined;
			      const storedValue = await GM_getValue(key, defaultValue);
			      results[key] = storedValue;
			    }
			
			    const finalResult = {};
			    for (const key of requestedKeys) {
			      if (results.hasOwnProperty(key)) {
			        finalResult[key] = results[key];
			      } else if (defaults.hasOwnProperty(key)) {
			        finalResult[key] = defaults[key];
			      }
			    }
			
			    return Promise.resolve(finalResult);
			  } catch (e) {
			    _error("GM_getValue/GM_listValues error:", e);
			    return Promise.reject(e);
			  }
			}
			
			async function _storageRemove(keysToRemove) {
			  try {
			    let keyList = [];
			    if (typeof keysToRemove === "string") {
			      keyList = [keysToRemove];
			    } else if (Array.isArray(keysToRemove)) {
			      keyList = keysToRemove;
			    } else {
			      _error("_storageRemove error: Invalid keys format", keysToRemove);
			      return Promise.reject(new Error("Invalid keys format for remove"));
			    }
			
			    for (const key of keyList) {
			      await GM_deleteValue(key);
			    }
			    return Promise.resolve();
			  } catch (e) {
			    _error("GM_deleteValue error:", e);
			    return Promise.reject(e);
			  }
			}
			
			async function _storageClear() {
			  try {
			    const keys = await GM_listValues();
			    await Promise.all(keys.map((key) => GM_deleteValue(key)));
			    return Promise.resolve();
			  } catch (e) {
			    _error("GM_listValues/GM_deleteValue error during clear:", e);
			    return Promise.reject(e);
			  }
			}
			
			async function _cookieList(details) {
			  return new Promise((resolve, reject) => {
			    if (typeof GM_cookie === "undefined" || !GM_cookie.list) {
			      return reject(new Error("GM_cookie.list is not available."));
			    }
			    GM_cookie.list(details, (cookies, error) => {
			      if (error) {
			        return reject(new Error(error));
			      }
			      resolve(cookies);
			    });
			  });
			}
			
			async function _cookieSet(details) {
			  return new Promise((resolve, reject) => {
			    if (typeof GM_cookie === "undefined" || !GM_cookie.set) {
			      return reject(new Error("GM_cookie.set is not available."));
			    }
			    GM_cookie.set(details, (error) => {
			      if (error) {
			        return reject(new Error(error));
			      }
			      resolve();
			    });
			  });
			}
			
			async function _cookieDelete(details) {
			  return new Promise((resolve, reject) => {
			    if (typeof GM_cookie === "undefined" || !GM_cookie.delete) {
			      return reject(new Error("GM_cookie.delete is not available."));
			    }
			    GM_cookie.delete(details, (error) => {
			      if (error) {
			        return reject(new Error(error));
			      }
			      resolve();
			    });
			  });
			}
			
			async function _fetch(url, options = {}) {
			  return new Promise((resolve, reject) => {
			    try {
			      GM_xmlhttpRequest({
			        method: options.method || "GET",
			        url: url,
			        headers: options.headers || {},
			        data: options.body,
			        responseType: options.responseType,
			        timeout: options.timeout || 0,
			        binary:
			          options.responseType === "blob" ||
			          options.responseType === "arraybuffer",
			        onload: function (response) {
			          const responseHeaders = {};
			          if (response.responseHeaders) {
			            response.responseHeaders
			              .trim()
			              .split("\\r\\n")
			              .forEach((header) => {
			                const parts = header.match(/^([^:]+):\s*(.*)$/);
			                if (parts && parts.length === 3) {
			                  responseHeaders[parts[1].toLowerCase()] = parts[2];
			                }
			              });
			          }
			
			          const mockResponse = {
			            ok: response.status >= 200 && response.status < 300,
			            status: response.status,
			            statusText:
			              response.statusText ||
			              (response.status >= 200 && response.status < 300 ? "OK" : ""),
			            url: response.finalUrl || url,
			            headers: new Headers(responseHeaders),
			            text: () => Promise.resolve(response.responseText),
			            json: () => {
			              try {
			                return Promise.resolve(JSON.parse(response.responseText));
			              } catch (e) {
			                return Promise.reject(new SyntaxError("Could not parse JSON"));
			              }
			            },
			            blob: () => {
			              if (response.response instanceof Blob) {
			                return Promise.resolve(response.response);
			              }
			              return Promise.reject(
			                new Error("Requires responseType:'blob' in GM_xmlhttpRequest")
			              );
			            },
			            arrayBuffer: () => {
			              if (response.response instanceof ArrayBuffer) {
			                return Promise.resolve(response.response);
			              }
			              return Promise.reject(
			                new Error(
			                  "Requires responseType:'arraybuffer' in GM_xmlhttpRequest"
			                )
			              );
			            },
			            clone: function () {
			              const cloned = { ...this };
			              cloned.text = () => Promise.resolve(response.responseText);
			              cloned.json = () => this.json();
			              cloned.blob = () => this.blob();
			              cloned.arrayBuffer = () => this.arrayBuffer();
			              return cloned;
			            },
			          };
			
			          if (mockResponse.ok) {
			            resolve(mockResponse);
			          } else {
			            const error = new Error(`HTTP error! status: ${response.status}`);
			            error.response = mockResponse;
			            reject(error);
			          }
			        },
			        onerror: function (response) {
			          reject(
			            new Error(
			              `GM_xmlhttpRequest network error: ${
			                response.statusText || "Unknown Error"
			              }`
			            )
			          );
			        },
			        onabort: function () {
			          reject(new Error("GM_xmlhttpRequest aborted"));
			        },
			        ontimeout: function () {
			          reject(new Error("GM_xmlhttpRequest timed out"));
			        },
			      });
			    } catch (e) {
			      _error("_fetch (GM_xmlhttpRequest) error:", e);
			      reject(e);
			    }
			  });
			}
			
			function _registerMenuCommand(name, func) {
			  if (typeof GM_registerMenuCommand === "function") {
			    try {
			      GM_registerMenuCommand(name, func);
			    } catch (e) {
			      _error("GM_registerMenuCommand failed:", e);
			    }
			  } else {
			    _warn("GM_registerMenuCommand not available.");
			  }
			}
			
			function _openTab(url, active) {
			  if (typeof GM_openInTab === "function") {
			    try {
			      GM_openInTab(url, { loadInBackground: !active });
			    } catch (e) {
			      _error("GM_openInTab failed:", e);
			    }
			  } else {
			    _warn("GM_openInTab not available, using window.open as fallback.");
			    try {
			      window.open(url);
			    } catch (e) {
			      _error("window.open fallback failed:", e);
			    }
			  }
			}
			
			async function _initStorage() {
			  return Promise.resolve();
			}
			
			
			const EXTENSION_ASSETS_MAP = {
			  "analyzer.html": "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Blackbox Analyzer</title>\n<meta name=\"claude:search\" content=\"A racing telemetry viewer. Load car data CSV recordings from your own computer to see a lap or sprint breakdown, a route map, charts over distance, corner by corner tables and a comparison between runs. Dark dashboard style, works like a data logger analysis tool.\">\n<style>\n:root{--bg:#141517;--card:#1d1f22;--line:#34373d;--fg:#e8eaee;--dim:#949aa4;--acc:#6f8cf0}\n*{box-sizing:border-box}\nbody{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif;padding:16px;max-width:1200px;margin:auto}\nh1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 8px}\n.dim{color:var(--dim)}\n#drop{display:block;border:2px dashed var(--line);border-radius:10px;padding:20px;text-align:center;cursor:pointer;margin:12px 0}\n#drop.on{border-color:var(--acc)}\n.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px}\nbutton,select{background:var(--card);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:4px 10px;font:inherit;cursor:pointer}\n.chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center}\n.sw{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}\n.tw{overflow-x:auto}\ntable{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}\nth,td{padding:4px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}\nth:first-child,td:first-child{text-align:left}\nth{color:var(--dim);font-weight:500}\n.best{color:var(--acc);font-weight:600}\ncanvas{display:block;width:100%;touch-action:pan-y}\n.ch{margin-bottom:8px}.ch b{font-weight:500}.ch span{margin-left:12px;font-variant-numeric:tabular-nums}\n#readout{position:sticky;top:0;background:var(--bg);padding:6px 0;z-index:2;min-height:30px}\n.warn{color:#e5a04b}\ninput:not([type]),input[type=number]{background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:3px 6px;font:inherit}\ntd.wrap{white-space:normal;text-align:left}tr.diff td:first-child{color:var(--acc)}input[type=range]{flex:1;min-width:160px}\n.tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:14px 0}.tabs button{border-radius:8px 8px 0 0;border-bottom:0;padding:8px 18px}.tabs button.on{background:var(--acc);border-color:var(--acc);color:#fff}\n.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}.tiles b{display:block;font-size:24px}\nth[data-s]{cursor:pointer}#board th,#board td{padding:4px 6px;white-space:normal}#board td{white-space:nowrap}.bar{display:inline-block;height:8px;border-radius:4px;vertical-align:middle;margin-left:8px}.heat td,.heat th{text-align:center;padding:4px 6px}label.card{padding:4px 10px;cursor:pointer}\n</style>\n</head>\n<body>\n<h1>Blackbox Analyzer</h1>\n<div class=\"dim\">Your CSV files are read and saved in this browser only. Nothing is uploaded.</div>\n<label id=\"drop\">Drop Blackbox CSV files here, or click to choose (one for a breakdown, two or more to compare)\n<input id=\"file\" type=\"file\" accept=\".csv,text/csv\" multiple hidden></label>\n<div id=\"msg\" class=\"warn\"></div>\n<div id=\"app\" hidden>\n  <div class=\"tabs\"><button id=\"t-compare\" class=\"on\">Compare all</button><button id=\"t-details\">Details</button></div>\n  <div class=\"chips\" style=\"margin-top:12px\"><span class=\"dim\">Finish at</span><input type=\"number\" id=\"finish\" step=\"0.01\" min=\"0.1\" style=\"width:90px\"><span class=\"dim\">km</span><button id=\"finishauto\">Auto</button><button id=\"finishzoom\">Use zoom end</button></div>\n  <div id=\"compare\">\n    <div class=\"tiles\" id=\"tiles\" style=\"margin-top:12px\"></div>\n    <h2>Leaderboard</h2><div class=\"dim\">Click a column title to sort. Tick a run to include it in the Details charts.</div><div class=\"card tw\"><table id=\"board\"></table></div>\n    <div id=\"others\" class=\"dim\"></div>\n    <h2>Section by section</h2><div class=\"dim\">Seconds lost to the fastest run in each 500 m. Blue is the fastest; the redder, the more lost.</div><div class=\"card tw\"><table id=\"heat\" class=\"heat\"></table></div>\n    <h2>Progress, oldest run to newest</h2><div class=\"card\"><canvas id=\"trend\"></canvas></div>\n    <h2>Theoretical best</h2><div class=\"card\" id=\"theory\"></div>\n    <h2>Consistency</h2><div class=\"card tw\"><table id=\"consist\"></table></div>\n  </div>\n  <div id=\"details\" hidden>\n  <div class=\"chips\" id=\"chips\"></div>\n  <h2>Where to gain time</h2><div class=\"chips\"><span class=\"dim\">For</span><select id=\"focus\"></select><span class=\"dim\">compared with your fastest run through each corner. Click a row for a close-up.</span></div>\n  <div class=\"card tw\"><table id=\"gain\"></table></div>\n  <h2>Summary</h2><div class=\"card tw\"><table id=\"summary\"></table></div>\n  <h2>Route</h2>\n  <div class=\"chips\"><span class=\"dim\">Colour by</span><select id=\"mapmode\"></select></div>\n  <div class=\"card\"><canvas id=\"map\"></canvas><div id=\"mapkey\" class=\"dim\"></div></div>\n  <h2>Ghost replay</h2>\n  <div class=\"chips\"><button id=\"play\">Play</button><select id=\"rate\"><option value=\"1\">1×</option><option value=\"2\">2×</option><option value=\"5\" selected>5×</option><option value=\"10\">10×</option></select><input type=\"range\" id=\"scrub\" min=\"0\" step=\"0.05\" value=\"0\"><span id=\"clock\"></span></div>\n  <div class=\"card\"><canvas id=\"ghost\"></canvas></div>\n  <h2>Handling by corner speed</h2><div class=\"dim\">Front against rear side slip while steering. An estimate: the labels use my own cut-offs (over 1.5× understeer, under 0.75× oversteer).</div>\n  <div class=\"card tw\"><table id=\"handling\"></table></div>\n  <h2>Setup notes</h2><div class=\"dim\">Type in the values used for each run. Settings that differ are highlighted.</div>\n  <div class=\"card tw\"><table id=\"setup\"></table></div>\n  <h2>Corner close-up</h2><div class=\"chips\"><select id=\"cornersel\"></select></div>\n  <div class=\"card\"><canvas id=\"close\"></canvas><div id=\"closekey\" class=\"dim\"></div></div>\n  <h2>Charts over distance</h2>\n  <div class=\"chips\"><span class=\"dim\">Drag across a chart to zoom.</span><button id=\"unzoom\">Reset zoom</button>\n    <select id=\"extra\"></select></div>\n  <div id=\"readout\" class=\"dim\"></div>\n  <div id=\"charts\"></div>\n  <h2>Corners</h2><div class=\"dim\">Linked bends are merged, and each time includes the braking zone. Speeds are entry / slowest / exit in km/h. Click a row to zoom there. <select id=\"cornersort\"><option value=\"loss\">Biggest time differences first</option><option value=\"order\">Route order</option></select></div>\n  <div class=\"card tw\"><table id=\"corners\"></table></div>\n  <h2>Sections (every 500 m)</h2><div class=\"card tw\"><table id=\"sections\"></table></div>\n  <h2>Events</h2><div class=\"card tw\"><table id=\"events\"></table></div>\n  </div>\n</div>\n<script src=\"analyzer.js\"></script>\n</body>\n</html>\n"
			};
			
// #endregion
// #endregion
// #region Polyfill Implementation
		function buildPolyfill({ isBackground = false, isOtherPage = false } = {}) {
		  // Generate a unique context ID for this polyfill instance
		  const contextType = isBackground
		    ? "background"
		    : isOtherPage
		      ? "options"
		      : "content";
		  const contextId = `${contextType}_${Math.random()
		    .toString(36)
		    .substring(2, 15)}`;
		
		  const IS_IFRAME = "false" === "true";
		  const BUS = (function () {
		    if (globalThis.__BUS) {
		      return globalThis.__BUS;
		    }
		    globalThis.__BUS = createEventBus(
		      "nfsu2-blackbox",
		      IS_IFRAME ? "iframe" : "page",
		    );
		    return globalThis.__BUS;
		  })();
		  const RUNTIME = createRuntime(isBackground ? "background" : "tab", BUS);
		  const createNoopListeners = () => ({
		    addListener: (callback) => {
		      _log("addListener", callback);
		    },
		    removeListener: (callback) => {
		      _log("removeListener", callback);
		    },
		  });
		  // TODO: Stub
		  const storageChangeListeners = new Set();
		  function broadcastStorageChange(changes, areaName) {
		    storageChangeListeners.forEach((listener) => {
		      listener(changes, areaName);
		    });
		  }
		
		  let REQ_PERMS = [];
		
  // #region Chrome polyfill
			  let chrome = {
			    extension: {
			      isAllowedIncognitoAccess: () => Promise.resolve(true),
			      sendMessage: (...args) => _messagingHandler.sendMessage(...args),
			    },
			    permissions: {
			      // TODO: Remove origin permission means exclude from origin in startup (when checking for content scripts)
			      request: (permissions, callback) => {
			        _log("permissions.request", permissions, callback);
			        if (Array.isArray(permissions)) {
			          REQ_PERMS = [...REQ_PERMS, ...permissions];
			        }
			        if (typeof callback === "function") {
			          callback(permissions);
			        }
			        return Promise.resolve(permissions);
			      },
			      contains: (permissions, callback) => {
			        if (typeof callback === "function") {
			          callback(true);
			        }
			        return Promise.resolve(true);
			      },
			      getAll: () => {
			        return Promise.resolve({
			          permissions: EXTENSION_PERMISSIONS,
			          origins: ORIGIN_PERMISSIONS,
			        });
			      },
			      onAdded: createNoopListeners(),
			      onRemoved: createNoopListeners(),
			    },
			    i18n: {
			      getUILanguage: () => {
			        return USED_LOCALE || "en";
			      },
			      getMessage: (key, substitutions = []) => {
			        if (typeof substitutions === "string") {
			          substitutions = [substitutions];
			        }
			        if (typeof LOCALE_KEYS !== "undefined" && LOCALE_KEYS[key]) {
			          return LOCALE_KEYS[key].message?.replace(
			            /\$(\d+)/g,
			            (match, p1) => substitutions[p1 - 1] || match,
			          );
			        }
			        return key;
			      },
			    },
			    alarms: {
			      onAlarm: createNoopListeners(),
			      create: () => {
			        _log("alarms.create", arguments);
			      },
			      get: () => {
			        _log("alarms.get", arguments);
			      },
			    },
			    runtime: {
			      ...RUNTIME,
			      onInstalled: createNoopListeners(),
			      onStartup: createNoopListeners(),
			      // TODO: Postmessage to parent to open options page or call openOptionsPage
			      openOptionsPage: () => {
			        // const url = chrome.runtime.getURL(OPTIONS_PAGE_PATH);
			        // console.log("openOptionsPage", _openTab, url, EXTENSION_ASSETS_MAP);
			        // _openTab(url);
			        if (typeof openOptionsPage === "function") {
			          openOptionsPage();
			        } else if (window.parent) {
			          window.parent.postMessage({ type: "openOptionsPage" }, "*");
			        } else {
			          _warn("openOptionsPage not available.");
			        }
			      },
			      getManifest: () => {
			        // The manifest object will be injected into the scope where buildPolyfill is called
			        if (typeof INJECTED_MANIFEST !== "undefined") {
			          return JSON.parse(JSON.stringify(INJECTED_MANIFEST)); // Return deep copy
			        }
			        _warn("INJECTED_MANIFEST not found for chrome.runtime.getManifest");
			        return { name: "Unknown", version: "0.0", manifest_version: 2 };
			      },
			      getURL: (path) => {
			        if (!path) return "";
			        if (path.startsWith("/")) {
			          path = path.substring(1);
			        }
			
			        if (typeof _createAssetUrl === "function") {
			          return _createAssetUrl(path);
			        }
			
			        _warn(
			          `chrome.runtime.getURL fallback for '${path}'. Assets may not be available.`,
			        );
			        // Attempt a relative path resolution (highly context-dependent and likely wrong)
			        try {
			          if (window.location.protocol.startsWith("http")) {
			            return new URL(path, window.location.href).toString();
			          }
			        } catch (e) {
			          /* ignore error, fallback */
			        }
			        return path;
			      },
			      id: "polyfilled-extension-" + Math.random().toString(36).substring(2, 15),
			      lastError: null,
			      setUninstallURL: () => {},
			      setUpdateURL: () => {},
			      getPlatformInfo: async () => {
			        const platform = {
			          os: "unknown",
			          arch: "unknown",
			          nacl_arch: "unknown",
			        };
			
			        if (typeof navigator !== "undefined") {
			          const userAgent = navigator.userAgent.toLowerCase();
			          if (userAgent.includes("mac")) platform.os = "mac";
			          else if (userAgent.includes("win")) platform.os = "win";
			          else if (userAgent.includes("linux")) platform.os = "linux";
			          else if (userAgent.includes("android")) platform.os = "android";
			          else if (userAgent.includes("ios")) platform.os = "ios";
			
			          if (userAgent.includes("x86_64") || userAgent.includes("amd64")) {
			            platform.arch = "x86-64";
			          } else if (userAgent.includes("i386") || userAgent.includes("i686")) {
			            platform.arch = "x86-32";
			          } else if (userAgent.includes("arm")) {
			            platform.arch = "arm";
			          }
			        }
			
			        return platform;
			      },
			      getBrowserInfo: async () => {
			        const info = {
			          name: "unknown",
			          version: "unknown",
			          buildID: "unknown",
			        };
			
			        if (typeof navigator !== "undefined") {
			          const userAgent = navigator.userAgent;
			          if (userAgent.includes("Chrome")) {
			            info.name = "Chrome";
			            const match = userAgent.match(/Chrome\/([0-9.]+)/);
			            if (match) info.version = match[1];
			          } else if (userAgent.includes("Firefox")) {
			            info.name = "Firefox";
			            const match = userAgent.match(/Firefox\/([0-9.]+)/);
			            if (match) info.version = match[1];
			          } else if (userAgent.includes("Safari")) {
			            info.name = "Safari";
			            const match = userAgent.match(/Version\/([0-9.]+)/);
			            if (match) info.version = match[1];
			          }
			        }
			
			        return info;
			      },
			    },
			    storage: {
			      local: {
			        get: function (keys, callback) {
			          if (typeof _storageGet !== "function")
			            throw new Error("_storageGet not defined");
			
			          const promise = _storageGet(keys);
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.get callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.get error:", error);
			                callback({});
			              });
			            return;
			          }
			
			          return promise;
			        },
			        set: function (items, callback) {
			          if (typeof _storageSet !== "function")
			            throw new Error("_storageSet not defined");
			
			          const promise = _storageSet(items).then((result) => {
			            broadcastStorageChange(items, "local");
			            return result;
			          });
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.set callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.set error:", error);
			                callback();
			              });
			            return;
			          }
			
			          return promise;
			        },
			        remove: function (keys, callback) {
			          if (typeof _storageRemove !== "function")
			            throw new Error("_storageRemove not defined");
			
			          const promise = _storageRemove(keys).then((result) => {
			            const changes = {};
			            const keyList = Array.isArray(keys) ? keys : [keys];
			            keyList.forEach((key) => {
			              changes[key] = { oldValue: undefined, newValue: undefined };
			            });
			            broadcastStorageChange(changes, "local");
			            return result;
			          });
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.remove callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.remove error:", error);
			                callback();
			              });
			            return;
			          }
			
			          return promise;
			        },
			        clear: function (callback) {
			          if (typeof _storageClear !== "function")
			            throw new Error("_storageClear not defined");
			
			          const promise = _storageClear().then((result) => {
			            broadcastStorageChange({}, "local");
			            return result;
			          });
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.clear callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.clear error:", error);
			                callback();
			              });
			            return;
			          }
			
			          return promise;
			        },
			        onChanged: {
			          addListener: (callback) => {
			            storageChangeListeners.add(callback);
			          },
			          removeListener: (callback) => {
			            storageChangeListeners.delete(callback);
			          },
			        },
			      },
			      sync: {
			        get: function (keys, callback) {
			          _warn("chrome.storage.sync polyfill maps to local");
			          return chrome.storage.local.get(keys, callback);
			        },
			        set: function (items, callback) {
			          _warn("chrome.storage.sync polyfill maps to local");
			
			          const promise = chrome.storage.local.set(items).then((result) => {
			            broadcastStorageChange(items, "sync");
			            return result;
			          });
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.sync.set callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.sync.set error:", error);
			                callback();
			              });
			            return;
			          }
			
			          return promise;
			        },
			        remove: function (keys, callback) {
			          _warn("chrome.storage.sync polyfill maps to local");
			
			          const promise = chrome.storage.local.remove(keys).then((result) => {
			            const changes = {};
			            const keyList = Array.isArray(keys) ? keys : [keys];
			            keyList.forEach((key) => {
			              changes[key] = { oldValue: undefined, newValue: undefined };
			            });
			            broadcastStorageChange(changes, "sync");
			            return result;
			          });
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.sync.remove callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.sync.remove error:", error);
			                callback();
			              });
			            return;
			          }
			
			          return promise;
			        },
			        clear: function (callback) {
			          _warn("chrome.storage.sync polyfill maps to local");
			
			          const promise = chrome.storage.local.clear().then((result) => {
			            broadcastStorageChange({}, "sync");
			            return result;
			          });
			
			          if (typeof callback === "function") {
			            promise
			              .then((result) => {
			                try {
			                  callback(result);
			                } catch (e) {
			                  _error("Error in storage.sync.clear callback:", e);
			                }
			              })
			              .catch((error) => {
			                _error("Storage.sync.clear error:", error);
			                callback();
			              });
			            return;
			          }
			
			          return promise;
			        },
			        onChanged: {
			          addListener: (callback) => {
			            storageChangeListeners.add(callback);
			          },
			          removeListener: (callback) => {
			            storageChangeListeners.delete(callback);
			          },
			        },
			      },
			      onChanged: {
			        addListener: (callback) => {
			          storageChangeListeners.add(callback);
			        },
			        removeListener: (callback) => {
			          storageChangeListeners.delete(callback);
			        },
			      },
			      managed: {
			        get: function (keys, callback) {
			          _warn("chrome.storage.managed polyfill is read-only empty.");
			
			          const promise = Promise.resolve({});
			
			          if (typeof callback === "function") {
			            promise.then((result) => {
			              try {
			                callback(result);
			              } catch (e) {
			                _error("Error in storage.managed.get callback:", e);
			              }
			            });
			            return;
			          }
			
			          return promise;
			        },
			      },
			    },
			    cookies: (function () {
			      const cookieChangeListeners = new Set();
			      function broadcastCookieChange(changeInfo) {
			        cookieChangeListeners.forEach((listener) => {
			          try {
			            listener(changeInfo);
			          } catch (e) {
			            _error("Error in cookies.onChanged listener:", e);
			          }
			        });
			      }
			
			      function handlePromiseCallback(promise, callback) {
			        if (typeof callback === "function") {
			          promise
			            .then((result) => callback(result))
			            .catch((error) => {
			              // chrome.runtime.lastError = { message: error.message }; // TODO: Implement lastError
			              _error(error);
			              callback(); // Call with undefined on error
			            });
			          return;
			        }
			        return promise;
			      }
			
			      return {
			        get: function (details, callback) {
			          if (typeof _cookieList !== "function") {
			            return handlePromiseCallback(
			              Promise.reject(new Error("_cookieList not defined")),
			              callback,
			            );
			          }
			          const promise = _cookieList({
			            url: details.url,
			            name: details.name,
			            storeId: details.storeId,
			            partitionKey: details.partitionKey,
			          }).then((cookies) => {
			            if (!cookies || cookies.length === 0) {
			              return null;
			            }
			            // Sort by path length (longest first), then creation time (earliest first, if available)
			            cookies.sort((a, b) => {
			              const pathLenDiff = (b.path || "").length - (a.path || "").length;
			              if (pathLenDiff !== 0) return pathLenDiff;
			              return (a.creationTime || 0) - (b.creationTime || 0);
			            });
			            return cookies[0];
			          });
			          return handlePromiseCallback(promise, callback);
			        },
			
			        getAll: function (details, callback) {
			          if (typeof _cookieList !== "function") {
			            return handlePromiseCallback(
			              Promise.reject(new Error("_cookieList not defined")),
			              callback,
			            );
			          }
			          if (details.partitionKey) {
			            _warn(
			              "cookies.getAll: partitionKey is not fully supported in this environment.",
			            );
			          }
			          const promise = _cookieList(details);
			          return handlePromiseCallback(promise, callback);
			        },
			
			        set: function (details, callback) {
			          const promise = (async () => {
			            if (
			              typeof _cookieSet !== "function" ||
			              typeof _cookieList !== "function"
			            ) {
			              throw new Error("_cookieSet or _cookieList not defined");
			            }
			            if (details.partitionKey) {
			              _warn(
			                "cookies.set: partitionKey is not fully supported in this environment.",
			              );
			            }
			
			            const getDetails = {
			              url: details.url,
			              name: details.name,
			              storeId: details.storeId,
			            };
			            const oldCookies = await _cookieList(getDetails);
			            const oldCookie = oldCookies && oldCookies[0];
			
			            if (oldCookie) {
			              broadcastCookieChange({
			                cause: "overwrite",
			                cookie: oldCookie,
			                removed: true,
			              });
			            }
			
			            await _cookieSet(details);
			            const newCookies = await _cookieList(getDetails);
			            const newCookie = newCookies && newCookies[0];
			
			            if (newCookie) {
			              broadcastCookieChange({
			                cause: "explicit",
			                cookie: newCookie,
			                removed: false,
			              });
			            }
			            return newCookie || null;
			          })();
			          return handlePromiseCallback(promise, callback);
			        },
			
			        remove: function (details, callback) {
			          const promise = (async () => {
			            if (
			              typeof _cookieDelete !== "function" ||
			              typeof _cookieList !== "function"
			            ) {
			              throw new Error("_cookieDelete or _cookieList not defined");
			            }
			            const oldCookies = await _cookieList(details);
			            const oldCookie = oldCookies && oldCookies[0];
			
			            if (!oldCookie) return null; // Nothing to remove
			
			            await _cookieDelete(details);
			
			            broadcastCookieChange({
			              cause: "explicit",
			              cookie: oldCookie,
			              removed: true,
			            });
			
			            return {
			              url: details.url,
			              name: details.name,
			              storeId: details.storeId || "0",
			              partitionKey: details.partitionKey,
			            };
			          })();
			          return handlePromiseCallback(promise, callback);
			        },
			
			        getAllCookieStores: function (callback) {
			          const promise = Promise.resolve([
			            { id: "0", tabIds: [1] }, // Mock store for the current context
			          ]);
			          return handlePromiseCallback(promise, callback);
			        },
			
			        getPartitionKey: function (details, callback) {
			          _warn(
			            "chrome.cookies.getPartitionKey is not supported in this environment.",
			          );
			          const promise = Promise.resolve({ partitionKey: {} }); // Return empty partition key
			          return handlePromiseCallback(promise, callback);
			        },
			
			        onChanged: {
			          addListener: (callback) => {
			            if (typeof callback === "function") {
			              cookieChangeListeners.add(callback);
			            }
			          },
			          removeListener: (callback) => {
			            cookieChangeListeners.delete(callback);
			          },
			        },
			      };
			    })(),
			    tabs: {
			      query: async (queryInfo) => {
			        _warn("chrome.tabs.query polyfill only returns current tab info.");
			        const dummyId = Math.floor(Math.random() * 1000) + 1;
			        return [
			          {
			            id: dummyId,
			            url: CURRENT_LOCATION,
			            active: true,
			            windowId: 1,
			            status: "complete",
			          },
			        ];
			      },
			      create: async ({ url, active = true }) => {
			        _log(`[Polyfill tabs.create] URL: ${url}`);
			        if (typeof _openTab !== "function")
			          throw new Error("_openTab not defined");
			        _openTab(url, active);
			        const dummyId = Math.floor(Math.random() * 1000) + 1001;
			        return Promise.resolve({
			          id: dummyId,
			          url: url,
			          active,
			          windowId: 1,
			        });
			      },
			      sendMessage: async (tabId, message) => {
			        _warn(
			          `chrome.tabs.sendMessage polyfill (to tab ${tabId}) redirects to runtime.sendMessage (current context).`,
			        );
			        return chrome.runtime.sendMessage(message);
			      },
			      onActivated: createNoopListeners(),
			      onUpdated: createNoopListeners(),
			      onRemoved: createNoopListeners(),
			      onReplaced: createNoopListeners(),
			      onCreated: createNoopListeners(),
			      onMoved: createNoopListeners(),
			      onDetached: createNoopListeners(),
			      onAttached: createNoopListeners(),
			    },
			    windows: {
			      onFocusChanged: createNoopListeners(),
			      onCreated: createNoopListeners(),
			      onRemoved: createNoopListeners(),
			      onFocused: createNoopListeners(),
			      onFocus: createNoopListeners(),
			      onBlur: createNoopListeners(),
			      onFocused: createNoopListeners(),
			    },
			    notifications: {
			      create: async (notificationId, options) => {
			        try {
			          let id = notificationId;
			          let notificationOptions = options;
			
			          if (typeof notificationId === "object" && notificationId !== null) {
			            notificationOptions = notificationId;
			            id = "notification_" + Math.random().toString(36).substring(2, 15);
			          } else if (typeof notificationId === "string" && options) {
			            id = notificationId;
			            notificationOptions = options;
			          } else {
			            throw new Error("Invalid parameters for notifications.create");
			          }
			
			          if (!notificationOptions || typeof notificationOptions !== "object") {
			            throw new Error("Notification options must be an object");
			          }
			
			          const {
			            title,
			            message,
			            iconUrl,
			            type = "basic",
			          } = notificationOptions;
			
			          if (!title || !message) {
			            throw new Error("Notification must have title and message");
			          }
			
			          if ("Notification" in window) {
			            if (Notification.permission === "granted") {
			              const notification = new Notification(title, {
			                body: message,
			                icon: iconUrl,
			                tag: id,
			              });
			
			              _log(`[Notifications] Created notification: ${id}`);
			              return id;
			            } else if (Notification.permission === "default") {
			              const permission = await Notification.requestPermission();
			              if (permission === "granted") {
			                const notification = new Notification(title, {
			                  body: message,
			                  icon: iconUrl,
			                  tag: id,
			                });
			                _log(
			                  `[Notifications] Created notification after permission: ${id}`,
			                );
			                return id;
			              } else {
			                _warn("[Notifications] Permission denied for notifications");
			                return id;
			              }
			            } else {
			              _warn("[Notifications] Notifications are blocked");
			              return id;
			            }
			          } else {
			            _warn(
			              "[Notifications] Native notifications not supported, using console fallback",
			            );
			            _log(`[Notification] ${title}: ${message}`);
			            return id;
			          }
			        } catch (error) {
			          _error("[Notifications] Error creating notification:", error.message);
			          throw error;
			        }
			      },
			      clear: async (notificationId) => {
			        _log(`[Notifications] Clear notification: ${notificationId}`);
			        // For native notifications, there's no direct way to clear by ID
			        // This is a limitation of the Web Notifications API
			        return true;
			      },
			      getAll: async () => {
			        _warn("[Notifications] getAll not fully supported in polyfill");
			        return {};
			      },
			      getPermissionLevel: async () => {
			        if ("Notification" in window) {
			          const permission = Notification.permission;
			          return { level: permission === "granted" ? "granted" : "denied" };
			        }
			        return { level: "denied" };
			      },
			    },
			    contextMenus: {
			      create: (createProperties, callback) => {
			        try {
			          if (!createProperties || typeof createProperties !== "object") {
			            throw new Error("Context menu create properties must be an object");
			          }
			
			          const { id, title, contexts = ["page"], onclick } = createProperties;
			          const menuId =
			            id || `menu_${Math.random().toString(36).substring(2, 15)}`;
			
			          if (!title || typeof title !== "string") {
			            throw new Error("Context menu must have a title");
			          }
			
			          // Store menu items for potential use
			          if (!window._polyfillContextMenus) {
			            window._polyfillContextMenus = new Map();
			          }
			
			          window._polyfillContextMenus.set(menuId, {
			            id: menuId,
			            title,
			            contexts,
			            onclick,
			            enabled: createProperties.enabled !== false,
			          });
			
			          _log(
			            `[ContextMenus] Created context menu item: ${title} (${menuId})`,
			          );
			
			          // Try to register a menu command as fallback
			          if (typeof _registerMenuCommand === "function") {
			            try {
			              _registerMenuCommand(
			                title,
			                onclick ||
			                  (() => {
			                    _log(`Context menu clicked: ${title}`);
			                  }),
			              );
			            } catch (e) {
			              _warn(
			                "[ContextMenus] Failed to register as menu command:",
			                e.message,
			              );
			            }
			          }
			
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			
			          return menuId;
			        } catch (error) {
			          _error("[ContextMenus] Error creating context menu:", error.message);
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			          throw error;
			        }
			      },
			      update: (id, updateProperties, callback) => {
			        try {
			          if (
			            !window._polyfillContextMenus ||
			            !window._polyfillContextMenus.has(id)
			          ) {
			            throw new Error(`Context menu item not found: ${id}`);
			          }
			
			          const menuItem = window._polyfillContextMenus.get(id);
			          Object.assign(menuItem, updateProperties);
			
			          _log(`[ContextMenus] Updated context menu item: ${id}`);
			
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			        } catch (error) {
			          _error("[ContextMenus] Error updating context menu:", error.message);
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			        }
			      },
			      remove: (menuItemId, callback) => {
			        try {
			          if (
			            window._polyfillContextMenus &&
			            window._polyfillContextMenus.has(menuItemId)
			          ) {
			            window._polyfillContextMenus.delete(menuItemId);
			            _log(`[ContextMenus] Removed context menu item: ${menuItemId}`);
			          } else {
			            _warn(
			              `[ContextMenus] Context menu item not found for removal: ${menuItemId}`,
			            );
			          }
			
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			        } catch (error) {
			          _error("[ContextMenus] Error removing context menu:", error.message);
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			        }
			      },
			      removeAll: (callback) => {
			        try {
			          if (window._polyfillContextMenus) {
			            const count = window._polyfillContextMenus.size;
			            window._polyfillContextMenus.clear();
			            _log(`[ContextMenus] Removed all ${count} context menu items`);
			          }
			
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			        } catch (error) {
			          _error(
			            "[ContextMenus] Error removing all context menus:",
			            error.message,
			          );
			          if (callback && typeof callback === "function") {
			            setTimeout(() => callback(), 0);
			          }
			        }
			      },
			      onClicked: {
			        addListener: (callback) => {
			          if (!window._polyfillContextMenuListeners) {
			            window._polyfillContextMenuListeners = new Set();
			          }
			          window._polyfillContextMenuListeners.add(callback);
			          _log("[ContextMenus] Added click listener");
			        },
			        removeListener: (callback) => {
			          if (window._polyfillContextMenuListeners) {
			            window._polyfillContextMenuListeners.delete(callback);
			            _log("[ContextMenus] Removed click listener");
			          }
			        },
			      },
			    },
			  };
			
			  const tc = (fn) => {
			    try {
			      fn();
			    } catch (e) {}
			  };
			  const loggingProxyHandler = (_key) => ({
			    get(target, key, receiver) {
			      tc(() => _log(`[${contextType}] [CHROME - ${_key}] Getting ${key}`));
			      return Reflect.get(target, key, receiver);
			    },
			    set(target, key, value, receiver) {
			      tc(() =>
			        _log(`[${contextType}] [CHROME - ${_key}] Setting ${key} to ${value}`),
			      );
			      return Reflect.set(target, key, value, receiver);
			    },
			    has(target, key) {
			      tc(() =>
			        _log(`[${contextType}] [CHROME - ${_key}] Checking if ${key} exists`),
			      );
			      return Reflect.has(target, key);
			    },
			  });
			  chrome = Object.fromEntries(
			    Object.entries(chrome).map(([key, value]) => [
			      key,
			      new Proxy(value, loggingProxyHandler(key)),
			    ]),
			  );
			
			  // Alias browser to chrome for common Firefox pattern
			  const browser = new Proxy(chrome, loggingProxyHandler);
			
			  const oldGlobalThis = globalThis;
			  const oldWindow = window;
			  const oldSelf = self;
			  const oldGlobal = globalThis;
			  const __globalsStorage = {};
			
			  const TO_MODIFY = [oldGlobalThis, oldWindow, oldSelf, oldGlobal];
			  const set = (k, v) => {
			    __globalsStorage[k] = v;
			    TO_MODIFY.forEach((target) => {
			      target[k] = v;
			    });
			  };
			  const proxyHandler = {
			    get(target, key, receiver) {
			      const fns = [
			        () => __globalsStorage[key],
			        () => Reflect.get(target, key, target),
			        () => target[key],
			      ];
			      const out = fns
			        .map((f) => {
			          try {
			            let out = f();
			            return out;
			          } catch (e) {
			            return undefined;
			          }
			        })
			        .find((f) => f !== undefined);
			      if (typeof out === "function") {
			        return out.bind(target);
			      }
			      return out;
			    },
			    set(target, key, value, receiver) {
			      try {
			        tc(() => _log(`[${contextType}] Setting ${key} to ${value}`));
			        set(key, value);
			        return Reflect.set(target, key, value, receiver);
			      } catch (e) {
			        _error("Error setting", key, value, e);
			        try {
			          target[key] = value;
			          return true;
			        } catch (e) {
			          _error("Error setting", key, value, e);
			        }
			        return false;
			      }
			    },
			    has(target, key) {
			      try {
			        return key in __globalsStorage || key in target;
			      } catch (e) {
			        _error("Error has", key, e);
			        try {
			          return key in __globalsStorage || key in target;
			        } catch (e) {
			          _error("Error has", key, e);
			        }
			        return false;
			      }
			    },
			    getOwnPropertyDescriptor(target, key) {
			      try {
			        if (key in __globalsStorage) {
			          return {
			            configurable: true,
			            enumerable: true,
			            writable: true,
			            value: __globalsStorage[key],
			          };
			        }
			        // fall back to the real globalThis
			        const desc = Reflect.getOwnPropertyDescriptor(target, key);
			        // ensure it's configurable so the with‑scope binding logic can override it
			        if (desc && !desc.configurable) {
			          desc.configurable = true;
			        }
			        return desc;
			      } catch (e) {
			        _error("Error getOwnPropertyDescriptor", key, e);
			        return {
			          configurable: true,
			          enumerable: true,
			          writable: true,
			          value: undefined,
			        };
			      }
			    },
			
			    defineProperty(target, key, descriptor) {
			      try {
			        // Normalize descriptor to avoid mixed accessor & data attributes
			        const hasAccessor = "get" in descriptor || "set" in descriptor;
			
			        if (hasAccessor) {
			          // Build a clean descriptor without value/writable when accessors present
			          const normalized = {
			            configurable:
			              "configurable" in descriptor ? descriptor.configurable : true,
			            enumerable:
			              "enumerable" in descriptor ? descriptor.enumerable : false,
			          };
			          if ("get" in descriptor) normalized.get = descriptor.get;
			          if ("set" in descriptor) normalized.set = descriptor.set;
			
			          // Store accessor references for inspection but avoid breaking invariants
			          set(key, {
			            get: descriptor.get,
			            set: descriptor.set,
			          });
			
			          return Reflect.defineProperty(target, key, normalized);
			        }
			
			        // Data descriptor path
			        set(key, descriptor.value);
			        return Reflect.defineProperty(target, key, descriptor);
			      } catch (e) {
			        _error("Error defineProperty", key, descriptor, e);
			        return false;
			      }
			    },
			  };
			
			  // Create proxies once proxyHandler is defined
			  const proxyWindow = new Proxy(oldWindow, proxyHandler);
			  const proxyGlobalThis = new Proxy(oldGlobalThis, proxyHandler);
			  const proxyGlobal = new Proxy(oldGlobal, proxyHandler);
			  const proxySelf = new Proxy(oldSelf, proxyHandler);
			
			  // Seed storage with core globals so lookups succeed inside `with` blocks
			  Object.assign(__globalsStorage, {
			    chrome,
			    browser,
			    window: proxyWindow,
			    globalThis: proxyGlobalThis,
			    global: proxyGlobal,
			    self: proxySelf,
			    document: oldWindow.document,
			  });
			
			  const __globals = {
			    chrome,
			    browser,
			    window: proxyWindow,
			    globalThis: proxyGlobalThis,
			    global: proxyGlobal,
			    self: proxySelf,
			    __globals: __globalsStorage,
			  };
			
			  __globals.contextId = contextId;
			  __globals.contextType = contextType;
			  __globals.module = undefined;
			  __globals.amd = undefined;
			  __globals.define = undefined;
			  __globals.importScripts = (...args) => {
			    _log("importScripts", args);
			  };
			
			  return __globals;
			}
			
			
			if (typeof window !== 'undefined') {
			    window.buildPolyfill = buildPolyfill;
			}
			
  // #endregion
// #endregion
    // #endregion
   // #region Background Script Environment
	
	
   // #endregion
    // #region Orchestration Logic
	// Other globals currently defined at this spot: SCRIPT_NAME, _log, _warn, _error
	const INJECTED_MANIFEST = {"manifest_version":3,"name":"NFSU2 Blackbox","version":"1.2.0","description":"Records every car feed message as raw CSV for tuning analysis.","permissions":[],"optional_permissions":[],"content_scripts":[{"matches":["*://nfsu2.xyz/*","*://*.nfsu2.xyz/*"],"js":["feed.js","csv.js","blackbox.js","panel.js"],"css":["blackbox.css"],"run_at":"document_idle"}],"options_ui":{},"browser_action":{},"page_action":{},"action":{},"icons":{},"web_accessible_resources":[{"resources":["analyzer.html"],"matches":["*://nfsu2.xyz/*","*://*.nfsu2.xyz/*"]}],"background":{},"_id":"nfsu2-blackbox"};
	const CONTENT_SCRIPT_CONFIGS_FOR_MATCHING = [
	  {
	    "matches": [
	      "*://nfsu2.xyz/*",
	      "*://*.nfsu2.xyz/*"
	    ]
	  }
	];
	const OPTIONS_PAGE_PATH = null;
	const POPUP_PAGE_PATH = null;
	const EXTENSION_ICON = null;
	const extensionCssData = {    "blackbox.css": "#nfsu2-blackbox {\n  position: fixed;\n  top: 12px;\n  right: 12px;\n  bottom: auto;\n  left: auto;\n  margin: 0;\n  z-index: 2147483646;\n  width: 296px; /* fits \"CSV (last)\" beside Record and View */\n  padding: 9px 11px 10px;\n  box-sizing: border-box;\n  border-radius: 10px;\n  background: rgba(8, 10, 14, 0.82);\n  border: 1px solid rgba(148, 163, 184, 0.18);\n  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);\n  backdrop-filter: blur(6px);\n  color: #e5e7eb;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;\n  font-size: 11px;\n  user-select: none;\n}\n\n#nfsu2-blackbox .bx-head {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 10px;\n  letter-spacing: 0.08em;\n  color: #94a3b8;\n  margin-bottom: 7px;\n  cursor: move;\n  user-select: none;\n  touch-action: none;\n}\n\n#nfsu2-blackbox .bx-min-btn {\n  margin-left: auto;\n  padding: 0 6px;\n  border: 0;\n  background: none;\n  color: inherit;\n  font: inherit;\n  cursor: pointer;\n}\n\n#nfsu2-blackbox.bx-min > :not(.bx-head) {\n  display: none !important;\n}\n\n#nfsu2-blackbox .bx-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  background: #475569;\n}\n\n#nfsu2-blackbox.bx-live .bx-dot {\n  background: #ef4444;\n  box-shadow: 0 0 8px rgba(239, 68, 68, 0.8);\n}\n\n#nfsu2-blackbox.bx-live .bx-head { color: #fca5a5; }\n\n#nfsu2-blackbox .bx-row {\n  display: flex;\n  gap: 6px;\n  align-items: center;\n}\n\n#nfsu2-blackbox button {\n  flex: 1;\n  padding: 5px 8px;\n  border-radius: 6px;\n  border: 1px solid rgba(148, 163, 184, 0.28);\n  background: rgba(30, 41, 59, 0.75);\n  color: #e2e8f0;\n  font: inherit;\n  font-size: 11px;\n  cursor: pointer;\n}\n\n#nfsu2-blackbox button:hover { background: rgba(51, 65, 85, 0.9); }\n#nfsu2-blackbox button:disabled { opacity: 0.4; cursor: default; }\n\n/* Never show a focus ring: these controls stay out of the keyboard. */\n#nfsu2-blackbox button:focus,\n#nfsu2-blackbox input:focus { outline: none; }\n\n#nfsu2-blackbox button.bx-rec { border-color: rgba(239, 68, 68, 0.55); color: #fecaca; }\n#nfsu2-blackbox.bx-live button.bx-rec { background: rgba(127, 29, 29, 0.7); }\n\n#nfsu2-blackbox .bx-auto {\n  display: flex;\n  align-items: center;\n  gap: 5px;\n  margin-top: 7px;\n  color: #94a3b8;\n  font-size: 10px;\n  cursor: pointer;\n}\n\n#nfsu2-blackbox .bx-auto input { margin: 0; accent-color: #38bdf8; }\n\n#nfsu2-blackbox .bx-stats {\n  margin-top: 7px;\n  color: #cbd5e1;\n  font-variant-numeric: tabular-nums;\n}\n\n#nfsu2-blackbox .bx-car {\n  margin-top: 3px;\n  color: #64748b;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n#nfsu2-blackbox .bx-hint {\n  margin-top: 6px;\n  color: #475569;\n  font-size: 9px;\n  line-height: 1.4;\n}\n\n/* --- analyzer preview ---------------------------------------------------- */\n/* The bundled analyzer page in a window over the game: movable by its bar,\n   resizable by the corner grip, never a full screen veil. One\n   z-index below the panel, so the panel stays usable on top. */\n\n#nfsu2-blackbox-view {\n  position: fixed;\n  top: 64px;\n  left: 64px;\n  right: auto;\n  bottom: auto;\n  width: 900px;\n  height: 640px;\n  min-width: 360px;\n  min-height: 220px;\n  z-index: 2147483645;\n  display: flex;\n  flex-direction: column;\n  overflow: hidden;\n  border-radius: 10px;\n  border: 1px solid rgba(148, 163, 184, 0.28);\n  background: #141517;\n  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.55);\n  color: #e5e7eb;\n  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;\n  font-size: 11px;\n}\n\n#nfsu2-blackbox-view .bxv-bar {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 7px 10px;\n  border-bottom: 1px solid rgba(148, 163, 184, 0.2);\n  user-select: none;\n  touch-action: none;\n  cursor: move;\n}\n\n#nfsu2-blackbox-view .bxv-title {\n  font-size: 10px;\n  letter-spacing: 0.08em;\n  color: #94a3b8;\n}\n\n#nfsu2-blackbox-view .bxv-file {\n  color: #cbd5e1;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n#nfsu2-blackbox-view .bxv-note {\n  margin-left: auto;\n  color: #64748b;\n  white-space: nowrap;\n}\n\n#nfsu2-blackbox-view .bxv-close {\n  flex: none;\n  padding: 4px 12px;\n  border-radius: 6px;\n  border: 1px solid rgba(148, 163, 184, 0.28);\n  background: rgba(30, 41, 59, 0.75);\n  color: #e2e8f0;\n  font: inherit;\n  cursor: pointer;\n}\n\n#nfsu2-blackbox-view .bxv-close:hover { background: rgba(51, 65, 85, 0.9); }\n#nfsu2-blackbox-view .bxv-close:focus { outline: none; }\n\n#nfsu2-blackbox-view .bxv-grip {\n  position: absolute;\n  right: 0;\n  bottom: 0;\n  width: 18px;\n  height: 18px;\n  z-index: 2;\n  cursor: nwse-resize;\n  touch-action: none;\n  background: linear-gradient(135deg, transparent 0 62%, rgba(148, 163, 184, 0.45) 62% 72%, transparent 72%);\n}\n\n#nfsu2-blackbox-view .bxv-frame {\n  flex: 1;\n  width: 100%;\n  min-height: 0;\n  border: 0;\n  background: #141517;\n  display: block;\n}"};
	
	const LOCALE_KEYS = {};
	const USED_LOCALE = "en";
	const CURRENT_LOCATION = window.location.href;
	
	const convertMatchPatternToRegExp = function convertMatchPatternToRegExp(pattern) {
	  if (pattern === "<all_urls>") {
	    return new RegExp(".*");
	  }
	  try {
	    const singleEscapedPattern = convertMatchPatternToRegExpString(
	      pattern
	    ).replace(/\\\\/g, "\\");
	    return new RegExp(singleEscapedPattern);
	  } catch (error) {
	    debug(
	      "Error converting match pattern to RegExp: %s, Error: %s",
	      pattern,
	      error.message
	    );
	    return new RegExp("$."); // Matches nothing on error
	  }
	};
	const convertMatchPatternToRegExpString = function convertMatchPatternToRegExpString(pattern) {
	  function escapeRegex(s) {
	    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\\\$&");
	  }
	
	  if (typeof pattern !== "string" || !pattern) {
	    return "$."; // Matches nothing
	  }
	
	  const schemeMatch = pattern.match(/^(\*|https?|file|ftp):\/\//);
	  if (!schemeMatch) return "$."; // Invalid pattern
	  const scheme = schemeMatch[1];
	  pattern = pattern.substring(schemeMatch[0].length);
	  const schemeRegex = scheme === "*" ? "https?|file|ftp" : scheme;
	
	  const hostMatch = pattern.match(/^([^\/]+)/);
	  if (!hostMatch) return "$."; // Invalid pattern
	  const host = hostMatch[1];
	  pattern = pattern.substring(host.length); // Remainder is path
	
	  let hostRegex;
	  if (host === "*") {
	    hostRegex = "[^/]+"; // Matches any sequence of non-slash characters
	  } else if (host.startsWith("*.")) {
	    // Match any subdomain or the main domain
	    hostRegex = "(?:[^\\/]+\\.)?" + escapeRegex(host.substring(2));
	  } else {
	    hostRegex = escapeRegex(host); // Exact host match
	  }
	
	  let pathRegex = pattern;
	  if (!pathRegex.startsWith("/")) {
	    pathRegex = "/" + pathRegex; // Ensure path starts with /
	  }
	  // Convert glob (*) to regex (.*) and escape other special chars
	  pathRegex = pathRegex.split("*").map(escapeRegex).join(".*");
	
	  // Ensure the pattern covers the entire path segment correctly
	  if (pathRegex === "/.*") {
	    // Equivalent to /* in manifest, matches the root and anything after
	    pathRegex = "(?:/.*)?";
	  } else {
	    // Match the specific path and optionally query/hash or end of string
	    pathRegex = pathRegex + "(?:[?#]|$)";
	  }
	
	  // Combine and return the pattern string
	  // Needs double escaping for direct embedding in generated JS strings
	  const finalRegexString = `^${schemeRegex}:\\/\\/${hostRegex}${pathRegex}`;
	  return finalRegexString;
	};
	const ALL_PERMISSIONS = [
	  ...(INJECTED_MANIFEST.permissions || []),
	  ...(INJECTED_MANIFEST.optional_permissions || []),
	  ...(INJECTED_MANIFEST.host_permissions || []),
	  ...(INJECTED_MANIFEST.content_scripts
	    ?.map((cs) => cs.matches || [])
	    ?.flat() || []),
	];
	
	const isOrigin = (perm) => {
	  if (
	    perm.startsWith("*://") ||
	    perm.startsWith("http://") ||
	    perm.startsWith("https://")
	  ) {
	    return true;
	  }
	  return false;
	};
	const ORIGIN_PERMISSIONS = ALL_PERMISSIONS.filter(isOrigin);
	const EXTENSION_PERMISSIONS = ALL_PERMISSIONS.filter((perm) => !isOrigin(perm));
	
	function _testBlobCSP() {
	  try {
	    const code = `console.log("Blob CSP test");`;
	    const blob = new Blob([code], { type: "application/javascript" });
	    const blobUrl = URL.createObjectURL(blob);
	
	    const script = document.createElement("script");
	    script.src = blobUrl;
	
	    let blocked = false;
	    script.onerror = () => {
	      blocked = true;
	    };
	
	    document.head.appendChild(script);
	
	    return new Promise((resolve) => {
	      setTimeout(() => {
	        resolve(!blocked);
	        document.head.removeChild(script);
	        URL.revokeObjectURL(blobUrl);
	      }, 100);
	    });
	  } catch (e) {
	    return Promise.resolve(false);
	  }
	}
	
	let CAN_USE_BLOB_CSP = false;
	
	const waitForDOMEnd = () => {
	  if (document.readyState === "loading") {
	    return new Promise((resolve) =>
	      document.addEventListener("DOMContentLoaded", resolve, { once: true })
	    );
	  }
	  return Promise.resolve();
	};
	
	waitForDOMEnd().then(() => {
	  _testBlobCSP().then((result) => {
	    CAN_USE_BLOB_CSP = result;
	  });
	});
	
	function _base64ToBlob(base64, mimeType = "application/octet-stream") {
	  const binary = atob(base64);
	  const len = binary.length;
	  const bytes = new Uint8Array(len);
	  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
	  return new Blob([bytes], { type: mimeType });
	}
	
	function _getMimeTypeFromPath(p) {
	  const ext = (p.split(".").pop() || "").toLowerCase();
	  const map = {
	    html: "text/html",
	    htm: "text/html",
	    js: "text/javascript",
	    css: "text/css",
	    json: "application/json",
	    png: "image/png",
	    jpg: "image/jpeg",
	    jpeg: "image/jpeg",
	    gif: "image/gif",
	    svg: "image/svg+xml",
	    webp: "image/webp",
	    ico: "image/x-icon",
	    woff: "font/woff",
	    woff2: "font/woff2",
	    ttf: "font/ttf",
	    otf: "font/otf",
	    eot: "application/vnd.ms-fontobject",
	  };
	  return map[ext] || "application/octet-stream";
	}
	
	function _isTextAsset(ext) {
	  return ["html", "htm", "js", "css", "json", "svg", "txt", "xml"].includes(
	    ext
	  );
	}
	
	function _createAssetUrl(path = "") {
	  if (path.startsWith("/")) path = path.slice(1);
	  const assetData = EXTENSION_ASSETS_MAP[path];
	  if (typeof assetData === "undefined") {
	    _warn("[runtime.getURL] Asset not found for", path);
	    return path;
	  }
	
	  const mime = _getMimeTypeFromPath(path);
	  const ext = (path.split(".").pop() || "").toLowerCase();
	
	  if (CAN_USE_BLOB_CSP) {
	    let blob;
	    if (_isTextAsset(ext)) {
	      blob = new Blob([assetData], { type: mime });
	    } else {
	      blob = _base64ToBlob(assetData, mime);
	    }
	
	    return URL.createObjectURL(blob);
	  } else {
	    if (_isTextAsset(ext)) {
	      return `data:${mime};base64,${btoa(assetData)}`;
	    } else {
	      return `data:${mime};base64,${assetData}`;
	    }
	  }
	}
	
	function _matchGlobPattern(pattern, path) {
	  if (!pattern || !path) return false;
	
	  pattern = pattern.replace(/\\/g, "/");
	  path = path.replace(/\\/g, "/");
	
	  if (pattern === path) return true;
	
	  let regexPattern = pattern
	    .replace(/[.+?^${}()|[\]\\]/g, "\\$&") // Escape regex chars
	    .replace(/\*\*/g, "__DOUBLESTAR__") // Temporarily replace **
	    .replace(/\*/g, "[^/]*") // * matches any chars except /
	    .replace(/__DOUBLESTAR__/g, ".*"); // ** matches any chars including /
	
	  regexPattern = "^" + regexPattern + "$";
	
	  try {
	    const regex = new RegExp(regexPattern);
	    return regex.test(path);
	  } catch (e) {
	    _error(`Invalid glob pattern: ${pattern}`, e);
	    return false;
	  }
	}
	
	function _isWebAccessibleResource(resourcePath, webAccessibleResources) {
	  if (
	    !Array.isArray(webAccessibleResources) ||
	    webAccessibleResources.length === 0
	  ) {
	    return false;
	  }
	
	  // Normalize the resource path
	  const normalizedPath = resourcePath.replace(/\\/g, "/").replace(/^\/+/, "");
	
	  for (const webAccessibleResource of webAccessibleResources) {
	    let patterns = [];
	
	    // Handle both manifest v2 and v3 formats
	    if (typeof webAccessibleResource === "string") {
	      // Manifest v2 format: array of strings
	      patterns = [webAccessibleResource];
	    } else if (
	      webAccessibleResource &&
	      Array.isArray(webAccessibleResource.resources)
	    ) {
	      // Manifest v3 format: objects with resources array
	      patterns = webAccessibleResource.resources;
	    }
	
	    // Check if the path matches any pattern
	    for (const pattern of patterns) {
	      if (_matchGlobPattern(pattern, normalizedPath)) {
	        return true;
	      }
	    }
	  }
	
	  return false;
	}
	
	window._matchGlobPattern = _matchGlobPattern;
	window._isWebAccessibleResource = _isWebAccessibleResource;
	
	// This function contains all the CSS injection and JS execution,
	// ordered by run_at timing internally using await.
	
  // #region Script Execution Logic
		async function executeAllScripts(globalThis, extensionCssData) {
		  const {chrome, browser, global, window, self} = globalThis;
		  const scriptName = "NFSU2 Blackbox";
		  _log(`Starting execution phases...`);
		
  // #region Document Start
			  if (typeof document !== 'undefined') {
			    _log(`Executing document-start phase...`);
			    
			    const scriptPaths = [];
			   _log(`  Executing JS (start): ${scriptPaths}`);
			
			   try {
			       // Keep variables from being redeclared for global scope, but also make them apply to global scope. (Theoretically)
			      with (globalThis){;
			
			;}
			   } catch(e) { _error(`  Error executing scripts ${scriptPaths}`, e); }
			  
			  } else {
			      _log(`Skipping document-start phase (no document).`);
			  }
			
			  
  // #endregion
  // #region Wait for Document End DOMContentLoaded ---
			  if (typeof document !== 'undefined' && document.readyState === 'loading') {
			    _log(`Waiting for DOMContentLoaded...`);
			    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
			    _log(`DOMContentLoaded fired.`);
			  } else if (typeof document !== 'undefined') {
			    _log(`DOMContentLoaded already passed or not applicable.`);
			  }
			  
			
  // #endregion
  // #region Document End
			   if (typeof document !== 'undefined') {
			    _log(`Executing document-end phase...`);
			    
			    const scriptPaths = [];
			   _log(`  Executing JS (end): ${scriptPaths}`);
			
			   try {
			       // Keep variables from being redeclared for global scope, but also make them apply to global scope. (Theoretically)
			      with (globalThis){;
			
			;}
			   } catch(e) { _error(`  Error executing scripts ${scriptPaths}`, e); }
			  
			  } else {
			      _log(`Skipping document-end phase (no document).`);
			  }
			
			  
  // #endregion
  // #region Wait for Document Idle
			  _log(`Waiting for document idle state...`);
			  if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
			      await new Promise(resolve => window.requestIdleCallback(resolve, { timeout: 2000 })); // 2-second timeout fallback
			      _log(`requestIdleCallback fired or timed out.`);
			  } else {
			      // Fallback: wait a short period after DOMContentLoaded/current execution if requestIdleCallback is unavailable
			      await new Promise(resolve => setTimeout(resolve, 50));
			      _log(`Idle fallback timer completed.`);
			  }
			  
			
  // #endregion
  // #region Document Idle
			   if (typeof document !== 'undefined') {
			    _log(`Executing document-idle phase...`);
			    
			        const cssKey_0 = "blackbox.css";
			    try {
			      if (extensionCssData[cssKey_0]) {
			        _log(`  Injecting CSS (idle): ${cssKey_0}`);
			        const style = document.createElement('style');
			        style.textContent = extensionCssData[cssKey_0];
			        (document.head || document.documentElement).appendChild(style);
			      } else { console.warn(`  CSS not found (idle): ${cssKey_0}`); }
			    } catch(e) { _error(`  Failed injecting CSS (${cssKey_0}) in phase idle`, e, extensionCssData); }
			  
			    const scriptPaths = ["feed.js","csv.js","blackbox.js","panel.js"];
			   _log(`  Executing JS (idle): ${scriptPaths}`);
			
			   try {
			       // Keep variables from being redeclared for global scope, but also make them apply to global scope. (Theoretically)
			      with (globalThis){;
			// START: feed.js
			// Turns the game page's read-only car feed on and relays its messages to the
			// extension's own scripts through a DOM event. Nothing else on the page is
			// read or changed.
			(() => {
			  'use strict';
			
			  const FEED_EVENT = 'nfsu2-feed';
			  const FEED_MESSAGE_KINDS = ['feed-ready', 'car', 'car-info', 'music'];
			  const RETRY_INTERVAL_MS = 2000;
			
			  let feedReady = false;
			
			  function requestCarFeed() {
			    try {
			      window.postMessage({ nfsu2: 'car-on' }, location.origin);
			    } catch (_) {
			      // The page may be sandboxed; the retry timer tries again.
			    }
			  }
			
			  // The page answers on the same origin. Only its feed messages are relayed.
			  window.addEventListener('message', (event) => {
			    if (event.origin !== location.origin) return;
			
			    const message = event.data;
			    if (!message || typeof message !== 'object') return;
			    if (!FEED_MESSAGE_KINDS.includes(message.nfsu2)) return;
			
			    if (message.nfsu2 === 'feed-ready') {
			      feedReady = Array.isArray(message.feeds) && message.feeds.includes('car');
			    }
			
			    window.dispatchEvent(new CustomEvent(FEED_EVENT, { detail: message }));
			  });
			
			  // Ask until the page has a game loaded and confirms the car feed is live.
			  requestCarFeed();
			  const retryTimer = setInterval(() => {
			    if (feedReady) {
			      clearInterval(retryTimer);
			      return;
			    }
			    requestCarFeed();
			  }, RETRY_INTERVAL_MS);
			
			  // Shared with blackbox.js, which listens for the relayed messages.
			  window.NFSU2Feed = { eventName: FEED_EVENT };
			})();
			// END: feed.js
			
			// START: csv.js
			// Flattens a feed message into plain CSV cells: no derived values, no comment
			// lines, no quoting. Nested objects become dotted names and arrays become
			// dotted indexes, so `wheels.spin[2]` is the column `wheels.spin.2`.
			(() => {
			  'use strict';
			
			  function flattenInto(value, prefix, out) {
			    if (Array.isArray(value)) {
			      value.forEach((item, index) => {
			        flattenInto(item, joinKey(prefix, index), out);
			      });
			    } else if (value && typeof value === 'object') {
			      Object.keys(value).forEach((key) => {
			        flattenInto(value[key], joinKey(prefix, key), out);
			      });
			    } else {
			      out[prefix] = value;
			    }
			    return out;
			  }
			
			  function joinKey(prefix, key) {
			    return prefix ? prefix + '.' + key : String(key);
			  }
			
			  function cellText(value) {
			    if (value === undefined || value === null) return '';
			    if (typeof value === 'boolean') return value ? 'true' : 'false';
			    return String(value);
			  }
			
			  // A key is kept when it is a listed car field or a child of one, so
			  // `wheels` keeps `wheels.spin.2` and `events.impacts` keeps the field.
			  function isKept(key, carFields) {
			    return carFields.some((name) => key === name || key.startsWith(name + '.'));
			  }
			
			  // The columns are the flattened keys of the first recorded message, in the
			  // order the feed sent them, kept only when they are car fields.
			  function columnsOf(message, carFields) {
			    const flattened = flattenInto(message, '', {});
			    const keys = Object.keys(flattened);
			    if (!carFields || !carFields.length) return keys;
			    return keys.filter((key) => isKept(key, carFields));
			  }
			
			  function rowFrom(message, columns) {
			    const flattened = flattenInto(message, '', {});
			    return columns.map((column) => cellText(flattened[column]));
			  }
			
			  // One header row, then one line per message. Commas separate, CRLF lines.
			  function makeCsv(columns, rows) {
			    const lines = [columns.join(',')];
			    rows.forEach((row) => lines.push(row.join(',')));
			    return lines.join('\r\n') + '\r\n';
			  }
			
			  window.NFSU2CSV = { columnsOf, rowFrom, makeCsv };
			})();
			// END: csv.js
			
			// START: blackbox.js
			// Blackbox keeps every car feed message as raw CSV: every field the feed sends,
			// exactly as sent. No calculations and no derived columns.
			(() => {
			  'use strict';
			
			  if (document.getElementById('nfsu2-blackbox') || !window.NFSU2CSV) return;
			
			  const CSV = window.NFSU2CSV;
			  const FEED_EVENT = window.NFSU2Feed ? window.NFSU2Feed.eventName : 'nfsu2-feed';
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
			
  // #endregion
  // #region panel ---------------------------------------------------------------
			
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
			
  // #endregion
  // #region CSV file ------------------------------------------------------------
			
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
			
  // #endregion
  // #region recording -----------------------------------------------------------
			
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
			
  // #endregion
  // #region analyzer preview ----------------------------------------------------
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
			      return chrome.runtime.getURL(ANALYZER_URL);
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
			
  // #endregion
  // #region recording input -----------------------------------------------------
			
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
			
  // #endregion
  // #region panel updates -------------------------------------------------------
			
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
			    downloadCsv(recorder.csv, outputFileName());
			  });
			
			  elements.viewButton.addEventListener('click', () => { if (recorder.csv) window.__nfsu2AnalyzerOpen(recorder.csv, outputFileName()); });
			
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
			// END: blackbox.js
			
			// START: panel.js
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
			
  // #endregion
  // #region fullscreen ----------------------------------------------------------
			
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
			
  // #endregion
  // #region minimize ------------------------------------------------------------
			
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
			
  // #endregion
  // #region dragging ------------------------------------------------------------
			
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
			// END: panel.js
			;}
			   } catch(e) { _error(`  Error executing scripts ${scriptPaths}`, e); }
			  
			  } else {
			      _log(`Skipping document-idle phase (no document).`);
			  }
			
			  _log(`All execution phases complete, re-firing load events.`);
			  document.dispatchEvent(new Event("DOMContentLoaded", {
			    bubbles: true,
			    cancelable: true
			  }));
			}
			
  // #endregion
// #region Event Listener No changes needed here ---
			window.addEventListener("message", (event) => {
			  if (event.data.type === "openOptionsPage") {
			    openOptionsPage();
			  }
			  if (event.data.type === "openPopupPage") {
			    openPopupPage();
			  }
			  if (event.data.type === "closeOptionsPage") {
			    closeOptionsModal();
			  }
			  if (event.data.type === "closePopupPage") {
			    closePopupModal();
			  }
			});
			
// #endregion
// #region Refactored Modal Closing Functions Promise-based ---
			
			function closeOptionsModal() {
			  return new Promise((resolve) => {
			    const DURATION = 100;
			    const backdrop = document.getElementById("extension-options-backdrop");
			    const modal = document.getElementById("extension-options-modal");
			
			    if (!backdrop || !modal) {
			      return resolve();
			    }
			
			    modal.style.animation = `modalCloseAnimation ${DURATION / 1000}s ease-out forwards`;
			    backdrop.style.animation = `backdropFadeOut ${DURATION / 1000}s ease-out forwards`;
			
			    setTimeout(() => {
			      if (confirm("Close options and reload the page?")) {
			        window.location.reload(); // Note: This will stop further execution
			      } else {
			        backdrop.remove();
			      }
			      resolve();
			    }, DURATION);
			  });
			}
			
			function closePopupModal() {
			  return new Promise((resolve) => {
			    const DURATION = 100;
			    const backdrop = document.getElementById("extension-popup-backdrop");
			    const modal = document.getElementById("extension-popup-modal");
			
			    if (!backdrop || !modal) {
			      return resolve();
			    }
			
			    modal.style.animation = `modalCloseAnimation ${DURATION / 1000}s ease-out forwards`;
			    backdrop.style.animation = `backdropFadeOut ${DURATION / 1000}s ease-out forwards`;
			
			    setTimeout(() => {
			      backdrop.remove();
			      resolve();
			    }, DURATION);
			  });
			}
			
// #endregion
// #region Simplified Public API Functions ---
			
			async function openPopupPage() {
			  if (!POPUP_PAGE_PATH || typeof EXTENSION_ASSETS_MAP === "undefined") {
			    _warn("No popup page available.");
			    return;
			  }
			  await openModal({
			    type: "popup",
			    pagePath: POPUP_PAGE_PATH,
			    defaultTitle: "Extension Popup",
			    closeFn: closePopupModal,
			  });
			}
			
			async function openOptionsPage() {
			  if (!OPTIONS_PAGE_PATH || typeof EXTENSION_ASSETS_MAP === "undefined") {
			    _warn("No options page available.");
			    return;
			  }
			  await openModal({
			    type: "options",
			    pagePath: OPTIONS_PAGE_PATH,
			    defaultTitle: "Extension Options",
			    closeFn: closeOptionsModal,
			  });
			}
			
// #endregion
// #region Generic Modal Logic Style Injection ---
			
			let stylesInjected = false;
			function injectGlobalStyles() {
			  if (stylesInjected) return;
			  stylesInjected = true;
			
			  const styles = `
			        .extension-backdrop {
			            position: fixed;
			            top: 0; left: 0;
			            width: 100vw; height: 100vh;
			            background: rgba(0, 0, 0, 0.13);
			            backdrop-filter: blur(3px);
			            z-index: 2147483646;
			            display: flex;
			            align-items: center;
			            justify-content: center;
			            animation: backdropFadeIn 0.3s ease-out forwards;
			        }
			
			        .extension-modal {
			            z-index: 2147483647;
			            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
			            --background: #ffffff;
			            --rad: 10px;
			            --border: #666;
			            --border-thickness: 2px;
			            display: flex;
			            flex-direction: column;
			            overflow: hidden;
			            animation: modalOpenAnimation 0.3s ease-out forwards;
			        }
			
			        /* Size specific styles */
			        .extension-modal.popup-size {
			            width: 400px; height: 600px;
			            max-width: calc(100vw - 40px);
			            max-height: calc(100vh - 40px);
			        }
			        .extension-modal.options-size {
			            width: calc(100vw - 80px); height: calc(100vh - 80px);
			            max-width: 1200px;
			            max-height: 800px;
			        }
			
			        /* Common modal components */
			        .extension-modal .modal-header {
			            display: flex; justify-content: space-between; align-items: flex-end;
			            padding: 0 16px; position: relative; flex-shrink: 0;
			        }
			        .extension-modal .tab {
			            padding: 12px 16px; color: #606266;
			            display: flex; align-items: center; gap: 8px;
			            font-size: 14px; cursor: pointer;
			            border-radius: var(--rad) var(--rad) 0 0;
			            transition: background-color 0.2s ease; user-select: none;
			        }
			        .extension-modal .tab.active, .extension-modal .tab.close-button {
			            background-color: var(--background);
			            border: var(--border-thickness) solid var(--border);
			            border-bottom-color: var(--background);
			            margin-bottom: -1px; z-index: 1;
			            color: #303133; font-weight: 500;
			        }
			        .extension-modal .tab.close-button { padding: 8px; }
			        .extension-modal .tab.close-button:hover { background-color: #f5f7fa; }
			        .extension-modal .tab svg { stroke: currentColor; }
			        .extension-modal .tab.active img { width: 16px; height: 16px; }
			        .extension-modal .tab.close-button svg { width: 20px; height: 20px; }
			
			        .extension-modal .modal-content {
			            flex-grow: 1; position: relative;
			            border-radius: var(--rad); overflow: hidden;
			            bottom: calc(var(--border-thickness) - 1px);
			            border: var(--border-thickness) solid var(--border);
			        }
			        .extension-modal .modal-content iframe {
			            width: 100%; height: 100%; border: 0; background: white;
			        }
			
			        /* Animations */
			        @keyframes backdropFadeIn { from { opacity: 0; backdrop-filter: blur(0px); } to { opacity: 1; backdrop-filter: blur(3px); } }
			        @keyframes backdropFadeOut { from { opacity: 1; backdrop-filter: blur(3px); } to { opacity: 0; backdrop-filter: blur(0px); } }
			        @keyframes modalOpenAnimation { from { transform: scaleY(0.8); opacity: 0; } to { transform: scaleY(1); opacity: 1; } }
			        @keyframes modalCloseAnimation { from { transform: scaleY(1); opacity: 1; } to { transform: scaleY(0.8); opacity: 0; } }
			    `;
			  const styleSheet = document.createElement("style");
			  styleSheet.id = "extension-global-styles";
			  styleSheet.innerText = styles;
			  document.head.appendChild(styleSheet);
			}
			
			async function openModal(config) {
			  injectGlobalStyles();
			
			  const { type, pagePath, defaultTitle, closeFn } = config;
			  const html = EXTENSION_ASSETS_MAP[pagePath];
			  if (!html) {
			    _warn(`${defaultTitle} HTML not found in asset map`);
			    return;
			  }
			
			  const backdropId = `extension-${type}-backdrop`;
			  const modalId = `extension-${type}-modal`;
			  const sizeClass = `${type}-size`;
			
// #endregion
  // #region Smoothly close the other modal if it s open ---
			  const otherType = type === "popup" ? "options" : "popup";
			  const otherBackdrop = document.getElementById(
			    `extension-${otherType}-backdrop`
			  );
			  if (otherBackdrop) {
			    // Await the correct close function
			    await (otherType === "popup" ? closePopupModal() : closeOptionsModal());
			  }
			
			  let backdrop = document.getElementById(backdropId);
			  let modal, iframe;
			
			  if (!backdrop) {
			    backdrop = document.createElement("div");
			    backdrop.id = backdropId;
			    backdrop.className = "extension-backdrop";
			
			    modal = document.createElement("div");
			    modal.id = modalId;
			    modal.className = `extension-modal ${sizeClass}`;
			
			    const extensionName = INJECTED_MANIFEST.name || defaultTitle;
			    const iconSrc =
			      EXTENSION_ICON ||
			      "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBzdHJva2Utd2lkdGg9IjIiIGZpbGw9Im5vbmUiIHN0cm9rZT0iY3VycmVudENvbG9yIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjxwYXRoIHN0cm9rZT0ibm9uZSIgZD0iTTAgMGgyNHYyNEgweiIgZmlsbD0ibm9uZSIvPjxwYXRoIGQ9Ik00IDdoM2ExIDEgMCAwIDAgMSAtMXYtMWEyIDIgMCAwIDEgNCAwdjFhMSAxIDAgMCAwIDEgMWgzYTEgMSAwIDAgMSAxIDF2M2ExIDEgMCAwIDAgMSAxaDFhMiAyIDAgMCAxIDAgNGgtMWExIDEgMCAwIDAgLTEgMXYzYTEgMSAwIDAgMSAtMSAxaC0zYTEgMSAwIDAgMSAtMSAtMXYtMWEyIDIgMCAwIDAgLTQgMHYxYTEgMSAwIDAgMSAtMSAxaC0zYTEgMSAwIDAgMSAtMSAtMXYtM2ExIDEgMCAwIDEgMSAtMWgxYTIgMiAwIDAgMCAwIC00aC0xYTEgMSAwIDAgMSAtMSAtMXYtM2ExIDEgMCAwIDEgMSAtMSIgLz48L3N2Zz4=";
			
			    modal.innerHTML = `
			            <div class="modal-header">
			                <div class="tab active">
			                    <img src="${iconSrc}" onerror="this.style.display='none'">
			                    <span>${extensionName}</span>
			                </div>
			                <div class="tab close-button">
			                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
			                       <line x1="18" y1="6" x2="6" y2="18"></line>
			                       <line x1="6" y1="6" x2="18" y2="18"></line>
			                    </svg>
			                </div>
			            </div>
			            <div class="modal-content">
			                <iframe></iframe>
			            </div>
			        `;
			
			    backdrop.appendChild(modal);
			
			    backdrop.addEventListener("click", (e) => {
			      if (e.target === backdrop) closeFn();
			    });
			    modal.querySelector(".close-button").addEventListener("click", closeFn);
			
			    document.body.appendChild(backdrop);
			    iframe = modal.querySelector("iframe");
			  } else {
			    // If it already exists, just make sure it's visible
			    backdrop.style.display = "flex";
			    modal = backdrop.querySelector(".extension-modal");
			    iframe = modal.querySelector("iframe");
			  }
			
			  // Load content into iframe
			  try {
			    const polyfillString = generateCompletePolyfillForIframe();
			    const doc = new DOMParser().parseFromString(html, "text/html");
			    const script = doc.createElement("script");
			    script.textContent = polyfillString;
			    doc.head.insertAdjacentElement("afterbegin", script);
			    iframe.srcdoc = doc.documentElement.outerHTML;
			  } catch (e) {
			    _error("Error generating complete polyfill for iframe", e);
			    iframe.srcdoc = html;
			  }
			}
			
			function generateCompletePolyfillForIframe() {
			  const polyfillString = "\n// -- Messaging implementation\n\nfunction createEventBus(\n  scopeId,\n  type = \"page\", // \"page\" or \"iframe\"\n  { allowedOrigin = \"*\", children = [], parentWindow = null } = {}\n) {\n  if (!scopeId) throw new Error(\"createEventBus requires a scopeId\");\n\n  const handlers = {};\n\n  function handleIncoming(ev) {\n    if (allowedOrigin !== \"*\" && ev.origin !== allowedOrigin) return;\n\n    const msg = ev.data;\n    if (!msg || msg.__eventBus !== true || msg.scopeId !== scopeId) return;\n\n    const { event, payload } = msg;\n\n    // PAGE: if it's an INIT from an iframe, adopt it\n    if (type === \"page\" && event === \"__INIT__\") {\n      const win = ev.source;\n      if (win && !children.includes(win)) {\n        children.push(win);\n      }\n      return;\n    }\n\n    (handlers[event] || []).forEach((fn) =>\n      fn(payload, { origin: ev.origin, source: ev.source })\n    );\n  }\n\n  window.addEventListener(\"message\", handleIncoming);\n\n  function emitTo(win, event, payload) {\n    const envelope = {\n      __eventBus: true,\n      scopeId,\n      event,\n      payload,\n    };\n    win.postMessage(envelope, allowedOrigin);\n  }\n\n  // IFRAME: announce to page on startup\n  if (type === \"iframe\") {\n    setTimeout(() => {\n      const pw = parentWindow || window.parent;\n      if (pw && pw.postMessage) {\n        emitTo(pw, \"__INIT__\", null);\n      }\n    }, 0);\n  }\n\n  return {\n    on(event, fn) {\n      handlers[event] = handlers[event] || [];\n      handlers[event].push(fn);\n    },\n    off(event, fn) {\n      if (!handlers[event]) return;\n      handlers[event] = handlers[event].filter((h) => h !== fn);\n    },\n    /**\n     * Emits an event.\n     * @param {string} event - The event name.\n     * @param {any} payload - The event payload.\n     * @param {object} [options] - Emission options.\n     * @param {Window} [options.to] - A specific window to target. If provided, message is ONLY sent to the target.\n     */\n    emit(event, payload, { to } = {}) {\n      // If a specific target window is provided, send only to it and DO NOT dispatch locally.\n      // This prevents a port from receiving its own messages.\n      if (to) {\n        if (to && typeof to.postMessage === \"function\") {\n          emitTo(to, event, payload);\n        }\n        return; // Exit after targeted send.\n      }\n\n      // For broadcast messages (no 'to' target), dispatch locally first.\n      (handlers[event] || []).forEach((fn) =>\n        fn(payload, { origin: location.origin, source: window })\n      );\n\n      // Then propagate the broadcast to other windows.\n      if (type === \"page\") {\n        children.forEach((win) => emitTo(win, event, payload));\n      } else {\n        const pw = parentWindow || window.parent;\n        if (pw && pw.postMessage) {\n          emitTo(pw, event, payload);\n        }\n      }\n    },\n  };\n}\n\nfunction createRuntime(type = \"background\", bus) {\n  let nextId = 1;\n  const pending = {};\n  const msgListeners = [];\n\n  let nextPortId = 1;\n  const ports = {};\n  const onConnectListeners = [];\n\n  function parseArgs(args) {\n    let target, message, options, callback;\n    const arr = [...args];\n    if (arr.length === 0) {\n      throw new Error(\"sendMessage requires at least one argument\");\n    }\n    if (arr.length === 1) {\n      return { message: arr[0] };\n    }\n    // last object could be options\n    if (\n      arr.length &&\n      typeof arr[arr.length - 1] === \"object\" &&\n      !Array.isArray(arr[arr.length - 1])\n    ) {\n      options = arr.pop();\n    }\n    // last function is callback\n    if (arr.length && typeof arr[arr.length - 1] === \"function\") {\n      callback = arr.pop();\n    }\n    if (\n      arr.length === 2 &&\n      (typeof arr[0] === \"string\" || typeof arr[0] === \"number\")\n    ) {\n      [target, message] = arr;\n    } else {\n      [message] = arr;\n    }\n    return { target, message, options, callback };\n  }\n\n  if (type === \"background\") {\n    bus.on(\"__REQUEST__\", ({ id, message }, { source }) => {\n      let responded = false,\n        isAsync = false;\n      function sendResponse(resp) {\n        if (responded) return;\n        responded = true;\n        // Target the response directly back to the window that sent the request.\n        bus.emit(\"__RESPONSE__\", { id, response: resp }, { to: source });\n      }\n      const results = msgListeners\n        .map((fn) => {\n          try {\n            // msg, sender, sendResponse\n            const ret = fn(message, { id, tab: { id: source } }, sendResponse);\n            if (ret === true || (ret && typeof ret.then === \"function\")) {\n              isAsync = true;\n              return ret;\n            }\n            return ret;\n          } catch (e) {\n            _error(e);\n          }\n        })\n        .filter((r) => r !== undefined);\n\n      const promises = results.filter((r) => r && typeof r.then === \"function\");\n      if (!isAsync && promises.length === 0) {\n        const out = results.length === 1 ? results[0] : results;\n        sendResponse(out);\n      } else if (promises.length) {\n        Promise.all(promises).then((vals) => {\n          if (!responded) {\n            const out = vals.length === 1 ? vals[0] : vals;\n            sendResponse(out);\n          }\n        });\n      }\n    });\n  }\n\n  if (type !== \"background\") {\n    bus.on(\"__RESPONSE__\", ({ id, response }) => {\n      const entry = pending[id];\n      if (!entry) return;\n      entry.resolve(response);\n      if (entry.callback) entry.callback(response);\n      delete pending[id];\n    });\n  }\n\n  function sendMessage(...args) {\n    // Background should be able to send message to itself\n    // if (type === \"background\") {\n    //   throw new Error(\"Background cannot sendMessage to itself\");\n    // }\n    const { target, message, callback } = parseArgs(args);\n    const id = nextId++;\n    const promise = new Promise((resolve) => {\n      pending[id] = { resolve, callback };\n      bus.emit(\"__REQUEST__\", { id, message });\n    });\n    return promise;\n  }\n\n  bus.on(\"__PORT_CONNECT__\", ({ portId, name }, { source }) => {\n    if (type !== \"background\") return;\n    const backgroundPort = makePort(\"background\", portId, name, source);\n    ports[portId] = backgroundPort;\n\n    onConnectListeners.forEach((fn) => fn(backgroundPort));\n\n    // send back a CONNECT_ACK so the client can\n    // start listening on its end:\n    bus.emit(\"__PORT_CONNECT_ACK__\", { portId, name }, { to: source });\n  });\n\n  // Clients handle the ACK and finalize their Port object by learning the remote window.\n  bus.on(\"__PORT_CONNECT_ACK__\", ({ portId, name }, { source }) => {\n    if (type === \"background\") return; // ignore\n    const p = ports[portId];\n    if (!p) return;\n    // Call the port's internal finalize method to complete the handshake\n    if (p._finalize) {\n      p._finalize(source);\n    }\n  });\n\n  // Any port message travels via \"__PORT_MESSAGE__\"\n  bus.on(\"__PORT_MESSAGE__\", (envelope, { source }) => {\n    const { portId } = envelope;\n    const p = ports[portId];\n    if (!p) return;\n    p._receive(envelope, source);\n  });\n\n  // Any port disconnect:\n  bus.on(\"__PORT_DISCONNECT__\", ({ portId }) => {\n    const p = ports[portId];\n    if (!p) return;\n    p._disconnect();\n    delete ports[portId];\n  });\n\n  // Refactored makePort to correctly manage internal state and the connection handshake.\n  function makePort(side, portId, name, remoteWindow) {\n    let onMessageHandlers = [];\n    let onDisconnectHandlers = [];\n    let buffer = [];\n    // Unique instance ID for this port instance\n    const instanceId = Math.random().toString(36).slice(2) + Date.now();\n    // These state variables are part of the closure and are updated by _finalize\n    let _ready = side === \"background\";\n\n    function _drainBuffer() {\n      buffer.forEach((m) => _post(m));\n      buffer = [];\n    }\n\n    function _post(msg) {\n      // Always use the 'to' parameter for port messages, making them directional.\n      // Include senderInstanceId\n      bus.emit(\n        \"__PORT_MESSAGE__\",\n        { portId, msg, senderInstanceId: instanceId },\n        { to: remoteWindow }\n      );\n    }\n\n    function postMessage(msg) {\n      if (!_ready) {\n        buffer.push(msg);\n      } else {\n        _post(msg);\n      }\n    }\n\n    function _receive(envelope, source) {\n      // envelope: { msg, senderInstanceId }\n      if (envelope.senderInstanceId === instanceId) return; // Don't dispatch to self\n      onMessageHandlers.forEach((fn) =>\n        fn(envelope.msg, { id: portId, tab: { id: source } })\n      );\n    }\n\n    function disconnect() {\n      // Also use the 'to' parameter for disconnect messages\n      bus.emit(\"__PORT_DISCONNECT__\", { portId }, { to: remoteWindow });\n      _disconnect();\n      delete ports[portId];\n    }\n\n    function _disconnect() {\n      onDisconnectHandlers.forEach((fn) => fn());\n      onMessageHandlers = [];\n      onDisconnectHandlers = [];\n    }\n\n    // This function is called on the client port when the ACK is received from background.\n    // It updates the port's state, completing the connection.\n    function _finalize(win) {\n      remoteWindow = win; // <-- This is the crucial part: learn the destination\n      _ready = true;\n      _drainBuffer();\n    }\n\n    return {\n      name,\n      sender: {\n        id: portId,\n      },\n      onMessage: {\n        addListener(fn) {\n          onMessageHandlers.push(fn);\n        },\n        removeListener(fn) {\n          onMessageHandlers = onMessageHandlers.filter((x) => x !== fn);\n        },\n      },\n      onDisconnect: {\n        addListener(fn) {\n          onDisconnectHandlers.push(fn);\n        },\n        removeListener(fn) {\n          onDisconnectHandlers = onDisconnectHandlers.filter((x) => x !== fn);\n        },\n      },\n      postMessage,\n      disconnect,\n      // Internal methods used by the runtime\n      _receive,\n      _disconnect,\n      _finalize, // Expose the finalizer for the ACK handler\n    };\n  }\n\n  function connect(connectInfo = {}) {\n    if (type === \"background\") {\n      throw new Error(\"Background must use onConnect, not connect()\");\n    }\n    const name = connectInfo.name || \"\";\n    const portId = nextPortId++;\n    // create the client side port\n    // remoteWindow is initially null; it will be set by _finalize upon ACK.\n    const clientPort = makePort(\"client\", portId, name, null);\n    ports[portId] = clientPort;\n\n    // fire the connect event across the bus\n    bus.emit(\"__PORT_CONNECT__\", { portId, name });\n    return clientPort;\n  }\n\n  function onConnect(fn) {\n    if (type !== \"background\") {\n      throw new Error(\"connect event only fires in background\");\n    }\n    onConnectListeners.push(fn);\n  }\n\n  return {\n    // rpc:\n    sendMessage,\n    onMessage: {\n      addListener(fn) {\n        msgListeners.push(fn);\n      },\n      removeListener(fn) {\n        const i = msgListeners.indexOf(fn);\n        if (i >= 0) msgListeners.splice(i, 1);\n      },\n    },\n\n    // port API:\n    connect,\n    onConnect: {\n      addListener(fn) {\n        onConnect(fn);\n      },\n      removeListener(fn) {\n        const i = onConnectListeners.indexOf(fn);\n        if (i >= 0) onConnectListeners.splice(i, 1);\n      },\n    },\n  };\n}\n\n\n// --- Abstraction Layer: PostMessage Target\n\nlet nextRequestId = 1;\nconst pendingRequests = new Map(); // requestId -> { resolve, reject, timeout }\n\nfunction sendAbstractionRequest(method, args = []) {\n  return new Promise((resolve, reject) => {\n    const requestId = nextRequestId++;\n\n    const timeout = setTimeout(() => {\n      pendingRequests.delete(requestId);\n      reject(new Error(`PostMessage request timeout for method: ${method}`));\n    }, 10000);\n\n    pendingRequests.set(requestId, { resolve, reject, timeout });\n\n    window.parent.postMessage({\n      type: \"abstraction-request\",\n      requestId,\n      method,\n      args,\n    });\n  });\n}\n\nwindow.addEventListener(\"message\", (event) => {\n  const { type, requestId, success, result, error } = event.data;\n\n  if (type === \"abstraction-response\") {\n    const pending = pendingRequests.get(requestId);\n    if (pending) {\n      clearTimeout(pending.timeout);\n      pendingRequests.delete(requestId);\n\n      if (success) {\n        pending.resolve(result);\n      } else {\n        const err = new Error(error.message);\n        err.stack = error.stack;\n        pending.reject(err);\n      }\n    }\n  }\n});\n\nasync function _storageSet(items) {\n  return sendAbstractionRequest(\"_storageSet\", [items]);\n}\n\nasync function _storageGet(keys) {\n  return sendAbstractionRequest(\"_storageGet\", [keys]);\n}\n\nasync function _storageRemove(keysToRemove) {\n  return sendAbstractionRequest(\"_storageRemove\", [keysToRemove]);\n}\n\nasync function _storageClear() {\n  return sendAbstractionRequest(\"_storageClear\");\n}\n\nasync function _cookieList(details) {\n  return sendAbstractionRequest(\"_cookieList\", [details]);\n}\n\nasync function _cookieSet(details) {\n  return sendAbstractionRequest(\"_cookieSet\", [details]);\n}\n\nasync function _cookieDelete(details) {\n  return sendAbstractionRequest(\"_cookieDelete\", [details]);\n}\n\nasync function _fetch(url, options) {\n  return sendAbstractionRequest(\"_fetch\", [url, options]);\n}\n\nfunction _registerMenuCommand(name, func) {\n  _warn(\"_registerMenuCommand called from iframe context:\", name);\n  return sendAbstractionRequest(\"_registerMenuCommand\", [\n    name,\n    func.toString(),\n  ]);\n}\n\nfunction _openTab(url, active) {\n  return sendAbstractionRequest(\"_openTab\", [url, active]);\n}\n\nasync function _initStorage() {\n  return sendAbstractionRequest(\"_initStorage\");\n}\n\n\nconst EXTENSION_ASSETS_MAP = {{EXTENSION_ASSETS_MAP}};\n\n// -- Polyfill Implementation\nfunction buildPolyfill({ isBackground = false, isOtherPage = false } = {}) {\n  // Generate a unique context ID for this polyfill instance\n  const contextType = isBackground\n    ? \"background\"\n    : isOtherPage\n      ? \"options\"\n      : \"content\";\n  const contextId = `${contextType}_${Math.random()\n    .toString(36)\n    .substring(2, 15)}`;\n\n  const IS_IFRAME = \"true\" === \"true\";\n  const BUS = (function () {\n    if (globalThis.__BUS) {\n      return globalThis.__BUS;\n    }\n    globalThis.__BUS = createEventBus(\n      \"nfsu2-blackbox\",\n      IS_IFRAME ? \"iframe\" : \"page\",\n    );\n    return globalThis.__BUS;\n  })();\n  const RUNTIME = createRuntime(isBackground ? \"background\" : \"tab\", BUS);\n  const createNoopListeners = () => ({\n    addListener: (callback) => {\n      _log(\"addListener\", callback);\n    },\n    removeListener: (callback) => {\n      _log(\"removeListener\", callback);\n    },\n  });\n  // TODO: Stub\n  const storageChangeListeners = new Set();\n  function broadcastStorageChange(changes, areaName) {\n    storageChangeListeners.forEach((listener) => {\n      listener(changes, areaName);\n    });\n  }\n\n  let REQ_PERMS = [];\n\n  // --- Chrome polyfill\n  let chrome = {\n    extension: {\n      isAllowedIncognitoAccess: () => Promise.resolve(true),\n      sendMessage: (...args) => _messagingHandler.sendMessage(...args),\n    },\n    permissions: {\n      // TODO: Remove origin permission means exclude from origin in startup (when checking for content scripts)\n      request: (permissions, callback) => {\n        _log(\"permissions.request\", permissions, callback);\n        if (Array.isArray(permissions)) {\n          REQ_PERMS = [...REQ_PERMS, ...permissions];\n        }\n        if (typeof callback === \"function\") {\n          callback(permissions);\n        }\n        return Promise.resolve(permissions);\n      },\n      contains: (permissions, callback) => {\n        if (typeof callback === \"function\") {\n          callback(true);\n        }\n        return Promise.resolve(true);\n      },\n      getAll: () => {\n        return Promise.resolve({\n          permissions: EXTENSION_PERMISSIONS,\n          origins: ORIGIN_PERMISSIONS,\n        });\n      },\n      onAdded: createNoopListeners(),\n      onRemoved: createNoopListeners(),\n    },\n    i18n: {\n      getUILanguage: () => {\n        return USED_LOCALE || \"en\";\n      },\n      getMessage: (key, substitutions = []) => {\n        if (typeof substitutions === \"string\") {\n          substitutions = [substitutions];\n        }\n        if (typeof LOCALE_KEYS !== \"undefined\" && LOCALE_KEYS[key]) {\n          return LOCALE_KEYS[key].message?.replace(\n            /\\$(\\d+)/g,\n            (match, p1) => substitutions[p1 - 1] || match,\n          );\n        }\n        return key;\n      },\n    },\n    alarms: {\n      onAlarm: createNoopListeners(),\n      create: () => {\n        _log(\"alarms.create\", arguments);\n      },\n      get: () => {\n        _log(\"alarms.get\", arguments);\n      },\n    },\n    runtime: {\n      ...RUNTIME,\n      onInstalled: createNoopListeners(),\n      onStartup: createNoopListeners(),\n      // TODO: Postmessage to parent to open options page or call openOptionsPage\n      openOptionsPage: () => {\n        // const url = chrome.runtime.getURL(OPTIONS_PAGE_PATH);\n        // console.log(\"openOptionsPage\", _openTab, url, EXTENSION_ASSETS_MAP);\n        // _openTab(url);\n        if (typeof openOptionsPage === \"function\") {\n          openOptionsPage();\n        } else if (window.parent) {\n          window.parent.postMessage({ type: \"openOptionsPage\" }, \"*\");\n        } else {\n          _warn(\"openOptionsPage not available.\");\n        }\n      },\n      getManifest: () => {\n        // The manifest object will be injected into the scope where buildPolyfill is called\n        if (typeof INJECTED_MANIFEST !== \"undefined\") {\n          return JSON.parse(JSON.stringify(INJECTED_MANIFEST)); // Return deep copy\n        }\n        _warn(\"INJECTED_MANIFEST not found for chrome.runtime.getManifest\");\n        return { name: \"Unknown\", version: \"0.0\", manifest_version: 2 };\n      },\n      getURL: (path) => {\n        if (!path) return \"\";\n        if (path.startsWith(\"/\")) {\n          path = path.substring(1);\n        }\n\n        if (typeof _createAssetUrl === \"function\") {\n          return _createAssetUrl(path);\n        }\n\n        _warn(\n          `chrome.runtime.getURL fallback for '${path}'. Assets may not be available.`,\n        );\n        // Attempt a relative path resolution (highly context-dependent and likely wrong)\n        try {\n          if (window.location.protocol.startsWith(\"http\")) {\n            return new URL(path, window.location.href).toString();\n          }\n        } catch (e) {\n          /* ignore error, fallback */\n        }\n        return path;\n      },\n      id: \"polyfilled-extension-\" + Math.random().toString(36).substring(2, 15),\n      lastError: null,\n      setUninstallURL: () => {},\n      setUpdateURL: () => {},\n      getPlatformInfo: async () => {\n        const platform = {\n          os: \"unknown\",\n          arch: \"unknown\",\n          nacl_arch: \"unknown\",\n        };\n\n        if (typeof navigator !== \"undefined\") {\n          const userAgent = navigator.userAgent.toLowerCase();\n          if (userAgent.includes(\"mac\")) platform.os = \"mac\";\n          else if (userAgent.includes(\"win\")) platform.os = \"win\";\n          else if (userAgent.includes(\"linux\")) platform.os = \"linux\";\n          else if (userAgent.includes(\"android\")) platform.os = \"android\";\n          else if (userAgent.includes(\"ios\")) platform.os = \"ios\";\n\n          if (userAgent.includes(\"x86_64\") || userAgent.includes(\"amd64\")) {\n            platform.arch = \"x86-64\";\n          } else if (userAgent.includes(\"i386\") || userAgent.includes(\"i686\")) {\n            platform.arch = \"x86-32\";\n          } else if (userAgent.includes(\"arm\")) {\n            platform.arch = \"arm\";\n          }\n        }\n\n        return platform;\n      },\n      getBrowserInfo: async () => {\n        const info = {\n          name: \"unknown\",\n          version: \"unknown\",\n          buildID: \"unknown\",\n        };\n\n        if (typeof navigator !== \"undefined\") {\n          const userAgent = navigator.userAgent;\n          if (userAgent.includes(\"Chrome\")) {\n            info.name = \"Chrome\";\n            const match = userAgent.match(/Chrome\\/([0-9.]+)/);\n            if (match) info.version = match[1];\n          } else if (userAgent.includes(\"Firefox\")) {\n            info.name = \"Firefox\";\n            const match = userAgent.match(/Firefox\\/([0-9.]+)/);\n            if (match) info.version = match[1];\n          } else if (userAgent.includes(\"Safari\")) {\n            info.name = \"Safari\";\n            const match = userAgent.match(/Version\\/([0-9.]+)/);\n            if (match) info.version = match[1];\n          }\n        }\n\n        return info;\n      },\n    },\n    storage: {\n      local: {\n        get: function (keys, callback) {\n          if (typeof _storageGet !== \"function\")\n            throw new Error(\"_storageGet not defined\");\n\n          const promise = _storageGet(keys);\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.get callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.get error:\", error);\n                callback({});\n              });\n            return;\n          }\n\n          return promise;\n        },\n        set: function (items, callback) {\n          if (typeof _storageSet !== \"function\")\n            throw new Error(\"_storageSet not defined\");\n\n          const promise = _storageSet(items).then((result) => {\n            broadcastStorageChange(items, \"local\");\n            return result;\n          });\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.set callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.set error:\", error);\n                callback();\n              });\n            return;\n          }\n\n          return promise;\n        },\n        remove: function (keys, callback) {\n          if (typeof _storageRemove !== \"function\")\n            throw new Error(\"_storageRemove not defined\");\n\n          const promise = _storageRemove(keys).then((result) => {\n            const changes = {};\n            const keyList = Array.isArray(keys) ? keys : [keys];\n            keyList.forEach((key) => {\n              changes[key] = { oldValue: undefined, newValue: undefined };\n            });\n            broadcastStorageChange(changes, \"local\");\n            return result;\n          });\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.remove callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.remove error:\", error);\n                callback();\n              });\n            return;\n          }\n\n          return promise;\n        },\n        clear: function (callback) {\n          if (typeof _storageClear !== \"function\")\n            throw new Error(\"_storageClear not defined\");\n\n          const promise = _storageClear().then((result) => {\n            broadcastStorageChange({}, \"local\");\n            return result;\n          });\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.clear callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.clear error:\", error);\n                callback();\n              });\n            return;\n          }\n\n          return promise;\n        },\n        onChanged: {\n          addListener: (callback) => {\n            storageChangeListeners.add(callback);\n          },\n          removeListener: (callback) => {\n            storageChangeListeners.delete(callback);\n          },\n        },\n      },\n      sync: {\n        get: function (keys, callback) {\n          _warn(\"chrome.storage.sync polyfill maps to local\");\n          return chrome.storage.local.get(keys, callback);\n        },\n        set: function (items, callback) {\n          _warn(\"chrome.storage.sync polyfill maps to local\");\n\n          const promise = chrome.storage.local.set(items).then((result) => {\n            broadcastStorageChange(items, \"sync\");\n            return result;\n          });\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.sync.set callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.sync.set error:\", error);\n                callback();\n              });\n            return;\n          }\n\n          return promise;\n        },\n        remove: function (keys, callback) {\n          _warn(\"chrome.storage.sync polyfill maps to local\");\n\n          const promise = chrome.storage.local.remove(keys).then((result) => {\n            const changes = {};\n            const keyList = Array.isArray(keys) ? keys : [keys];\n            keyList.forEach((key) => {\n              changes[key] = { oldValue: undefined, newValue: undefined };\n            });\n            broadcastStorageChange(changes, \"sync\");\n            return result;\n          });\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.sync.remove callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.sync.remove error:\", error);\n                callback();\n              });\n            return;\n          }\n\n          return promise;\n        },\n        clear: function (callback) {\n          _warn(\"chrome.storage.sync polyfill maps to local\");\n\n          const promise = chrome.storage.local.clear().then((result) => {\n            broadcastStorageChange({}, \"sync\");\n            return result;\n          });\n\n          if (typeof callback === \"function\") {\n            promise\n              .then((result) => {\n                try {\n                  callback(result);\n                } catch (e) {\n                  _error(\"Error in storage.sync.clear callback:\", e);\n                }\n              })\n              .catch((error) => {\n                _error(\"Storage.sync.clear error:\", error);\n                callback();\n              });\n            return;\n          }\n\n          return promise;\n        },\n        onChanged: {\n          addListener: (callback) => {\n            storageChangeListeners.add(callback);\n          },\n          removeListener: (callback) => {\n            storageChangeListeners.delete(callback);\n          },\n        },\n      },\n      onChanged: {\n        addListener: (callback) => {\n          storageChangeListeners.add(callback);\n        },\n        removeListener: (callback) => {\n          storageChangeListeners.delete(callback);\n        },\n      },\n      managed: {\n        get: function (keys, callback) {\n          _warn(\"chrome.storage.managed polyfill is read-only empty.\");\n\n          const promise = Promise.resolve({});\n\n          if (typeof callback === \"function\") {\n            promise.then((result) => {\n              try {\n                callback(result);\n              } catch (e) {\n                _error(\"Error in storage.managed.get callback:\", e);\n              }\n            });\n            return;\n          }\n\n          return promise;\n        },\n      },\n    },\n    cookies: (function () {\n      const cookieChangeListeners = new Set();\n      function broadcastCookieChange(changeInfo) {\n        cookieChangeListeners.forEach((listener) => {\n          try {\n            listener(changeInfo);\n          } catch (e) {\n            _error(\"Error in cookies.onChanged listener:\", e);\n          }\n        });\n      }\n\n      function handlePromiseCallback(promise, callback) {\n        if (typeof callback === \"function\") {\n          promise\n            .then((result) => callback(result))\n            .catch((error) => {\n              // chrome.runtime.lastError = { message: error.message }; // TODO: Implement lastError\n              _error(error);\n              callback(); // Call with undefined on error\n            });\n          return;\n        }\n        return promise;\n      }\n\n      return {\n        get: function (details, callback) {\n          if (typeof _cookieList !== \"function\") {\n            return handlePromiseCallback(\n              Promise.reject(new Error(\"_cookieList not defined\")),\n              callback,\n            );\n          }\n          const promise = _cookieList({\n            url: details.url,\n            name: details.name,\n            storeId: details.storeId,\n            partitionKey: details.partitionKey,\n          }).then((cookies) => {\n            if (!cookies || cookies.length === 0) {\n              return null;\n            }\n            // Sort by path length (longest first), then creation time (earliest first, if available)\n            cookies.sort((a, b) => {\n              const pathLenDiff = (b.path || \"\").length - (a.path || \"\").length;\n              if (pathLenDiff !== 0) return pathLenDiff;\n              return (a.creationTime || 0) - (b.creationTime || 0);\n            });\n            return cookies[0];\n          });\n          return handlePromiseCallback(promise, callback);\n        },\n\n        getAll: function (details, callback) {\n          if (typeof _cookieList !== \"function\") {\n            return handlePromiseCallback(\n              Promise.reject(new Error(\"_cookieList not defined\")),\n              callback,\n            );\n          }\n          if (details.partitionKey) {\n            _warn(\n              \"cookies.getAll: partitionKey is not fully supported in this environment.\",\n            );\n          }\n          const promise = _cookieList(details);\n          return handlePromiseCallback(promise, callback);\n        },\n\n        set: function (details, callback) {\n          const promise = (async () => {\n            if (\n              typeof _cookieSet !== \"function\" ||\n              typeof _cookieList !== \"function\"\n            ) {\n              throw new Error(\"_cookieSet or _cookieList not defined\");\n            }\n            if (details.partitionKey) {\n              _warn(\n                \"cookies.set: partitionKey is not fully supported in this environment.\",\n              );\n            }\n\n            const getDetails = {\n              url: details.url,\n              name: details.name,\n              storeId: details.storeId,\n            };\n            const oldCookies = await _cookieList(getDetails);\n            const oldCookie = oldCookies && oldCookies[0];\n\n            if (oldCookie) {\n              broadcastCookieChange({\n                cause: \"overwrite\",\n                cookie: oldCookie,\n                removed: true,\n              });\n            }\n\n            await _cookieSet(details);\n            const newCookies = await _cookieList(getDetails);\n            const newCookie = newCookies && newCookies[0];\n\n            if (newCookie) {\n              broadcastCookieChange({\n                cause: \"explicit\",\n                cookie: newCookie,\n                removed: false,\n              });\n            }\n            return newCookie || null;\n          })();\n          return handlePromiseCallback(promise, callback);\n        },\n\n        remove: function (details, callback) {\n          const promise = (async () => {\n            if (\n              typeof _cookieDelete !== \"function\" ||\n              typeof _cookieList !== \"function\"\n            ) {\n              throw new Error(\"_cookieDelete or _cookieList not defined\");\n            }\n            const oldCookies = await _cookieList(details);\n            const oldCookie = oldCookies && oldCookies[0];\n\n            if (!oldCookie) return null; // Nothing to remove\n\n            await _cookieDelete(details);\n\n            broadcastCookieChange({\n              cause: \"explicit\",\n              cookie: oldCookie,\n              removed: true,\n            });\n\n            return {\n              url: details.url,\n              name: details.name,\n              storeId: details.storeId || \"0\",\n              partitionKey: details.partitionKey,\n            };\n          })();\n          return handlePromiseCallback(promise, callback);\n        },\n\n        getAllCookieStores: function (callback) {\n          const promise = Promise.resolve([\n            { id: \"0\", tabIds: [1] }, // Mock store for the current context\n          ]);\n          return handlePromiseCallback(promise, callback);\n        },\n\n        getPartitionKey: function (details, callback) {\n          _warn(\n            \"chrome.cookies.getPartitionKey is not supported in this environment.\",\n          );\n          const promise = Promise.resolve({ partitionKey: {} }); // Return empty partition key\n          return handlePromiseCallback(promise, callback);\n        },\n\n        onChanged: {\n          addListener: (callback) => {\n            if (typeof callback === \"function\") {\n              cookieChangeListeners.add(callback);\n            }\n          },\n          removeListener: (callback) => {\n            cookieChangeListeners.delete(callback);\n          },\n        },\n      };\n    })(),\n    tabs: {\n      query: async (queryInfo) => {\n        _warn(\"chrome.tabs.query polyfill only returns current tab info.\");\n        const dummyId = Math.floor(Math.random() * 1000) + 1;\n        return [\n          {\n            id: dummyId,\n            url: CURRENT_LOCATION,\n            active: true,\n            windowId: 1,\n            status: \"complete\",\n          },\n        ];\n      },\n      create: async ({ url, active = true }) => {\n        _log(`[Polyfill tabs.create] URL: ${url}`);\n        if (typeof _openTab !== \"function\")\n          throw new Error(\"_openTab not defined\");\n        _openTab(url, active);\n        const dummyId = Math.floor(Math.random() * 1000) + 1001;\n        return Promise.resolve({\n          id: dummyId,\n          url: url,\n          active,\n          windowId: 1,\n        });\n      },\n      sendMessage: async (tabId, message) => {\n        _warn(\n          `chrome.tabs.sendMessage polyfill (to tab ${tabId}) redirects to runtime.sendMessage (current context).`,\n        );\n        return chrome.runtime.sendMessage(message);\n      },\n      onActivated: createNoopListeners(),\n      onUpdated: createNoopListeners(),\n      onRemoved: createNoopListeners(),\n      onReplaced: createNoopListeners(),\n      onCreated: createNoopListeners(),\n      onMoved: createNoopListeners(),\n      onDetached: createNoopListeners(),\n      onAttached: createNoopListeners(),\n    },\n    windows: {\n      onFocusChanged: createNoopListeners(),\n      onCreated: createNoopListeners(),\n      onRemoved: createNoopListeners(),\n      onFocused: createNoopListeners(),\n      onFocus: createNoopListeners(),\n      onBlur: createNoopListeners(),\n      onFocused: createNoopListeners(),\n    },\n    notifications: {\n      create: async (notificationId, options) => {\n        try {\n          let id = notificationId;\n          let notificationOptions = options;\n\n          if (typeof notificationId === \"object\" && notificationId !== null) {\n            notificationOptions = notificationId;\n            id = \"notification_\" + Math.random().toString(36).substring(2, 15);\n          } else if (typeof notificationId === \"string\" && options) {\n            id = notificationId;\n            notificationOptions = options;\n          } else {\n            throw new Error(\"Invalid parameters for notifications.create\");\n          }\n\n          if (!notificationOptions || typeof notificationOptions !== \"object\") {\n            throw new Error(\"Notification options must be an object\");\n          }\n\n          const {\n            title,\n            message,\n            iconUrl,\n            type = \"basic\",\n          } = notificationOptions;\n\n          if (!title || !message) {\n            throw new Error(\"Notification must have title and message\");\n          }\n\n          if (\"Notification\" in window) {\n            if (Notification.permission === \"granted\") {\n              const notification = new Notification(title, {\n                body: message,\n                icon: iconUrl,\n                tag: id,\n              });\n\n              _log(`[Notifications] Created notification: ${id}`);\n              return id;\n            } else if (Notification.permission === \"default\") {\n              const permission = await Notification.requestPermission();\n              if (permission === \"granted\") {\n                const notification = new Notification(title, {\n                  body: message,\n                  icon: iconUrl,\n                  tag: id,\n                });\n                _log(\n                  `[Notifications] Created notification after permission: ${id}`,\n                );\n                return id;\n              } else {\n                _warn(\"[Notifications] Permission denied for notifications\");\n                return id;\n              }\n            } else {\n              _warn(\"[Notifications] Notifications are blocked\");\n              return id;\n            }\n          } else {\n            _warn(\n              \"[Notifications] Native notifications not supported, using console fallback\",\n            );\n            _log(`[Notification] ${title}: ${message}`);\n            return id;\n          }\n        } catch (error) {\n          _error(\"[Notifications] Error creating notification:\", error.message);\n          throw error;\n        }\n      },\n      clear: async (notificationId) => {\n        _log(`[Notifications] Clear notification: ${notificationId}`);\n        // For native notifications, there's no direct way to clear by ID\n        // This is a limitation of the Web Notifications API\n        return true;\n      },\n      getAll: async () => {\n        _warn(\"[Notifications] getAll not fully supported in polyfill\");\n        return {};\n      },\n      getPermissionLevel: async () => {\n        if (\"Notification\" in window) {\n          const permission = Notification.permission;\n          return { level: permission === \"granted\" ? \"granted\" : \"denied\" };\n        }\n        return { level: \"denied\" };\n      },\n    },\n    contextMenus: {\n      create: (createProperties, callback) => {\n        try {\n          if (!createProperties || typeof createProperties !== \"object\") {\n            throw new Error(\"Context menu create properties must be an object\");\n          }\n\n          const { id, title, contexts = [\"page\"], onclick } = createProperties;\n          const menuId =\n            id || `menu_${Math.random().toString(36).substring(2, 15)}`;\n\n          if (!title || typeof title !== \"string\") {\n            throw new Error(\"Context menu must have a title\");\n          }\n\n          // Store menu items for potential use\n          if (!window._polyfillContextMenus) {\n            window._polyfillContextMenus = new Map();\n          }\n\n          window._polyfillContextMenus.set(menuId, {\n            id: menuId,\n            title,\n            contexts,\n            onclick,\n            enabled: createProperties.enabled !== false,\n          });\n\n          _log(\n            `[ContextMenus] Created context menu item: ${title} (${menuId})`,\n          );\n\n          // Try to register a menu command as fallback\n          if (typeof _registerMenuCommand === \"function\") {\n            try {\n              _registerMenuCommand(\n                title,\n                onclick ||\n                  (() => {\n                    _log(`Context menu clicked: ${title}`);\n                  }),\n              );\n            } catch (e) {\n              _warn(\n                \"[ContextMenus] Failed to register as menu command:\",\n                e.message,\n              );\n            }\n          }\n\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n\n          return menuId;\n        } catch (error) {\n          _error(\"[ContextMenus] Error creating context menu:\", error.message);\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n          throw error;\n        }\n      },\n      update: (id, updateProperties, callback) => {\n        try {\n          if (\n            !window._polyfillContextMenus ||\n            !window._polyfillContextMenus.has(id)\n          ) {\n            throw new Error(`Context menu item not found: ${id}`);\n          }\n\n          const menuItem = window._polyfillContextMenus.get(id);\n          Object.assign(menuItem, updateProperties);\n\n          _log(`[ContextMenus] Updated context menu item: ${id}`);\n\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n        } catch (error) {\n          _error(\"[ContextMenus] Error updating context menu:\", error.message);\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n        }\n      },\n      remove: (menuItemId, callback) => {\n        try {\n          if (\n            window._polyfillContextMenus &&\n            window._polyfillContextMenus.has(menuItemId)\n          ) {\n            window._polyfillContextMenus.delete(menuItemId);\n            _log(`[ContextMenus] Removed context menu item: ${menuItemId}`);\n          } else {\n            _warn(\n              `[ContextMenus] Context menu item not found for removal: ${menuItemId}`,\n            );\n          }\n\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n        } catch (error) {\n          _error(\"[ContextMenus] Error removing context menu:\", error.message);\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n        }\n      },\n      removeAll: (callback) => {\n        try {\n          if (window._polyfillContextMenus) {\n            const count = window._polyfillContextMenus.size;\n            window._polyfillContextMenus.clear();\n            _log(`[ContextMenus] Removed all ${count} context menu items`);\n          }\n\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n        } catch (error) {\n          _error(\n            \"[ContextMenus] Error removing all context menus:\",\n            error.message,\n          );\n          if (callback && typeof callback === \"function\") {\n            setTimeout(() => callback(), 0);\n          }\n        }\n      },\n      onClicked: {\n        addListener: (callback) => {\n          if (!window._polyfillContextMenuListeners) {\n            window._polyfillContextMenuListeners = new Set();\n          }\n          window._polyfillContextMenuListeners.add(callback);\n          _log(\"[ContextMenus] Added click listener\");\n        },\n        removeListener: (callback) => {\n          if (window._polyfillContextMenuListeners) {\n            window._polyfillContextMenuListeners.delete(callback);\n            _log(\"[ContextMenus] Removed click listener\");\n          }\n        },\n      },\n    },\n  };\n\n  const tc = (fn) => {\n    try {\n      fn();\n    } catch (e) {}\n  };\n  const loggingProxyHandler = (_key) => ({\n    get(target, key, receiver) {\n      tc(() => _log(`[${contextType}] [CHROME - ${_key}] Getting ${key}`));\n      return Reflect.get(target, key, receiver);\n    },\n    set(target, key, value, receiver) {\n      tc(() =>\n        _log(`[${contextType}] [CHROME - ${_key}] Setting ${key} to ${value}`),\n      );\n      return Reflect.set(target, key, value, receiver);\n    },\n    has(target, key) {\n      tc(() =>\n        _log(`[${contextType}] [CHROME - ${_key}] Checking if ${key} exists`),\n      );\n      return Reflect.has(target, key);\n    },\n  });\n  chrome = Object.fromEntries(\n    Object.entries(chrome).map(([key, value]) => [\n      key,\n      new Proxy(value, loggingProxyHandler(key)),\n    ]),\n  );\n\n  // Alias browser to chrome for common Firefox pattern\n  const browser = new Proxy(chrome, loggingProxyHandler);\n\n  const oldGlobalThis = globalThis;\n  const oldWindow = window;\n  const oldSelf = self;\n  const oldGlobal = globalThis;\n  const __globalsStorage = {};\n\n  const TO_MODIFY = [oldGlobalThis, oldWindow, oldSelf, oldGlobal];\n  const set = (k, v) => {\n    __globalsStorage[k] = v;\n    TO_MODIFY.forEach((target) => {\n      target[k] = v;\n    });\n  };\n  const proxyHandler = {\n    get(target, key, receiver) {\n      const fns = [\n        () => __globalsStorage[key],\n        () => Reflect.get(target, key, target),\n        () => target[key],\n      ];\n      const out = fns\n        .map((f) => {\n          try {\n            let out = f();\n            return out;\n          } catch (e) {\n            return undefined;\n          }\n        })\n        .find((f) => f !== undefined);\n      if (typeof out === \"function\") {\n        return out.bind(target);\n      }\n      return out;\n    },\n    set(target, key, value, receiver) {\n      try {\n        tc(() => _log(`[${contextType}] Setting ${key} to ${value}`));\n        set(key, value);\n        return Reflect.set(target, key, value, receiver);\n      } catch (e) {\n        _error(\"Error setting\", key, value, e);\n        try {\n          target[key] = value;\n          return true;\n        } catch (e) {\n          _error(\"Error setting\", key, value, e);\n        }\n        return false;\n      }\n    },\n    has(target, key) {\n      try {\n        return key in __globalsStorage || key in target;\n      } catch (e) {\n        _error(\"Error has\", key, e);\n        try {\n          return key in __globalsStorage || key in target;\n        } catch (e) {\n          _error(\"Error has\", key, e);\n        }\n        return false;\n      }\n    },\n    getOwnPropertyDescriptor(target, key) {\n      try {\n        if (key in __globalsStorage) {\n          return {\n            configurable: true,\n            enumerable: true,\n            writable: true,\n            value: __globalsStorage[key],\n          };\n        }\n        // fall back to the real globalThis\n        const desc = Reflect.getOwnPropertyDescriptor(target, key);\n        // ensure it's configurable so the with‑scope binding logic can override it\n        if (desc && !desc.configurable) {\n          desc.configurable = true;\n        }\n        return desc;\n      } catch (e) {\n        _error(\"Error getOwnPropertyDescriptor\", key, e);\n        return {\n          configurable: true,\n          enumerable: true,\n          writable: true,\n          value: undefined,\n        };\n      }\n    },\n\n    defineProperty(target, key, descriptor) {\n      try {\n        // Normalize descriptor to avoid mixed accessor & data attributes\n        const hasAccessor = \"get\" in descriptor || \"set\" in descriptor;\n\n        if (hasAccessor) {\n          // Build a clean descriptor without value/writable when accessors present\n          const normalized = {\n            configurable:\n              \"configurable\" in descriptor ? descriptor.configurable : true,\n            enumerable:\n              \"enumerable\" in descriptor ? descriptor.enumerable : false,\n          };\n          if (\"get\" in descriptor) normalized.get = descriptor.get;\n          if (\"set\" in descriptor) normalized.set = descriptor.set;\n\n          // Store accessor references for inspection but avoid breaking invariants\n          set(key, {\n            get: descriptor.get,\n            set: descriptor.set,\n          });\n\n          return Reflect.defineProperty(target, key, normalized);\n        }\n\n        // Data descriptor path\n        set(key, descriptor.value);\n        return Reflect.defineProperty(target, key, descriptor);\n      } catch (e) {\n        _error(\"Error defineProperty\", key, descriptor, e);\n        return false;\n      }\n    },\n  };\n\n  // Create proxies once proxyHandler is defined\n  const proxyWindow = new Proxy(oldWindow, proxyHandler);\n  const proxyGlobalThis = new Proxy(oldGlobalThis, proxyHandler);\n  const proxyGlobal = new Proxy(oldGlobal, proxyHandler);\n  const proxySelf = new Proxy(oldSelf, proxyHandler);\n\n  // Seed storage with core globals so lookups succeed inside `with` blocks\n  Object.assign(__globalsStorage, {\n    chrome,\n    browser,\n    window: proxyWindow,\n    globalThis: proxyGlobalThis,\n    global: proxyGlobal,\n    self: proxySelf,\n    document: oldWindow.document,\n  });\n\n  const __globals = {\n    chrome,\n    browser,\n    window: proxyWindow,\n    globalThis: proxyGlobalThis,\n    global: proxyGlobal,\n    self: proxySelf,\n    __globals: __globalsStorage,\n  };\n\n  __globals.contextId = contextId;\n  __globals.contextType = contextType;\n  __globals.module = undefined;\n  __globals.amd = undefined;\n  __globals.define = undefined;\n  __globals.importScripts = (...args) => {\n    _log(\"importScripts\", args);\n  };\n\n  return __globals;\n}\n\n\nif (typeof window !== 'undefined') {\n    window.buildPolyfill = buildPolyfill;\n}\n"
			  let newMap = JSON.parse(JSON.stringify(EXTENSION_ASSETS_MAP));
			  delete newMap[OPTIONS_PAGE_PATH];
			  const PASS_ON = Object.fromEntries(
			    Object.entries({
			      LOCALE_KEYS,
			      INJECTED_MANIFEST,
			      USED_LOCALE,
			      EXTENSION_ICON,
			      CURRENT_LOCATION,
			      OPTIONS_PAGE_PATH,
			      CAN_USE_BLOB_CSP,
			      ALL_PERMISSIONS,
			      ORIGIN_PERMISSIONS,
			      EXTENSION_PERMISSIONS,
			      SCRIPT_NAME,
			      _base64ToBlob,
			      _getMimeTypeFromPath,
			      _isTextAsset,
			      _createAssetUrl,
			      _matchGlobPattern,
			      _isWebAccessibleResource,
			      _log,
			      _warn,
			      _error,
			    }).map((i) => {
			      let out = [...i];
			      if (typeof i[1] === "function") {
			        out[1] = i[1].toString();
			      } else {
			        out[1] = JSON.stringify(i[1]);
			      }
			      return out;
			    })
			  );
			  _log(PASS_ON);
			  return `
			    ${Object.entries(PASS_ON)
			      .map(
			        (i) =>
			          `const ${i[0]} = ${i[1]};\nwindow[${JSON.stringify(i[0])}] = ${i[0]}`
			      )
			      .join("\n")}
			
			        _log("Initialized polyfill", {${Object.keys(PASS_ON).join(", ")}})
			        ${polyfillString.replaceAll("{{EXTENSION_ASSETS_MAP}}", `JSON.parse(unescape(atob("${btoa(encodeURIComponent(JSON.stringify(EXTENSION_ASSETS_MAP)))}")))`)}
			
			        // Initialize the polyfill context for options page
			        const polyfillCtx = buildPolyfill({ isOtherPage: true });
			        const APPLY_TO = [window, self, globalThis];
			        for (const obj of APPLY_TO) {
			            obj.chrome = polyfillCtx.chrome;
			            obj.browser = polyfillCtx.browser;
			            obj.INJECTED_MANIFEST = ${JSON.stringify(INJECTED_MANIFEST)};
			        }
			    `;
			}
			
			async function main() {
			  _log(`Initializing...`, performance.now());
			
			  if (typeof _initStorage === "function") {
			    try {
			      _initStorage()
			        .then(() => {
			          _log(`Storage initialized.`);
			        })
			        .catch((e) => {
			          _error("Error during storage initialization:", e);
			        });
			    } catch (e) {
			      _error("Error during storage initialization:", e);
			    }
			  }
			
			  _log(`Starting content scripts...`);
			
			  const currentUrl = window.location.href;
			  let shouldRunAnyScript = false;
			  _log(`Checking URL: ${currentUrl}`);
			
			  if (
			    CONTENT_SCRIPT_CONFIGS_FOR_MATCHING &&
			    CONTENT_SCRIPT_CONFIGS_FOR_MATCHING.length > 0
			  ) {
			    for (const config of CONTENT_SCRIPT_CONFIGS_FOR_MATCHING) {
			      if (
			        config.matches &&
			        config.matches.some((pattern) => {
			          try {
			            const regex = convertMatchPatternToRegExp(pattern);
			            if (regex.test(currentUrl)) {
			              return true;
			            }
			            return false;
			          } catch (e) {
			            _error(`Error testing match pattern "${pattern}":`, e);
			            return false;
			          }
			        })
			      ) {
			        shouldRunAnyScript = true;
			        _log(`URL match found via config:`, config);
			        break;
			      }
			    }
			  } else {
			    _log(`No content script configurations found in manifest data.`);
			  }
			
			  if (shouldRunAnyScript) {
			    let polyfillContext;
			    try {
			      polyfillContext = buildPolyfill({ isBackground: false });
			    } catch (e) {
			      _error(`Failed to build polyfill:`, e);
			      return;
			    }
			
			    _log(`Polyfill built. Executing combined script logic...`);
			    // async function executeAllScripts({chrome, browser, global, window, globalThis, self, __globals}, extensionCssData) {
			    await executeAllScripts.call(
			      polyfillContext.globalThis,
			      polyfillContext,
			      extensionCssData
			    );
			  } else {
			    _log(
			      `No matching content script patterns for this URL. No scripts will be executed.`
			    );
			  }
			
			  if (OPTIONS_PAGE_PATH) {
			    if (typeof _registerMenuCommand === "function") {
			      try {
			        _registerMenuCommand("Open Options", openOptionsPage);
			        _log(`Options menu command registered.`);
			      } catch (e) {
			        _error("Failed to register menu command", e);
			      }
			    }
			  }
			
			  if (POPUP_PAGE_PATH) {
			    if (typeof _registerMenuCommand === "function") {
			      try {
			        _registerMenuCommand("Open Popup", openPopupPage);
			        _log(`Popup menu command registered.`);
			      } catch (e) {
			        _error("Failed to register popup menu command", e);
			      }
			    }
			  }
			
			  _log(`Initialization sequence complete.`);
			}
			
			main()//.catch((e) => _error(`Error during script initialization:`, e));
			
			try {
			  const fnKey = "OPEN_OPTIONS_PAGE_" + String(SCRIPT_NAME).replace(/\s+/g, "_");
			  window[fnKey] = openOptionsPage;
			} catch (e) {}
			
			try {
			  const fnKey = "OPEN_POPUP_PAGE_" + String(SCRIPT_NAME).replace(/\s+/g, "_");
			  window[fnKey] = openPopupPage;
			} catch (e) {}
			
			
			})();
  // #endregion
  // #endregion
    // #endregion