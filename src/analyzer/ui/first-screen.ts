// What the first screen after loading needs and nobody has worked out yet. Every part of it is kept once
// known, so asking for it here, a part at a time, takes it out of the drawing, which cannot stop halfway.
import { prepareGameTrack } from '../replay/game-tracks';

type FirstScreenDeps = {
  /** gives the page its turn once this frame's share is used up */
  breathe: () => Promise<void>;
  isTorn: () => boolean;
  /** the numbers of the tracks the reference lap was driven on */
  tracks: () => number[];
  /** the parts in the order they build on each other */
  parts: () => (() => unknown)[];
  /** the road of the maps, last as it needs most of the others */
  road: () => Iterable<unknown>;
};

export async function prepareFirstScreen({ breathe, isTorn, tracks, parts, road }: FirstScreenDeps): Promise<void> {
  for (const track of tracks()) {
    if (isTorn()) return;
    await prepareGameTrack(track, breathe);
  }
  const ready = parts();
  if (!ready.length) return;
  for (const part of ready) {
    if (isTorn()) return;
    part();
    await breathe();
  }
  for (const _step of road()) {
    if (isTorn()) return;
    await breathe();
  }
}
