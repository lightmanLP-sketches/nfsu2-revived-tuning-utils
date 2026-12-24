// @ts-nocheck
// The overlay's ⚙ menu: What to show, How each part looks, Layout and look, then the
// Delta times section from the shared settings, and the sections add-ons bring.
// The menu opens beside the recorder's Live button, or beside the standalone live host.

export function menuHtml(PRESETS) {
  return `
    <div class="bxl-menu" hidden>
      <details class="bxl-sec" data-sec="parts"><summary>What to show</summary>
      <div class="bxl-presets">${Object.keys(PRESETS).map((n) => `<button type="button" data-p="${n}">${n}</button>`).join('')}</div>
      <label class="bxl-main"><input type="checkbox" data-nospeedo> No speedo (the game already shows one)</label>
      <div data-wlist></div>
      <div class="bxl-note">The delta and the braking point work in races only: in free roam they are left out (they still show while this menu is open, or while you drag or resize parts, so you can place them) and come back by themselves in a race.</div>
      </details>
      <details class="bxl-sec" data-sec="styles"><summary>How each part looks</summary>
      <label class="bxl-main"><input type="checkbox" data-bare> Values only (no headings such as DELTA, TIRES or THR)</label>
      <div data-slist></div>
      <div class="bxl-note">Picking a look also switches that part on, so the change shows.</div>
      </details>
      <details class="bxl-sec" data-sec="look"><summary>Layout and look</summary>
      <label>Parts <select data-layout><option value="stack">Stacked in one window</option><option value="free">Free: drag each part anywhere</option></select></label>
      <div class="bxl-presets" data-freeonly><button type="button" data-a="resetpos" title="Put every part back in one column, where the stacked overlay sits">Reset positions</button><button type="button" data-a="resetsize" title="Every part back to the same size">Same size</button></div>
      <label><input type="checkbox" data-borderless> Borderless (no frame, title on hover)</label>
      <label>Text edge <select data-outline><option value="off">Off</option><option value="normal">Normal</option><option value="strong">Strong (bright roads)</option></select></label>
      <label>Backing <input type="range" data-plate min="0" max="0.85" step="0.05" title="A dark plate behind each part, for reading over bright scenery"></label>
      <label>See-through <input type="range" data-alpha min="0.15" max="1" step="0.05"></label>
      <label data-twolabel><input type="checkbox" data-two> Two columns (wide)</label>
      <label title="Reverse the order of the parts: the dial moves to the bottom and the delta to the top"><input type="checkbox" data-reversed> Reversed layout (parts in reverse order)</label>
      <label>Refresh <select data-fps title="How often the overlay is drawn"><option value="game">Match the game</option><option value="30">At most 30 a second</option><option value="15">At most 15 a second</option></select></label>
      <div class="bxl-note" data-stacknote>Drag the overlay to move it (unlocked). Scroll over it (or drag the corner) to make it bigger or smaller; double-click it to reset the size. Too tall for your screen? Make it smaller, use Two columns, or the free layout.</div>
      <div class="bxl-note" data-freenote>Free layout: drag a part to move it, scroll over it to resize, double-click to reset its size. Parts never cover each other: one that grows moves the one below it down. Lock when done (the lock in the recorder\'s Live button, or Shift + the record key).</div>
      <div class="bxl-note bxl-tip"><b>Tip:</b> parts overlapping or cut off? Resize the overlay (or that part) by a tiny bit: one scroll over it is enough, and it lays itself out again.</div>
      </details>
      <div data-extra></div>
    </div>
    <canvas></canvas>
    <div class="bxl-grip" title="Resize"></div>`;
}

/** The part lists of What to show and How each part looks (again after an add-on adds a part). */
export function renderLists(ctx) {
  const { menu, WIDGETS, STYLES } = ctx;
  menu.querySelector('[data-wlist]').innerHTML = WIDGETS.map(([id, name]) => `<label><input type="checkbox" data-w="${id}" tabindex="-1"> ${name}</label>`).join('');
  menu.querySelector('[data-slist]').innerHTML = WIDGETS.filter(([id]) => STYLES[id]).map(([id, name]) => `<div class="bxl-wrow"><span>${name.replace(/:.*|\s*\(.*\)| to your best.*/g, '')}</span><select data-style="${id}" title="How this part looks">${STYLES[id].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>`).join('');
}

/** The shared Delta times section, and which sections are open (remembered). */
export function setUpSections(ctx) {
  const { menu, common, state } = ctx;
  if (common && ctx.deltaAvailable) common.mount(menu, { delta: true, sec: 'bxl-sec', sum: '', line: 'bxl-line', note: 'bxl-note', row: 'bxl-presets', sub: 'bxl-sub', divider: 'bxl-divider', credit: 'bxl-credit' }, () => ctx.placeMenu());
  // Delta times come first among the shared sections, then the add-ons' sections under them.
  { const ex = menu.querySelector('[data-extra]'); const ds = menu.querySelector('.bxc-delta'); if (ex && ds) ds.after(ex); }
  // Which menu sections are open is remembered.
  menu.querySelectorAll('.bxl-sec:not(.bx-common):not(.bxc-delta)').forEach((d) => {
    d.open = (state.sec || { parts: true })[d.dataset.sec] === true;
    d.addEventListener('toggle', () => {
      state.sec = Object.assign({}, state.sec, { [d.dataset.sec]: d.open });
      ctx.save();
      common?.refresh();
      ctx.placeMenu();
    });
  });
}

// The menu opens beside the recorder (where its ⚙ is): to the right when there is room,
// else to the left. Its offsets are relative to the overlay box and are refreshed when
// that box is dragged or resized, so the menu stays next to the recorder.
const MENU_W = 300;
export function placeMenu(ctx) {
  const { menu, box, panel } = ctx;
  if (menu.hidden) return;
  const b = box.getBoundingClientRect();
  const a = panel.getBoundingClientRect();
  const set = (n, v) => menu.style.setProperty(n, v, 'important');
  const need = Math.min(menu.scrollHeight + 4, window.innerHeight - 16);
  set('max-height', need + 'px');
  const right = a.right + 6 + MENU_W <= window.innerWidth - 8;
  const left = right ? a.right + 6 : a.left - 6 - MENU_W >= 8 ? a.left - 6 - MENU_W : window.innerWidth - MENU_W - 8;
  set('left', (left - b.left) + 'px');
  set('top', (Math.max(8, Math.min(a.top, window.innerHeight - need - 8)) - b.top) + 'px');
  set('bottom', 'auto');
}
