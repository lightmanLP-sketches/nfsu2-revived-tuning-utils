// Runs out in the site's built-in Telemetry recorder CSV columns (snake_case), the columns the Lap
// recorder file is a subset of. The analyzer already holds these columns, so
// only km/h is derived here; a column a run does not carry is left empty rather
// than filled with a guess.
  // column -> how to read it: a canonical column name, or a small function
  const HEAD = [
    ['time_s', 'time_s'],
    ['dt_s', 'dt_s'],
    ['frame', 'frame'],
    ['speed_kmh', (c, i) => (typeof c.speed_mps?.[i] === 'number' ? c.speed_mps[i] * 3.6 : '')],
    ['speed_mps', 'speed_mps'],
    ['rpm', 'rpm'],
    ['rpm_redline', 'rpm_redline'],
    ['gear', 'gear'],
    ['throttle', 'throttle'],
    ['brake', 'brake'],
    ['handbrake', 'handbrake'],
    ['clutch', 'clutch'],
    ['steer', 'steer'],
    ['steer_deg', 'steer_deg'],
    ['boost', 'boost'],
    ['nitrous', 'nitrous'],
    ['slip_deg', 'slip_deg'],
    ['pos_x', 'pos_x'],
    ['pos_y', 'pos_y'],
    ['pos_z', 'pos_z'],
    ['vel_x', 'vel_x'],
    ['vel_y', 'vel_y'],
    ['vel_z', 'vel_z'],
    ['accel_x', 'accel_x'],
    ['accel_y', 'accel_y'],
    ['accel_z', 'accel_z'],
    ['yaw', 'yaw'],
    ['pitch', 'pitch'],
    ['roll', 'roll'],
    ['distance_m', 'distance_m'],
    ['lap', 'lap'],
    ['lap_time_s', 'lap_time_s'],
    ['progress', 'progress'],
    ['drift_score', 'drift_score'],
    ['race_kind', 'race_kind'],
    ['car_model', 'car_model'],
  ];

  const numberText = (value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '';
    const rounded = Math.round(value * 1e6) / 1e6;
    return String(rounded === 0 ? 0 : rounded);
  };

  function fromRun(run) {
    const c = run.c;
    const rows = [];
    for (let i = 0; i < run.n; i++) {
      rows.push(HEAD.map(([, how]) => {
        if (typeof how === 'function') {
          const value = how(c, i);
          return typeof value === 'number' ? numberText(value) : value;
        }
        const value = c[how] ? c[how][i] : undefined;
        return typeof value === 'string' ? value : numberText(value);
      }));
    }
    return rows;
  }

  function fromRuns(runs) {
    const lines = [HEAD.map(([name]) => name).join(',')];
    const quote = (value) => {
      const text = String(value ?? '');
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    for (const run of runs) {
      for (const row of fromRun(run)) lines.push(row.map(quote).join(','));
    }
    return lines.join('\r\n') + '\r\n';
  }

const HEAD_NAMES = HEAD.map(([name]) => name);
export { HEAD_NAMES as HEAD, fromRun, fromRuns };
