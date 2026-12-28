// The game's own English track names (TRACK_NAME_<id> and
// REVERSE_TRACK_NAME_<id>, from the English game language dump). The live feed's
// race.name is localized, so it is not safe for names or route identity; the
// track number in routeKey/track is locale-independent.

export const TRACK_NAMES: Readonly<Record<number, string>> = {
  4001: "Outer Ring", 4002: "Freeway West", 4003: "Freeway East", 4004: "Jackpot",
  4005: "Garibaldi Run", 4006: "Broad Street", 4011: "Freemont", 4012: "Providencia",
  4013: "Scenic Ride", 4014: "Resort Loop", 4015: "Lower Eastside", 4021: "City Hall",
  4022: "Switchback", 4023: "Shoreside", 4024: "Park Drive", 4041: "Dockside",
  4042: "Boxcar", 4043: "Smokestack", 4044: "Bayview Concrete", 4045: "Phoenix Steel",
  4061: "Observatory", 4062: "Bellavista", 4063: "Bayview Summit", 4081: "Palm Highway",
  4082: "Ambassador Ridge", 4083: "University Hill", 4084: "Marine & 25th", 4085: "Grandview Station",
  4086: "Woodbine Park", 4087: "12th & Arbutus", 4088: "Bayview International", 4090: "Outrun",
  4091: "Outrun", 4092: "Outrun", 4093: "Outrun", 4094: "Outrun",
  4095: "Outrun", 4096: "Outrun", 4097: "Outrun", 4098: "Outrun",
  4099: "Outrun", 4101: "Bayview Plaza", 4102: "Palomino & 16th", 4103: "South Junction",
  4104: "Upper Deck", 4105: "Blackcomb Way", 4106: "Cypress Bowl", 4107: "Marathon",
  4121: "Rockridge Cross", 4122: "Palm Hill", 4123: "Wall Center", 4124: "Tailgate",
  4125: "Sentinel Hill", 4126: "Black Tusk", 4127: "2nd & Bellevue", 4141: "Terminal & 2nd",
  4142: "Port Authority", 4143: "Waste Management", 4144: "Domestic Arrivals", 4145: "Broadway & Granville",
  4161: "Rollercoaster", 4162: "Eagleridge Estates", 4163: "The Chief", 4164: "Grouse Grind",
  4174: "Capilano Heights", 4175: "Hillside Manor", 4176: "Powerline", 4177: "Hollyburn Ridge",
  4178: "Lighthouse", 4179: "City Lights", 4201: "Bayview Bridge", 4211: "Central Station",
  4212: "Coastal Express", 4213: "Switching Yard", 4221: "South Runway", 4222: "Runway 15",
  4223: "Runway 9", 4301: "Parkade Drift 1", 4302: "Parkade Drift 2", 4303: "Parkade Drift 3",
  4304: "Parkade Drift 4", 4305: "Parkade Drift 5", 4306: "Parkade Drift 6", 4311: "Stadium Drift 1",
  4312: "Stadium Drift 2", 4313: "Stadium Drift 3", 4314: "Stadium Drift 4", 4315: "Stadium Drift 5",
  4401: "Tunnel Construction", 4402: "North Freeway", 4403: "Industrial Freeway", 4404: "Airport Freeway",
  4601: "Industrial Park Track 1", 4602: "Industrial Park Track 2", 4603: "Industrial Park Track 3", 4604: "Industrial Park Track 4",
  4605: "Parkade Track 1", 4606: "Parkade Track 2", 4607: "Parkade Track 3", 4608: "Parkade Track 4",
  4701: "Bayview Speedway Track 1", 4702: "Bayview Speedway Track 2", 4703: "Bayview Speedway Track 3", 4704: "Bayview Speedway Track 4",
  4705: "Bayview Speedway Track 5", 4711: "Airport Circuit Track 1", 4712: "Airport Circuit Track 2", 4713: "Airport Circuit Track 3",
  4714: "Airport Circuit Track 4", 4715: "Airport Circuit Track 5", 4716: "Airport Circuit Track 6",
};

export const REVERSE_NAMES: Readonly<Record<number, string>> = {
  4001: "Outer Ring Reverse", 4002: "Freeway West Reverse", 4003: "Freeway East Reverse", 4004: "Jackpot Reverse",
  4005: "Garibaldi Run Reverse", 4022: "Switchback Reverse", 4023: "Shoreside Reverse", 4024: "Park Drive Reverse",
  4061: "Observatory Reverse", 4062: "Bellavista Reverse", 4081: "Palm Highway Reverse", 4082: "Ambassador Ridge Reverse",
  4083: "University Hill Reverse", 4084: "Marine & 25th Reverse", 4086: "Woodbine Park Reverse", 4087: "12th & Arbutus Reverse",
  4088: "Bayview International Reverse", 4102: "Palomino & 16th Reverse", 4103: "South Junction Reverse", 4104: "Upper Deck Reverse",
  4106: "Cypress Bowl Reverse", 4107: "Marathon Reverse", 4123: "Wall Center Reverse", 4124: "Tailgate Reverse",
  4125: "Sentinel Hill Reverse", 4127: "2nd & Bellevue Reverse", 4162: "Eagleridge Estates Reverse", 4163: "4163 Reverse",
  4201: "4201 Reverse", 4202: "4202 Reverse", 4203: "4203 Reverse", 4211: "Central Station Reverse",
  4212: "Coastal Express Reverse", 4213: "Switching Yard Reverse", 4221: "South Runway Reverse", 4222: "Runway 15 Reverse",
  4223: "Runway 9 Reverse", 4401: "4401 Reverse", 4402: "4402 Reverse", 4403: "4403 Reverse",
  4404: "4404 Reverse", 4601: "Industrial Park Track 1 Reverse", 4602: "Industrial Park Track 2 Reverse", 4603: "Industrial Park Track 3 Reverse",
  4604: "Industrial Park Track 4 Reverse", 4605: "Parkade Track 1 Reverse", 4606: "Parkade Track 2 Reverse", 4607: "Parkade Track 3 Reverse",
  4608: "Parkade Track 4 Reverse", 4702: "Bayview Speedway Track 2 Reverse", 4703: "Bayview Speedway Track 3 Reverse", 4704: "Bayview Speedway Track 4 Reverse",
  4712: "Airport Circuit Track 2 Reverse", 4713: "Airport Circuit Track 3 Reverse", 4714: "Airport Circuit Track 4 Reverse", 4715: "Airport Circuit Track 5 Reverse",
};

/** The game's English track name for a track number, with its reverse name or suffix. */
export function canonicalTrackName(track: unknown, reverse = false, reverseSuffix = ' reverse'): string | null {
  const id = Number(track);
  if (!Number.isInteger(id)) return null;
  if (reverse) {
    const reverseName = REVERSE_NAMES[id];
    if (reverseName) return reverseName;
    const base = TRACK_NAMES[id];
    return base ? base + reverseSuffix : null;
  }
  return TRACK_NAMES[id] ?? null;
}

/** The track number inside the game's canonical route key "<map>:<track>:<f|r>". */
export function trackIdFromRouteKey(routeKey: unknown): number | null {
  if (typeof routeKey !== 'string' || !routeKey) return null;
  const parts = routeKey.split(':');
  if (parts.length < 2) return null;
  const id = Number(parts[1]);
  return Number.isInteger(id) ? id : null;
}

/** The game's English name for a canonical route key, or null when unknown. */
export function canonicalRouteName(routeKey: unknown, reverse?: boolean, reverseSuffix = ' reverse'): string | null {
  const id = trackIdFromRouteKey(routeKey);
  if (id === null) return null;
  const keyDirection = typeof routeKey === 'string' ? routeKey.split(':')[2] : '';
  const backwards = reverse !== undefined ? reverse : keyDirection === 'r';
  return canonicalTrackName(id, backwards, reverseSuffix);
}
