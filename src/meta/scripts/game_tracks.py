#!/usr/bin/env python3
"""Reads the roads' real widths and the races' barriers out of the game's own track files.

    python3 src/meta/scripts/game_tracks.py path/to/TRACKS [path/to/game-data ...]

A folder is either TRACKS of your own copy of the game, with its ROUTESL4R* folders, or a
collection with routes/tracks.tsv (race number, size, address of its Routes file),
routes/L4R*.bin, routes/tracks/<race>.bin and TRACKS/Paths<race>.bin. A map found in an
earlier folder is not read again. Writes src/analyzer/replay/game-tracks-data.ts: numbers
only, a place, a height and two widths per road point, the ends of each barrier, and for the
cities where their roads meet. The game's files themselves are never copied into the repository.

What the files hold (checked in SPEED2.EXE and against recordings, see
context/history/0016-0016-track-outline-findings.md):

  RoutesAll.bin   chunk 0x34121: roads of 0x8C bytes, the point count at +0x34, then points
                  of 0x38 bytes: x, y (float), height at +0x12 (1/8 m), and at +0x14 and
                  +0x16 how far the road reaches to the left and to the right (1/256 m)
  RoutesFreeRoam.bin (or the city's file in a collection) chunk 0x34122: 4 bytes, then joints of
                  0x20 bytes: a point of a road (+4, road +8) that meets a point of another road
                  (+6, road +10), by the roads' numbers (+0x0A in their heads)
  Paths<n>.bin    chunk 0x3414D: barriers of 0x24 bytes: x0 y0 x1 y1, the number of groups at
                  +0x11 and up to four group names (hashed) from +0x14: BARRIERS_<race>
"""
from __future__ import annotations

import base64
import re
import struct
import sys
import zlib
from dataclasses import dataclass
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "src/analyzer/replay/game-tracks-data.ts"
ROADS, JOINTS, BARRIERS = 0x34121, 0x34122, 0x3414D
ROAD_HEAD, POINT = 0x8C, 0x38
BARRIER, JOINT = 0x24, 0x20
# whole numbers in the output: places and heights in 1/8 m, widths in 1/4 m
PLACE, WIDTH = 8, 4
GROUPS = ("BARRIERS_%d", "PLAYER_BARRIERS_%d")
# the track number the game gives to driving around a whole city
FREE_ROAM = {"ROUTESL4RA": 4000, "ROUTESL4RO": 5002, "ROUTESL4RM": 6001, "ROUTESL4RP": 7001}
ORIGINAL_MAPS = {"ROUTESL4R" + letter for letter in "ABCDFGHR"}


@dataclass
class GameMap:
    name: str
    # the files its roads are in
    roads: list[Path]
    # race number: the file with its barriers, when there is one
    races: dict[int, Path | None]
    # the file of its free roam, for a city
    city: Path | None = None


def chunk(data: bytes, wanted: int, start: int = 0, end: int | None = None) -> bytes:
    end = len(data) if end is None else end
    while start + 8 <= end:
        kind, size = struct.unpack_from("<II", data, start)
        body = start + 8
        if kind == wanted:
            return data[body:body + size]
        if kind & 0x80000000:
            found = chunk(data, wanted, body, body + size)
            if found:
                return found
        start = body + size
    return b""


def name_hash(name: str) -> int:
    value = 0xFFFFFFFF
    for character in name.encode():
        value = (value * 33 + character) & 0xFFFFFFFF
    return value


def packed(kind: str, values: list[int]) -> str:
    squeeze = zlib.compressobj(9, wbits=-15)
    return base64.b64encode(squeeze.compress(struct.pack(f"<{len(values)}{kind}", *values)) + squeeze.flush()).decode()


def road_records(files: list[Path]) -> list[bytes]:
    """Every road once: the races' files repeat the roads they share."""
    found: dict[bytes, None] = {}
    for file in files:
        data = chunk(file.read_bytes(), ROADS)
        at = 0
        while at + ROAD_HEAD <= len(data):
            count, = struct.unpack_from("<H", data, at + 0x34)
            at += ROAD_HEAD
            found.setdefault(data[at:at + count * POINT])
            at += count * POINT
    return [record for record in found if record]


def course(record: bytes) -> tuple[bytes, ...]:
    """The places, heights and widths of a road's points."""
    return tuple(record[at:at + 8] + record[at + 0x12:at + 0x18] for at in range(0, len(record), POINT))


def joints(city: Path, records: list[bytes]) -> list[int]:
    """Where the roads open in free roam meet: road, point, other road, other point; roads by their place in `records`."""
    data = city.read_bytes()
    # the same road differs between files in what else its points say, not in where it goes
    places = {course(record): place for place, record in enumerate(records)}
    body, at = chunk(data, ROADS), 0
    roads: dict[int, int] = {}
    while at + ROAD_HEAD <= len(body):
        number, = struct.unpack_from("<h", body, at + 0x0A)
        count, = struct.unpack_from("<H", body, at + 0x34)
        at += ROAD_HEAD
        roads[number] = places[course(body[at:at + count * POINT])]
        at += count * POINT
    met = chunk(data, JOINTS)[4:]
    found = set()
    for place in range(0, len(met) - JOINT + 1, JOINT):
        point, other_point, road, other_road = struct.unpack_from("<4H", met, place + 4)
        # the file has most of them once from each side
        found.add(tuple(sorted(((roads[road], point), (roads[other_road], other_point)))))
    return [number for pair in sorted(found) for end in pair for number in end]


def road_numbers(records: list[bytes]) -> list[int]:
    """Per road its point count, then per point x, y and height as steps from the point before, and both widths in one number."""
    out: list[int] = []
    for record in records:
        out.append(len(record) // POINT)
        before = (0, 0, 0)
        for at in range(0, len(record), POINT):
            x, y = struct.unpack_from("<ff", record, at)
            height, left, right = struct.unpack_from("<hHH", record, at + 0x12)
            here = (round(x * PLACE), round(y * PLACE), height)
            sides = [min(255, round(side / 256 * WIDTH)) for side in (left, right)]
            both = sides[0] | sides[1] << 8
            out += [now - was for now, was in zip(here, before)] + [both - 0x10000 if both > 0x7FFF else both]
            before = here
    return out


def barriers(races: dict[int, Path | None]) -> tuple[list[int], dict[int, list[int]]]:
    """The ends of every barrier the races use, and which ones each race uses."""
    lines: dict[tuple[int, ...], int] = {}
    used: dict[int, list[int]] = {}
    for race, file in sorted(races.items()):
        if not file:
            continue
        data = chunk(file.read_bytes(), BARRIERS)
        wanted = {name_hash(name % race) for name in GROUPS}
        for at in range(0, len(data) - BARRIER + 1, BARRIER):
            groups = struct.unpack_from("<4I", data, at + 0x14)[:data[at + 0x11]]
            if wanted.isdisjoint(groups):
                continue
            ends = tuple(round(value * PLACE) for value in struct.unpack_from("<4f", data, at))
            used.setdefault(race, []).append(lines.setdefault(ends, len(lines)))
    return [number for ends in lines for number in ends], used


def game_maps(root: Path) -> list[GameMap]:
    """The maps of a copy of the game."""
    maps = []
    for folder in sorted(root.glob("ROUTESL4*")):
        races: dict[int, Path | None] = {int(found[1]): file for file in folder.iterdir() if (found := re.fullmatch(r"Paths(\d+)\.bin", file.name))}
        if races and (folder / "RoutesAll.bin").exists():
            city = folder / "RoutesFreeRoam.bin" if folder.name in FREE_ROAM else None
            maps.append(GameMap(folder.name, [folder / "RoutesAll.bin"], races, city))
    return maps


def collected_maps(root: Path) -> list[GameMap]:
    """The maps of a collection with a list of the races' files."""
    maps: dict[str, GameMap] = {}
    for line in (root / "routes/tracks.tsv").read_text().splitlines():
        number, _, address = line.split("\t")
        name = address.split("/")[-2]
        whole = root / "routes" / f"{name.removeprefix('ROUTES')}.bin"
        entry = maps.setdefault(name, GameMap(name, [whole] if whole.exists() else [], {}, whole if name in FREE_ROAM and whole.exists() else None))
        paths = root / f"TRACKS/Paths{number}.bin"
        entry.races[int(number)] = paths if paths.exists() else None
        if not whole.exists():
            entry.roads.append(root / f"routes/tracks/{number}.bin")
    return [maps[name] for name in sorted(maps)]


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    maps: dict[str, GameMap] = {}
    for root in map(Path, sys.argv[1:]):
        for entry in collected_maps(root) if (root / "routes/tracks.tsv").exists() else game_maps(root):
            maps.setdefault(entry.name, entry)
    text = ""
    for name, entry in maps.items():
        records = road_records(entry.roads)
        if not records:
            continue
        ends, used = barriers(entry.races)
        numbers = sorted({*entry.races, *([FREE_ROAM[name]] if name in FREE_ROAM else [])})
        per_race = ", ".join(f"{race}: '{packed('H', lines)}'" for race, lines in sorted(used.items()))
        text += (
            "  {\n"
            f"    tracks: [{', '.join(map(str, numbers))}],\n"
            f"    isOriginal: {'true' if name in ORIGINAL_MAPS else 'false'},\n"
            f"    roads: '{packed('h', road_numbers(records))}',\n"
            f"    barriers: '{packed('h', ends)}',\n"
            f"    barriersOf: {{ {per_race} }},\n"
            + (f"    freeRoam: {{ track: {FREE_ROAM[name]}, joints: '{packed('H', joints(entry.city, records))}' }},\n" if entry.city else "") +
            "  },\n"
        )
        print(f"{name}: {len(numbers)} races, {len(records)} roads, {len(ends) // 4} barriers")
    OUT.write_text(
        "// Generated by src/meta/scripts/game_tracks.py from the game's track files: do not edit.\n"
        "// Read it through game-tracks.ts, which says what the numbers are.\n"
        "import type { GameMapData } from './game-tracks';\n\n"
        "export const GAME_MAPS: readonly GameMapData[] = [\n" + text + "];\n"
    )
    print(f"{OUT.relative_to(REPO)}: {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
