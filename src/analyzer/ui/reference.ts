// The reference lap: which lap the gaps and charts are measured against, the
// choice saved per route, and the picker the pinned toolbar renders. The settings,
// the route and the segment lists travel in as `sel`; the zoom, cursor and clip
// that have to be dropped when the pick changes travel in as `viewState`.
import type { Action, EscapeHtml, LabelText, SegmentPick, Sel, TimeText, View } from '../contracts';

type ReferenceLapDeps = {
  keep: Action;
  rebuild: Action;
  render: Action;
  toast: (text: string) => void;
  label: LabelText;
  fastest: SegmentPick;
  esc: EscapeHtml;
  fmtT: TimeText;
  /** the settings, the route and the segment lists */
  sel: Sel;
  /** the zoom, cursor and clip the pick has to drop */
  viewState: View;
};

/** Stores and renders the per-route reference lap choice. */
export class ReferenceLap {
  constructor(private readonly deps: ReferenceLapDeps) {}

  readonly refState = (): string => {
    const { sel } = this.deps;
    const k = sel.S.refs?.[sel.routeId as string];
    return k === 'none' ? 'none' : k && sel.SEGS.some((s) => s.key === k) ? 'lap' : 'auto';
  };

  readonly setRef = (k: string | null | undefined): void => {
    const { sel, viewState, keep, rebuild, render, toast, label } = this.deps;
    const S = sel.S;
    S.refs = { ...S.refs };
    if (k && sel.routeId) S.refs[sel.routeId] = k;
    else if (sel.routeId) delete S.refs[sel.routeId];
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
          : 'Now comparing against ' + (sel.REF ? label(sel.REF) : '') + '.',
    );
  };

  readonly refSelect = (): string => {
    const { sel, fastest, label, esc, fmtT } = this.deps;
    const st = this.refState();
    const fast = fastest(sel.VALID);
    const SEGS = sel.SEGS;
    const REF = sel.REF;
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
}
