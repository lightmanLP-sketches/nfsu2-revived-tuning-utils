// Shared answer to "is the game in the driving HUD right now?". Both the recorder
// panel and the live overlay use it so they hide together in menus, shops and
// photo/visual modes instead of each keeping its own guess.

export interface GameplayPhase {
  world?: unknown;
  driving?: unknown;
  menu?: unknown;
  paused?: unknown;
  photo?: unknown;
  drone?: unknown;
  skate?: unknown;
  hudHidden?: unknown;
}

export interface GameplayFeedMessage {
  state?: GameplayPhase | null;
}

export function shouldShowGameplayOverlay(message: GameplayFeedMessage | null | undefined): boolean {
  const phase = message?.state;
  if (!phase) return true;
  if (phase.world === false || phase.driving === false) return false;
  return !(phase.menu || phase.paused || phase.photo || phase.drone || phase.skate || phase.hudHidden);
}
