// Tracks whose game display name already says "reverse" when raced backwards.
// The game's track_name asks localized REVERSE_TRACK_NAME_<track> first and
// falls back to TRACK_NAME_<track> only when that key does not exist
// (revived-web/runtime/discord.c). Track numbers are locale-independent, so
// this is the reliable check for localized names; IDs from
// nfsu2-re/docs/dumps/language_english.txt.
const REVERSE_NAMED_TRACKS = new Set<number>([
  4001, 4002, 4003, 4004, 4005, 4022, 4023, 4024,
  4061, 4062, 4081, 4082, 4083, 4084, 4086, 4087,
  4088, 4102, 4103, 4104, 4106, 4107, 4123, 4124,
  4125, 4127, 4162, 4163, 4201, 4202, 4203, 4211,
  4212, 4213, 4221, 4222, 4223, 4401, 4402, 4403,
  4404, 4601, 4602, 4603, 4604, 4605, 4606, 4607,
  4608, 4702, 4703, 4704, 4712, 4713, 4714, 4715,
]);

/** True when the game has a localised reverse display name for this track. */
export function hasLocalizedReverseName(track: unknown): boolean {
  const id = Number(track);
  return Number.isInteger(id) && REVERSE_NAMED_TRACKS.has(id);
}
