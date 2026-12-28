#!/usr/bin/env python3
"""Places the timing gates of free roam on the game's own streets.

    python3 src/meta/scripts/roam_gates.py path/to/TRACKS [path/to/MODPACKS/<pack>/TRACKS ...]

Each is a folder with ROUTESL4R<letter>/RoutesFreeRoam.bin: TRACKS of your own copy of the game for
Bayview, and one per city that nfsu2.xyz adds. Writes src/delta/roam/gates-data.ts: numbers only, the
two ends and the height of each gate. The game's files themselves are never copied into the repository.

A gate is a line straight across a street, away from crossings, so that a turn always lies inside
a stretch and never on its end. The same file always gives the same gates, in the same order: no
random numbers, ties are settled by coordinates. See context/history/0046-free-roam-delta.md.

What the file holds (context/history/0016-track-outline-findings.md has the points):

  0x34121   roads of 0x8C bytes, number at +0x0A, point count at +0x34, then points of 0x38 bytes
  0x34122   4 bytes, then joints of 0x20 bytes: a point of a road (+4, road +8) that meets a point
            of another road (+6, road +10)
"""
from __future__ import annotations

import heapq
import math
import struct
import sys
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from game_tracks import POINT, REPO, ROAD_HEAD, ROADS, chunk

OUT = REPO / "src/delta/roam/gates-data.ts"
# the open cities: what the feed calls each one, its folder, and the track number of free roam in it
# (context/history/0050-every-city-in-free-roam.md)
CITIES = (("bayview", "ROUTESL4RA", 4000), ("ug1", "ROUTESL4RO", 5002), ("rockport", "ROUTESL4RM", 6001), ("palmont", "ROUTESL4RP", 7001))
JOINTS, JOINT = 0x34122, 0x20
# m between the places looked at along a road
STEP = 8.0
# m of driving that two gates of one street are apart at least, and two with a crossing between them
APART = 350.0
APART_ROUND_A_CROSSING = 200.0
# m around a gate in which every road must run the same way
CLEAR = 24.0
SAME_WAY = math.cos(math.radians(20))
# m of height within which roads are on the same level
LEVEL = 4.0
# m between two lanes that still are one street
KERB = 3.0
# m a gate reaches past the road, for a car on the sidewalk
MARGIN = 4.0
# m from its nearest road past which a gate never reaches
WIDEST = 30.0


@dataclass(frozen=True)
class Place:
    x: float
    y: float
    z: float
    # unit vector along the road
    along: tuple[float, float]
    left: float
    right: float


def read_network(file: Path) -> tuple[dict[int, list[tuple[float, ...]]], list[tuple[int, int, int, int]]]:
    data = file.read_bytes()
    body, at = chunk(data, ROADS), 0
    roads: dict[int, list[tuple[float, ...]]] = {}
    while at + ROAD_HEAD <= len(body):
        number, = struct.unpack_from("<h", body, at + 0x0A)
        count, = struct.unpack_from("<H", body, at + 0x34)
        at += ROAD_HEAD
        points = []
        for point in range(at, at + count * POINT, POINT):
            x, y = struct.unpack_from("<ff", body, point)
            height, left, right = struct.unpack_from("<hHH", body, point + 0x12)
            points.append((x, y, height / 8, left / 256, right / 256))
        at += count * POINT
        roads[number] = points
    joints = chunk(data, JOINTS)[4:]
    met = [struct.unpack_from("<4H", joints, place + 4) for place in range(0, len(joints) - JOINT + 1, JOINT)]
    return roads, [(road_a, point_a, road_b, point_b) for point_a, point_b, road_a, road_b in met]


def places_of(roads: dict[int, list[tuple[float, ...]]]) -> tuple[list[Place], dict[tuple[int, int], int], list[tuple[int, int]]]:
    """Every road as places STEP apart, the place nearest to each of its points, and which places follow each other."""
    places: list[Place] = []
    at_point: dict[tuple[int, int], int] = {}
    follow: list[tuple[int, int]] = []
    for number, points in sorted(roads.items()):
        first = True
        for index, (a, b) in enumerate(zip(points, points[1:])):
            length = math.dist(a[:2], b[:2])
            if length < 0.01:
                at_point.setdefault((number, index), max(0, len(places) - 1))
                continue
            along = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
            parts = max(1, round(length / STEP))
            at_point[number, index] = len(places)
            for part in range(parts):
                share = part / parts
                x, y, z, left, right = (p + (q - p) * share for p, q in zip(a, b))
                if not first:
                    follow.append((len(places) - 1, len(places)))
                first = False
                places.append(Place(x, y, z, along, left, right))
        at_point[number, len(points) - 1] = len(places) - 1
    return places, at_point, follow


class Streets:
    """The places of all roads, with what is near each and how far it is to drive between them."""

    def __init__(self, file: Path) -> None:
        roads, joints = read_network(file)
        self.places, at_point, follow = places_of(roads)
        self.cells: dict[tuple[int, int], list[int]] = defaultdict(list)
        for index, place in enumerate(self.places):
            self.cells[self.cell(place.x, place.y)].append(index)
        self.links: dict[int, list[tuple[int, float]]] = defaultdict(list)
        for a, b in follow:
            self.link(a, b)
        for road_a, point_a, road_b, point_b in joints:
            a, b = at_point.get((road_a, point_a)), at_point.get((road_b, point_b))
            if a is not None and b is not None:
                self.link(a, b)
        # lanes next to each other are one street: changing from one to the other is not a way of its own
        for index in range(len(self.places)):
            for other, sideways in self.beside(index, STEP):
                if other > index and abs(sideways) <= self.reach(index, other):
                    self.link(index, other)

    @staticmethod
    def cell(x: float, y: float) -> tuple[int, int]:
        return math.floor(x / CLEAR), math.floor(y / CLEAR)

    def link(self, a: int, b: int) -> None:
        length = math.dist((self.places[a].x, self.places[a].y), (self.places[b].x, self.places[b].y))
        self.links[a].append((b, length))
        self.links[b].append((a, length))

    def near(self, index: int, radius: float) -> list[int]:
        """Places on the same level within a radius of at most CLEAR."""
        here = self.places[index]
        column, row = self.cell(here.x, here.y)
        return [
            other for i in (-1, 0, 1) for j in (-1, 0, 1) for other in self.cells.get((column + i, row + j), ())
            if abs(self.places[other].z - here.z) <= LEVEL
            and math.hypot(self.places[other].x - here.x, self.places[other].y - here.y) <= radius
        ]

    def beside(self, index: int, ahead: float) -> list[tuple[int, float]]:
        """Places level with this one, not more than half `ahead` in front or behind, and how far to the left they are."""
        here = self.places[index]
        out = []
        for other in self.near(index, CLEAR):
            place = self.places[other]
            x, y = place.x - here.x, place.y - here.y
            if abs(x * here.along[0] + y * here.along[1]) <= ahead / 2 and self.is_same_way(here, place):
                out.append((other, here.along[0] * y - here.along[1] * x))
        return out

    @staticmethod
    def is_same_way(a: Place, b: Place) -> bool:
        return abs(a.along[0] * b.along[0] + a.along[1] * b.along[1]) >= SAME_WAY

    def reach(self, a: int, b: int) -> float:
        """How far apart two places side by side may be and still share one street."""
        return max(self.places[a].left, self.places[a].right) + max(self.places[b].left, self.places[b].right) + KERB

    def is_clear(self, index: int) -> bool:
        here = self.places[index]
        return all(self.is_same_way(here, self.places[other]) for other in self.near(index, CLEAR))

    def gate(self, index: int) -> tuple[int, int, int, int, int] | None:
        """The line across the street at a place, from its right to its left end, in whole metres."""
        here = self.places[index]
        lanes = []
        for other, sideways in self.beside(index, STEP * 1.5):
            place = self.places[other]
            turned = place.along[0] * here.along[0] + place.along[1] * here.along[1] < 0
            left, right = (place.right, place.left) if turned else (place.left, place.right)
            lanes.append((sideways - right, sideways + left))
        low, high = -here.right, here.left
        for _ in lanes:
            for start, end in lanes:
                if start <= high + KERB and end >= low - KERB:
                    low, high = min(low, start), max(high, end)
        low, high = max(low - MARGIN, -WIDEST), min(high + MARGIN, WIDEST)
        # another street beside this one keeps its own ground
        for start, end in lanes:
            if start > high - MARGIN:
                high = min(high, start)
            if end < low + MARGIN:
                low = max(low, end)
        if high - low < 2 * MARGIN:
            return None
        ends = [(here.x - here.along[1] * side, here.y + here.along[0] * side) for side in (low, high)]
        return tuple(round(value) for value in (*ends[0], *ends[1], here.z))

    def within(self, start: int, limit: float, street: list[bool] | None = None) -> set[int]:
        """Every place that is less than `limit` metres of driving away; with `street`, without leaving its marked places."""
        found = {start: 0.0}
        queue = [(0.0, start)]
        while queue:
            driven, at = heapq.heappop(queue)
            if driven > found[at]:
                continue
            for other, length in self.links[at]:
                total = driven + length
                if street and not street[other]:
                    continue
                if total < limit and total < found.get(other, math.inf):
                    found[other] = total
                    heapq.heappush(queue, (total, other))
        return set(found)

    def gates(self) -> list[tuple[int, int, int, int, int]]:
        # from the middle of long clear parts to short ones, so that gates keep away from crossings
        clear = [self.is_clear(index) for index in range(len(self.places))]
        room = self.room(clear)
        order = sorted((index for index in range(len(self.places)) if clear[index]),
                       key=lambda index: (-min(10, room[index]), round(self.places[index].x), round(self.places[index].y), index))
        taken: set[int] = set()
        out = []
        for index in order:
            if index in taken:
                continue
            gate = self.gate(index)
            if gate:
                out.append(gate)
                taken |= self.within(index, APART, clear) | self.within(index, APART_ROUND_A_CROSSING)
        return sorted(out)

    def room(self, clear: list[bool]) -> list[int]:
        """How many links it is to the nearest place that is not clear."""
        steps = [0 if not is_clear else -1 for is_clear in clear]
        edge = [index for index, step in enumerate(steps) if step == 0]
        while edge:
            following = []
            for index in edge:
                for other, _ in self.links[index]:
                    if steps[other] < 0:
                        steps[other] = steps[index] + 1
                        following.append(other)
            edge = following
        return [step if step >= 0 else len(clear) for step in steps]


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    text = ""
    for city, folder, track in CITIES:
        files = [file for root in sys.argv[1:] if (file := Path(root) / folder / "RoutesFreeRoam.bin").exists()]
        if not files:
            sys.exit(f"{folder}/RoutesFreeRoam.bin is in none of the folders")
        gates = Streets(files[0]).gates()
        lines = ["      " + ", ".join(",".join(map(str, gate)) for gate in gates[at:at + 6]) + "," for at in range(0, len(gates), 6)]
        text += f"  {{\n    city: '{city}',\n    track: {track},\n    gates: [\n" + "\n".join(lines) + "\n    ],\n  },\n"
        print(f"{city}: {len(gates)} gates")
    OUT.write_text(
        "// Generated by src/meta/scripts/roam_gates.py from each city's own road network: do not edit.\n"
        "// Free roam's timing gates: x and y of the right end, x and y of the left end, height; whole metres.\n"
        "import type { RoamCity } from './RoamGates';\n\n"
        "export const ROAM_CITIES: readonly RoamCity[] = [\n" + text + "];\n", encoding="utf-8")


if __name__ == "__main__":
    main()
