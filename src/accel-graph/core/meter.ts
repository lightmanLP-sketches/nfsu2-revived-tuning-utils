// Accel meter: the three components of the car feed's acceleration vector.
// Nothing is modelled: the values are the feed's own `accel` (car axes:
// x forward, y left, z up, gravity left out).
export const FEED_EVENT = 'nfsu2-accel-feed';
const SMOOTH_MS = 90; // smoothing of the three numbers

export function createMeter() {
  const st = {
    disp: [0, 0, 0],
    dispAt: 0,
    lastSpeed: null as number | null,
    haveCar: false,
    lastCarAt: 0,
    seenFeed: false,
  };

  // The feed's acceleration vector. accel[0] alone is only the forward
  // component; the vector also has lateral (y) and vertical (z) ones.
  function accelVector(m: any, dt: number): number[] {
    const a = m.accel;
    if (Array.isArray(a)) {
      const v = [
        typeof a[0] === 'number' ? a[0] : 0,
        typeof a[1] === 'number' ? a[1] : 0,
        typeof a[2] === 'number' ? a[2] : 0,
      ];
      if (isFinite(v[0]) && isFinite(v[1]) && isFinite(v[2])) return v;
    }
    // Very old game without `accel`: fall back to the change of forward speed.
    const sp = typeof m.speedFwd === 'number' ? m.speedFwd
      : (typeof m.speed === 'number' ? m.speed : 0);
    const dv = (dt > 0 && st.lastSpeed !== null) ? (sp - st.lastSpeed) / dt : 0;
    st.lastSpeed = sp;
    return [dv, 0, 0];
  }

  function handleCarMessage(m: any): void {
    const now = performance.now();
    st.seenFeed = true;
    st.lastCarAt = now;

    const dt = typeof m.dt === 'number' ? m.dt : 0;

    if (!m.car) {
      st.haveCar = false;
      st.lastSpeed = null;
      return;
    }
    st.haveCar = true;

    if (typeof m.speedFwd === 'number') st.lastSpeed = m.speedFwd;

    const vec = accelVector(m, dt);
    const gap = now - st.dispAt;
    st.dispAt = now;
    const k = gap > 0 ? 1 - Math.exp(-gap / SMOOTH_MS) : 1;
    for (let i = 0; i < 3; i++) st.disp[i] += ((vec[i] || 0) - st.disp[i]) * k;
  }

  function read() {
    const idle = !st.haveCar && performance.now() - st.lastCarAt > 1000;
    const show = st.haveCar && st.seenFeed;
    return { show, idle, values: st.disp };
  }

  return { handleCarMessage, read };
}
