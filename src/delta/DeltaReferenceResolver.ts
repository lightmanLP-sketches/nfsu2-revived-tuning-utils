// Chooses the lap a run is compared with: newest, picked lap, ideal builder
// result or the best matching route/start kind.
import type { DeltaIdealBuilder } from './DeltaIdealBuilder';
import type { DeltaLapStore } from './DeltaLapStore';
import type { DeltaRun } from './DeltaRaceTypes';

export class DeltaReferenceResolver {
  find(store: DeltaLapStore, ideals: DeltaIdealBuilder, run: DeltaRun): LapRecord | null {
    run.tag = 'best';
    const fits = (record: LapRecord): boolean => store.sameRoute(record, run) && store.startsHere(record, run);
    const loadLater = (record: LapRecord): void => {
      store.warm(record, () => {
        if (run.tag?.startsWith('best (loading')) {
          run.ref = null;
          run.looked = undefined;
        }
      });
    };
    const target = store.target;
    if (target.mode === 'newest') {
      const lap = store.refs
        .filter((record) => record.kind === 'lap' && !record.inv && store.sameRoute(record, run))
        .sort((a, b) => (b.when || 0) - (a.when || 0))[0];
      if (lap && !store.hot(lap)) {
        loadLater(lap);
        run.tag = 'best (loading your newest lap)';
      } else if (lap && fits(lap)) {
        run.tag = 'newest';
        return lap;
      }
    } else if (target.mode === 'ideal') {
      const key = run.car + '\u0001' + run.race;
      const signature = ideals.signatureFor(run);
      const current = ideals.current;
      if (current && current.key === key && current.sig === signature) {
        if (current.f && fits(current.f)) {
          run.tag = 'ideal';
          return current.f;
        }
      } else if (signature) {
        run.tag = 'best (making your ideal lap)';
        void ideals.ensure(run, () => {
          if (run.tag?.startsWith('best (making')) {
            run.ref = null;
            run.looked = undefined;
          }
        });
      }
    } else if (target.mode === 'pick' && target.pick) {
      const picked = store.refs.find((record) => record.id === target.pick);
      if (picked && !store.hot(picked) && store.sameRoute(picked, run)) {
        loadLater(picked);
        run.tag = 'best (loading the picked lap)';
      } else if (picked?.inv) {
        run.tag = 'best (picked lap was not clean)';
      } else if (picked && fits(picked)) {
        run.tag = 'picked';
        return picked;
      } else {
        run.tag = picked ? 'best (picked lap is for another car or race)' : 'best (picked lap was deleted)';
      }
    }
    const standing = run.rolling === false;
    const bests = store.refs.filter((record) => record.kind !== 'lap' && fits(record));
    const best = bests.find((record) => Boolean(record.ss) === standing) || bests[0] || null;
    if (best && run.tag === 'best') run.tag = best.ss ? 'standing best' : 'best';
    return best;
  }
}
