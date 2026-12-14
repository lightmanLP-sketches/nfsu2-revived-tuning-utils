// The reference lap: which lap the gaps and charts are measured against, the
// choice saved per route, and the picker the pinned toolbar renders. S, the route
// and the segment lists are reassigned by app.ts, so they come in as getters; the
// selections that have to be dropped come in as setters.

type CreateReferenceLapDeps = {
  getS: any;
  getRouteId: any;
  getSEGS: any;
  getREF: any;
  getVALID: any;
  keep: any;
  setCornerCache: any;
  setZoom: any;
  setCursor: any;
  setClip: any;
  rebuild: any;
  render: any;
  toast: any;
  label: any;
  fastest: any;
  esc: any;
  fmtT: any;
};
export function createReferenceLap(deps: CreateReferenceLapDeps) {
  const {
    getS,
    getRouteId,
    getSEGS,
    getREF,
    getVALID,
    keep,
    setCornerCache,
    setZoom,
    setCursor,
    setClip,
    rebuild,
    render,
    toast,
    label,
    fastest,
    esc,
    fmtT,
  } = deps;

  const refState = () => {
    const k = getS().refs?.[getRouteId()];
    return k === 'none' ? 'none' : k && getSEGS().some((s) => s.key === k) ? 'lap' : 'auto';
  };
  function setRef(k) {
    const S = getS();
    S.refs = { ...S.refs };
    if (k) S.refs[getRouteId()] = k;
    else delete S.refs[getRouteId()];
    keep();
    setCornerCache(null);
    setZoom(null);
    setCursor(null);
    setClip(null);
    rebuild();
    render();
    toast(
      !k
        ? 'Reference: your fastest, picked automatically.'
        : k === 'none'
          ? 'No reference. Nothing is measured against one lap.'
          : 'Now comparing against ' + label(getREF()) + '.',
    );
  }
  const refSelect = () => {
    const st = refState(),
      fast = fastest(getVALID()),
      SEGS = getSEGS(),
      REF = getREF();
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
