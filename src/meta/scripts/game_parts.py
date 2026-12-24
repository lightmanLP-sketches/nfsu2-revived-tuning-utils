#!/usr/bin/env python3
"""What a car's fitted parts make of it, for src/analyzer/analysis/game-parts.ts.

A save says which of the shop's performance parts a car has, one flag each. A recording says only
how far each upgrade came. This runs the game's own car building (see game_tuning.py) on the parts
and writes two things to src/analyzer/analysis/game-parts-data.ts:

  - per group of sliders, for every combination of the parts that matter to it: the stage whose
    numbers (game-tuning-data.ts) the game then uses for every car, or none when it mixes stages
  - per car: the engine without its ECU and turbo screens touched (stock, all engine or ECU parts,
    turbo, Unique parts), the revs and gears per stage, the weight, and the stock gears

Usage: python3 src/meta/scripts/game_parts.py SPEED2.EXE GLOBALB.LZC
Needs: pip install unicorn pefile. The game's files are never part of the repository.
"""
from __future__ import annotations

import base64
import hashlib
import json
import struct
import sys
import zlib
from pathlib import Path

from game_tuning import (CAR, CATEGORIES, COLUMNS, ECU, EXE_SHA256, Game, GEARS_AT, LEAST_SHOWN, MOST_SHOWN, PARTS_AT, PHYSICS_AT, PLAYER_CARS, POSITIONS, SCALE,
                         PARTS_SIZE, REAR_SHARE_AT, REPO, SET_PARTS, SETUP_SIZE, TURBO, rule, unpacked)

OUT = REPO / "src/analyzer/analysis/game-parts-data.ts"
FLAGS_AT, UNIQUES_AT = 0x50, 0x28
CURVE_AT, REVS_AT, MASS_AT, FINAL_DRIVE_AT = 0x200, 0x1F0, 0x110, 0x1B8
TORQUE_SCALE, SHARE_SCALE, MASS_SCALE = 50, 10000, 10
SAME = 0.0021
#: sliders of a kind, by their place in the setup, and the flags that can matter to them
GROUPS: dict[str, tuple[list[int], range]] = {
    "geometry": ([0, 1, 3, 4, 5, 7], range(29, 38)),
    "sway": ([2, 6], range(29, 38)),
    "steering": ([8], range(35, 37)),
    "transmission": ([9], range(6, 12)),
    "nitrous": ([16, 17], range(12, 15)),
    "brakes": ([18], range(38, 45)),
    "tires": ([19, 20], range(53, 56)),
    "front_downforce": ([21], range(56, 68)),
    "rear_downforce": ([22], range(56, 68)),
    "turbo": ([TURBO], range(26, 29)),
    "engine": ([ECU], range(15, 26)),
    "ecu": ([ECU], range(45, 53)),
}
ENGINE_FLAGS, ECU_FLAGS, WEIGHT_FLAGS, FULL_TURBO = range(15, 26), range(45, 53), range(0, 6), 28
#: the steering without the last part of a stage 3 suspension: between two stages, and what most tuned cars have
STEERING, HALF_STEERING_FLAGS = 8, {35}
#: enough different cars for the engine's two thousand combinations
SOME_CARS = (0, 3, 9, 13, 21, 25, 28, 30)
UNTOUCHED, MOVED = [100] * SETUP_SIZE, [60] * SETUP_SIZE


class Parts(Game):
    """The game's car building from a save's part flags instead of whole stages."""

    def build_from(self, car: int, flags: set[int], uniques: tuple[int, ...] = (), setup: list[int] = UNTOUCHED) -> None:
        block = bytearray(PARTS_SIZE)
        for flag in flags:
            block[FLAGS_AT + flag] = 1
        for part in uniques:
            block[UNIQUES_AT + 4 * part] = 1
        self.build_block(car, bytes(block), setup)

    def pure(self, level: int) -> set[int]:
        """The flags of one whole stage."""
        self.cpu.mem_write(CAR, bytes(0x1000))
        for i in range(len(CATEGORIES)):
            self.call(SET_PARTS, CAR + PARTS_AT, level, i)
        flags = bytes(self.cpu.mem_read(CAR + PARTS_AT + FLAGS_AT, PARTS_SIZE - FLAGS_AT))
        return {i for i, is_fitted in enumerate(flags) if is_fitted}

    def readings(self, sliders: list[int]) -> list[float]:
        return [self.shown(slider, column, function) if function else self.shown(slider, column)
                for slider in sliders for column in (range(COLUMNS) if slider in (ECU, TURBO) else (0,))
                for function in (None, LEAST_SHOWN, MOST_SHOWN)]

    def floats(self, at: int, count: int) -> list[float]:
        return list(struct.unpack(f"<{count}f", self.cpu.mem_read(CAR + PHYSICS_AT + at, 4 * count)))

    def torque(self) -> list[float]:
        return [value * 1000 for value in self.floats(CURVE_AT, COLUMNS)]


def is_same(a: list[float], b: list[float], margin: float = SAME) -> bool:
    return all((x != x and y != y) or abs(x - y) < margin for x, y in zip(a, b))


def stages_of(game: Parts, name: str) -> str:
    """A character per combination of the group's flags (the first flag is the lowest bit)."""
    sliders, flags = GROUPS[name]
    cars = SOME_CARS if name == "engine" else range(PLAYER_CARS)
    # the ECU's numbers also follow the engine, so each is tried with the other at its best
    around = game.pure(3) - set(flags) if name in ("ecu", "engine") else set()
    margin = 0.06 if name in ("ecu", "engine", "turbo") else SAME
    whole = []
    for level in range(4):
        fitted = game.pure(level) & set(flags) | around if level else around
        rows = []
        for car in cars:
            game.build_from(car, fitted, (), MOVED)
            rows.append(game.readings(sliders) + (game.floats(REVS_AT + 4, 2) if name == "ecu" else []))
        whole.append(rows)
    out = []
    for combination in range(1 << len(flags)):
        fitted = {flag for i, flag in enumerate(flags) if combination >> i & 1} | around
        levels = {0, 1, 2, 3}
        for i, car in enumerate(cars):
            game.build_from(car, fitted, (), MOVED)
            now = game.readings(sliders) + (game.floats(REVS_AT + 4, 2) if name == "ecu" else [])
            levels = {level for level in levels if is_same(now, whole[level][i], margin)}
            if not levels:
                break
        out.append(str(max(levels)) if levels else ".")
    return "".join(out)


def numbers_of(game: Parts, car: int) -> list[int]:
    def gain(flags: set[int], uniques: tuple[int, ...] = ()) -> list[int]:
        game.build_from(car, flags, uniques)
        return [round((now - before) * TORQUE_SCALE) for now, before in zip(game.torque(), stock)]

    game.build_from(car, set())
    stock = game.torque()
    [mass] = game.floats(MASS_AT, 1)
    idle = round(game.floats(REVS_AT, 1)[0])
    out = [round(value * TORQUE_SCALE) for value in stock]
    out += gain(set(ENGINE_FLAGS)) + gain({FULL_TURBO})
    out += gain(set(), (CATEGORIES.index("engine"),)) + gain(set(), (CATEGORIES.index("turbo"),))
    out.append(idle)
    for level in range(4):
        game.build(car, dict.fromkeys(CATEGORIES, level), UNTOUCHED)
        out += [round(value) for value in game.floats(REVS_AT + 4, 2)]
        out.append(sum(ratio > 0 for ratio in game.floats(GEARS_AT, 6)))
    out.append(round(mass * 1000 * MASS_SCALE))
    for flag in WEIGHT_FLAGS:
        game.build_from(car, {flag})
        out.append(round((1 - game.floats(MASS_AT, 1)[0] / mass) * SHARE_SCALE))
    game.build_from(car, set(), (CATEGORIES.index("weight"),))
    out.append(round((1 - game.floats(MASS_AT, 1)[0] / mass) * SHARE_SCALE))
    out.append(round(game.physics(REAR_SHARE_AT) * SHARE_SCALE))
    game.build_from(car, set())
    out += [round(ratio * SCALE) for ratio in game.floats(GEARS_AT, 6) + game.floats(FINAL_DRIVE_AT, 1)]
    steering = []
    for position in POSITIONS:
        game.build_from(car, HALF_STEERING_FLAGS, (), [100] * STEERING + [100 + position] + [100] * (SETUP_SIZE - STEERING - 1))
        steering.append(game.shown(STEERING))
    return out + rule(steering, SCALE)


def shares_of(game: Parts) -> dict[str, float]:
    """How much of all the engine (or ECU) parts each one gives; the same for every car. The sum stops at 1."""
    game.build_from(0, set())
    stock = game.torque()[4]
    game.build_from(0, set(ENGINE_FLAGS))
    whole = game.torque()[4] - stock
    shares = {}
    for flag in (*ENGINE_FLAGS, *ECU_FLAGS):
        game.build_from(0, {flag})
        shares[str(flag)] = round((game.torque()[4] - stock) / whole, 2)
    return shares


def squeezed(data: bytes) -> str:
    squeeze = zlib.compressobj(9, wbits=-15)
    return base64.b64encode(squeeze.compress(data) + squeeze.flush()).decode()


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    exe, globals_file = (Path(name).read_bytes() for name in sys.argv[1:])
    if hashlib.sha256(exe).hexdigest() != EXE_SHA256:
        sys.exit("this is not SPEED2.EXE v1.2 NA: the addresses here would be wrong")
    game = Parts(exe, unpacked(globals_file))
    stages = {}
    for name in GROUPS:
        stages[name] = stages_of(game, name)
        print(name, sum(stage != "." for stage in stages[name]), "of", len(stages[name]), "combinations are one stage", flush=True)
    rows = [numbers_of(game, car) for car in range(PLAYER_CARS)]
    numbers = [value for row in rows for value in row]
    firsts = {name: flags[0] for name, (_, flags) in GROUPS.items()}
    OUT.write_text(
        "// Generated by src/meta/scripts/game_parts.py from the game's own code and data: do not edit.\n"
        "// Read it through game-parts.ts, which says what the numbers are.\n\n"
        f"export const FIRST_FLAGS: Readonly<Record<string, number>> = {json.dumps(firsts)};\n"
        f"export const FLAG_SHARES: Readonly<Record<string, number>> = {json.dumps(shares_of(game))};\n"
        f"export const NUMBERS_PER_CAR = {len(rows[0])};\n\n"
        f"export const STAGES =\n  '{squeezed(json.dumps(stages).encode())}';\n\n"
        f"export const PART_NUMBERS =\n  '{squeezed(struct.pack(f'<{len(numbers)}h', *numbers))}';\n"
    )
    print(f"{OUT.relative_to(REPO)}: {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
