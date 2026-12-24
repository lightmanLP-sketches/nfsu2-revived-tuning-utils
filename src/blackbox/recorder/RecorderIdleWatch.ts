// Watches the throttle while recording and ends a take after the configured
// idle time once the car has actually moved under throttle.
import type { RecorderCarMessage, RecorderHooks, RecorderState } from './RecorderTypes';

export class RecorderIdleWatch {
  constructor(
    private readonly state: RecorderState,
    private readonly hooks: RecorderHooks,
    private readonly stop: () => void,
  ) {}

  watch(message: RecorderCarMessage): void {
    const state = this.state;
    const step = typeof message.time === 'number' && state.lastTime !== null
      ? Math.max(0, Math.min(0.25, message.time - state.lastTime))
      : 0;
    state.lastTime = typeof message.time === 'number' ? message.time : null;
    if (Number(message.throttle) > 0.05) {
      state.usedThrottle = true;
      state.idle = 0;
      return;
    }
    const current = message.state || {};
    if (current.paused || current.menu || current.countdown || current.cutscene || current.replay) return;
    state.idle += step;
    const limit = this.hooks.idleStopSeconds ? this.hooks.idleStopSeconds() : 0;
    if (!limit || (this.hooks.holdIdleStop && this.hooks.holdIdleStop())) return;
    if (state.usedThrottle && state.idle >= limit) {
      this.stop();
      this.hooks.onIdleStop?.();
    }
  }
}
