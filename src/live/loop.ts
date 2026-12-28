// The draw loop: in step with the screen, but drawing only when a new message has arrived
// ('Match the game'), or capped at 30 or 15 times a second. Runs only while open.
import { profiler } from '@nfsu2/common/diag/Profiler';
import type { CarMessage, LiveLoop, LiveSettings, LoopStats } from './types';

export interface LoopContext {
  state: LiveSettings;
  message: CarMessage | null;
  dirty: boolean;
  draw(): void;
}

export class DrawLoop implements LiveLoop {
  readonly stats: LoopStats = { draws: 0, ms: 0, looping: false };
  private readonly frameInterval: () => number;
  private lastDraw = 0;
  private lastFrameAt = 0;
  private timer = 0;
  private active = false;

  constructor(private readonly ctx: LoopContext) {
    this.frameInterval = () => (ctx.state.fps === 'game' ? 0 : 1000 / (Number(ctx.state.fps) || 30) - 3);
  }

  private schedule(): void {
    if (this.active && !this.timer) this.timer = requestAnimationFrame(this.frame);
  }

  private frame = (now: number): void => {
    this.timer = 0;
    const frameGap = this.lastFrameAt ? now - this.lastFrameAt : 0;
    this.lastFrameAt = now;
    if (__PROFILE__ && frameGap > 0 && frameGap < 5000) profiler.record('live.frame.gap', frameGap);
    if (!this.active) {
      this.stats.looping = false;
      return;
    }
    if (!this.ctx.state.open || !this.ctx.message || document.hidden) {
      this.stats.looping = false;
      return;
    }
    this.stats.looping = true;
    this.schedule();
    if (now - this.lastDraw < this.frameInterval()) return;
    if (!this.ctx.dirty) return;
    this.lastDraw = now;
    const startedAt = performance.now();
    if (__PROFILE__) profiler.time('live.draw', () => this.ctx.draw());
    else this.ctx.draw();
    this.stats.ms += performance.now() - startedAt;
    this.stats.draws++;
  };

  start(): void {
    this.active = true;
    this.stats.looping = true;
    this.schedule();
  }

  stop(): void {
    this.active = false;
    if (this.timer) cancelAnimationFrame(this.timer);
    this.timer = 0;
    this.stats.looping = false;
  }

  wake(): void {
    this.schedule();
  }

  running(): boolean {
    return this.active;
  }
}

export function createLoop(ctx: LoopContext): LiveLoop {
  return new DrawLoop(ctx);
}
