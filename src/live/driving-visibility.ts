import type { CarMessage } from './types';

/** The live overlay is for the driving HUD: hide it in menus, shops and photo/visual modes. */
export function shouldShowLiveOverlay(message: CarMessage | null): boolean {
  const phase = message?.state;
  if (!phase) return true;
  if (phase.world === false || phase.driving === false) return false;
  return !(phase.menu || phase.paused || phase.photo || phase.drone || phase.skate || phase.hudHidden);
}
