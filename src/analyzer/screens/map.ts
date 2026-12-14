// The track map card. It carries its own mode buttons, its own lap select and its
// own pin, so `mapModes` (per tab) and `pinned` live here; the selected lap and the
// shared cursor are owned by app.ts and reach this module as accessors.
export function createMaps(deps) {
  const {
    document,
    add,
    esc,
    label,
    htmlTable,
    refPoints,
    drawMap,
    fit,
    MODES,
    MAPKEY,
    nosBursts,
    nosTable,
    selected,
    circuit,
    repaint,
    getSEGS,
    getREF,
    getTab,
    getMapMode,
    setMapMode,
    getCursor,
    setCursor,
    getLinked,
    getMapLap,
    setMapLap,
  } = deps;

  /* every map carries its own controls */
  function mapCard(o, title) {
    const d = add(
      '<div class="card mapcard" style="margin-top:10px"><div class="maphead"><b>' +
        (title || 'Track map') +
        '</b><label class="pin"><input type="checkbox" class="pinmap"> Pin</label><select class="maplap" aria-label="Lap on the map">' +
        getSEGS().map((s) => '<option value="' + esc(s.key) + '">' + esc(label(s)) + '</option>').join('') +
        '</select></div><div class="seg"></div><canvas></canvas><div class="dim mapkey"></div><div class="mapextra"></div></div>',
    ).firstChild;
    const cv = d.querySelector('canvas'),
      seg = d.querySelector('.seg'),
      pick = d.querySelector('.maplap'),
      first = o();
    let mode = first.mode || 'speed',
      chosen = getTab() === 'charts' ? getMapMode() : mode,
      m;
    if (mapModes[getTab()]) chosen = mapModes[getTab()];
    const lapOf = (base) => getSEGS().find((s) => s.key === getMapLap()) || base.lap || getREF();
    const otherOf = (base, lap) =>
      base.other && base.other !== lap ? base.other : selected().find((s) => s !== lap) || getSEGS().find((s) => s !== lap);
    const height = () => {
      const pts = refPoints(),
        span = (i) => {
          const v = pts.map((p) => p[i]);
          return Math.max(...v) - Math.min(...v) || 1;
        },
        fitted = ((cv.clientWidth - 44) * span(1)) / span(0) + 56;
      const room = d.closest('.side')
        ? Math.min(
            560,
            innerHeight -
              (parseFloat(document.documentElement.style.getPropertyValue('--dockh')) || 60) -
              (innerWidth >= 1000 ? 170 : 380),
          )
        : 440;
      return Math.round(Math.max(230, Math.min(room, fitted)));
    };
    const paintMap = () => {
      const base = o(),
        lap = chosen === 'diff' ? base.lap || lapOf(base) : lapOf(base),
        other = otherOf(base, lap),
        H = height(),
        [g, w] = fit(cv, H);
      m = drawMap(g, 0, 0, w, H, { ...base, mode: chosen, lap, other, cursor: getCursor() });
    };
    const chrome = () => {
      const base = o();
      seg.innerHTML = Object.entries(MODES)
        .filter(([k]) => k !== 'diff' || getSEGS().length > 1)
        .map(
          ([k, v]) =>
            '<button data-mm="' +
            k +
            '"' +
            (k === chosen ? ' class="on"' : '') +
            '>' +
            (k === 'diff' ? 'Faster' : k === 'slip' ? 'Grip' : k === 'pedal' ? 'Pedals' : k === 'nos' ? 'NOS' : v) +
            '</button>',
        )
        .join('');
      pick.hidden = chosen === 'diff' || chosen === 'sect';
      pick.value = lapOf(base).key;
      const lap = chosen === 'diff' ? base.lap || lapOf(base) : lapOf(base),
        other = otherOf(base, lap);
      d.querySelector('.mapkey').innerHTML =
        chosen === 'diff'
          ? '<span class="sw" style="background:' +
            lap.color +
            '"></span>' +
            esc(label(lap)) +
            ' faster &nbsp; <span class="sw" style="background:' +
            other.color +
            '"></span>' +
            esc(label(other)) +
            ' faster'
          : MAPKEY[chosen] + (base.hits ? ' Crosses mark hard hits.' : '');
      d.querySelector('.mapextra').innerHTML =
        chosen !== 'nos'
          ? ''
          : nosBursts(lap).length
            ? htmlTable(nosTable([lap], true, true))
            : '<p>No nitrous was used on this ' + (circuit() ? 'lap' : 'run') + '.</p>';
    };
    seg.onclick = (e) => {
      const b = e.target.closest('[data-mm]');
      if (!b) return;
      e.stopPropagation();
      chosen = b.dataset.mm;
      mapModes[getTab()] = chosen;
      if (getTab() === 'charts') setMapMode(chosen);
      chrome();
      paintMap();
    };
    pick.onchange = (e) => {
      e.stopPropagation();
      setMapLap(pick.value);
      chrome();
      paintMap();
    };
    const pin = d.querySelector('.pinmap');
    pin.checked = !!d.closest('.side') && pinned;
    d.closest('.side')?.classList.toggle('pinned', pinned);
    pin.onchange = (e) => {
      e.stopPropagation();
      pinned = pin.checked;
      pin.closest('.side').classList.toggle('pinned', pinned);
      paintMap();
    };
    chrome();
    paintMap();
    cv.onpointermove = (e) => {
      const b = cv.getBoundingClientRect(),
        mx = e.clientX - b.left,
        my = e.clientY - b.top;
      let best = 900,
        bi = -1;
      for (const p of m.pts) {
        const q = m.P(p[0], p[1]),
          dd = (q[0] - mx) ** 2 + (q[1] - my) ** 2;
        if (dd < best) {
          best = dd;
          bi = p[2];
        }
      }
      if (bi >= 0) {
        setCursor(getREF().d[bi]);
        if (getLinked().length) repaint();
        else paintMap();
      }
    };
    return paintMap;
  }
  const mapModes = {};
  let pinned = false;

  return { mapCard };
}
