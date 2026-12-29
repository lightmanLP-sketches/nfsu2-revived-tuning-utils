// window.SLPTuningUtils_NFSU2Live: public add-on surface for the live overlay.
import { addPage, renderLists } from './menu';
import type { AddonPartDefinition, LiveRuntime } from './types';

export interface LiveAddonApi {
  addPart(part: AddonPartDefinition): void;
  locked(value?: boolean): boolean;
}

export function installAddonApi(ctx: LiveRuntime, publish = true): LiveAddonApi {
  const { state } = ctx;

  const api: LiveAddonApi = {
    addPart(part: AddonPartDefinition): void {
      const extra = ctx.catalog.registerAddon(part);
      if (!extra) return;
      if (part.fullBox) ctx.FULL.add(part.id);
      if (part.section) addPage(ctx, part.section);
      ctx.EXTRA.push(extra);
      renderLists(ctx);
      ctx.changed();
    },
    locked(value?: boolean): boolean {
      if (value === undefined) return state.open && state.locked;
      if (!state.open) return false;
      state.locked = Boolean(value);
      if (state.locked) ctx.settings?.close();
      ctx.changed();
      return state.locked;
    },
  };
  if (publish) (window as Window & { SLPTuningUtils_NFSU2Live?: LiveAddonApi }).SLPTuningUtils_NFSU2Live = api;
  return api;
}
