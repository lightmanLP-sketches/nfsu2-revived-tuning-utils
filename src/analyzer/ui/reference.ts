// The reference lap: which lap the gaps and charts are measured against, the
// choice saved per route, and the picker the pinned toolbar renders. The settings,
// the route and the segment lists travel in as `sel`; the zoom, cursor and clip
// that have to be dropped when the pick changes travel in as `viewState`.
import type { Sel, View } from '../contracts';

type CreateReferenceLapDeps = {
  keep: any;
  rebuild: any;
  render: any;
  toast: any;
  label: any;
  fastest: any;
  esc: any;
  fmtT: any;
  /** the settings, the route and the segment lists */
  sel: Sel;
  /** the zoom, cursor and clip the pick has to drop */
  viewState: View;
};
export function createReferenceLap(deps: CreateReferenceLapDeps) {
  const { viewState, sel, keep, rebuild, render, toast, label, fastest, esc, fmtT } = deps;

  const refState = () => {
    const k = sel.S.refs?.[sel.routeId];
    return k === 'none' ? 'none' : k && sel.SEGS.some((s) => s.key === k) ? 'lap' : 'auto';
  };
  function setRef(k) {
    const S = sel.S;
    S.refs = { ...S.refs };
    if (k) S.refs[sel.routeId] = k;
    else delete S.refs[sel.routeId];
    keep();
    sel.cornerCache = null;
    viewState.zoom = null;
    viewState.cursor = null;
    viewState.clip = null;
    rebuild();
    render();
    toast(
      !k
        ? 'Reference: your fastest, picked automatically.'
        : k === 'none'
          ? 'No reference. Nothing is measured against one lap.'
          : 'Now comparing against ' + label(sel.REF) + '.',
    );
  }
  const refSelect = () => {
    const st = refState(),
      fast = fastest(sel.VALID),
      SEGS = sel.SEGS,
      REF = sel.REF;
    return (
      '<label title="The lap that gaps and charts are measured against">Reference <select id="refsel"><option value="">Auto: fastest</option><option value="none"' +
      (st === 'none' ? ' selected' : '') +
      '>None</option>' +
      SEGS.map(
        (s) =>
          '<option value="' +
          esc(s.key) +
          '"' +
          (st === 'lap' && s === REF ? ' selected' : '') +
          '>' +
          esc(label(s)) +
          ' (' +
          (s.complete ? fmtT(s.time) : 'incomplete') +
          ')' +
          (s === fast ? ' ★' : '') +
          '</option>',
      ).join('') +
      '</select></label>'
    );
  };

  return { refState, setRef, refSelect };
}
