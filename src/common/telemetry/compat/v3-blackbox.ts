// v3-blackbox: the new Blackbox format. Base names come from the site's CSV
// snake_case spelling (`time_s`, `speed_mps`, `steer_deg`, ...) and our extra
// feed fields are added in the same snake_case style.
import type { SourceTable } from './canonical';
import { FormatAdapter } from './adapter';
import { SITE_CSV_SOURCE } from './site-csv';
import { JSONL_FIELDS } from './site-jsonl';

/** Our Blackbox extras (outer left), in v3 snake_case. */
export const BLACKBOX_EXTRAS_V3: SourceTable = {
  'car': ['car_present', 1],
  lights: ['lights', 1],
  'signals.left': ['signals_left', 1],
  'signals.right': ['signals_right', 1],
  'signals.hazards': ['signals_hazards', 1],
  'signals.gps': ['signals_gps', 1],
  'signals.lit': ['signals_lit', 1],
  'body.hood': ['body_hood', 1],
  'body.trunk': ['body_trunk', 1],
  'body.doorLeft': ['body_door_left', 1],
  'body.doorRight': ['body_door_right', 1],
  horn: ['horn', 1],
  'neon.on': ['neon_on', 1],
  'neon.color.0': ['neon_color_r', 1],
  'neon.color.1': ['neon_color_g', 1],
  'neon.color.2': ['neon_color_b', 1],
  'damage.on': ['damage_on', 1],
  'damage.dents': ['damage_dents', 1],
  'drift.on': ['drift_on', 1],
  'drift.handling': ['drift_handling', 1],
  'cruise.on': ['cruise_on', 1],
  'cruise.target': ['cruise_target', 1],
  'wheels.spin.0': ['wheel_spin_0', 1],
  'wheels.spin.1': ['wheel_spin_1', 1],
  'wheels.spin.2': ['wheel_spin_2', 1],
  'wheels.spin.3': ['wheel_spin_3', 1],
  'wheels.hotBrakes': ['wheel_hot_brakes', 1],
  'wheels.brakeGlow.0': ['wheel_brake_glow_0', 1],
  'wheels.brakeGlow.1': ['wheel_brake_glow_1', 1],
  'wheels.brakeGlow.2': ['wheel_brake_glow_2', 1],
  'wheels.brakeGlow.3': ['wheel_brake_glow_3', 1],
  'wheels.brakeTorque.0': ['wheel_brake_torque_0', 1],
  'wheels.brakeTorque.1': ['wheel_brake_torque_1', 1],
  'wheels.brakeTorque.2': ['wheel_brake_torque_2', 1],
  'wheels.brakeTorque.3': ['wheel_brake_torque_3', 1],
  'state.finished': ['state_finished', 1],
  'race.lapTime': ['race_lap_time', 1],
  'race.raceTime': ['race_time_s', 1],
  'events.impactDir.2': ['events_impact_dir_z', 1],
  'hydraulics.state': ['hydraulics_state', 1],
  'hydraulics.mode': ['hydraulics_mode', 1],
  'wheels.grip.0': ['wheel_grip_0', 1],
  'wheels.grip.1': ['wheel_grip_1', 1],
  'wheels.grip.2': ['wheel_grip_2', 1],
  'wheels.grip.3': ['wheel_grip_3', 1],
  'wheels.brakeTemp.0': ['brake_temp_fl', 1],
  'wheels.brakeTemp.1': ['brake_temp_fr', 1],
  'wheels.brakeTemp.2': ['brake_temp_rl', 1],
  'wheels.brakeTemp.3': ['brake_temp_rr', 1],
};

/** v3 write table: site snake names + our extras in snake_case. */
export const V3_BLACKBOX_SOURCE: SourceTable = {
  ...SITE_CSV_SOURCE,
  ...BLACKBOX_EXTRAS_V3,
};

export class V3BlackboxAdapter extends FormatAdapter {
  constructor() {
    super({
      id: 'v3-blackbox',
      version: 3,
      label: 'Blackbox v3 (site snake names + extras)',
      writeCsvSource: V3_BLACKBOX_SOURCE,
      writeJsonFields: [
        ...JSONL_FIELDS,
        ...Object.values(BLACKBOX_EXTRAS_V3)
          .filter(([name]) => !JSONL_FIELDS.some((field) => field.name === name))
          .map(([name, scale]) => ({ key: name, name, scale })),
      ],
      csvSignature: ['time_s', 'speed_mps', 'pos_x'],
    });
  }
}

/** v3 reads the official sets plus the legacy Blackbox feed names. */
export const v3BlackboxAdapter = new V3BlackboxAdapter();
