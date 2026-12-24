// Content-only mount for the live overlay: no recorder panel, no overlay window,
// no menu or Live button. The target owns the container and its styling; this exposes
// the same live rendering/runtime as the overlay with only the parts on screen.
import { mountLive } from './index';
import type { LiveRuntime, LiveSetupOptions } from './types';

export function attachLiveContent(container: HTMLElement, options: Omit<LiveSetupOptions, 'embedded' | 'container' | 'panel' | 'button'> = {}): LiveRuntime {
  return mountLive({ ...options, embedded: true, container });
}
