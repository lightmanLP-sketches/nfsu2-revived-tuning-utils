#!/usr/bin/env python3
"""Works out what every Dyno slider means on every car, by running the game's own code.

    pip install pefile unicorn
    python3 src/meta/scripts/game_tuning.py path/to/SPEED2.EXE path/to/GLOBALB.BUN-or-.LZC

Both come from your own copy of the game (SPEED2.EXE v1.2 NA, see EXE_SHA256). They are only
read: nothing of them is copied into the repository but the resulting numbers. Writes
src/analyzer/analysis/game-tuning-data.ts.

The game keeps a slider as a byte, 100 for untouched. A car's value is
    default + (byte - 100) / 100 * span, held between a least and a most,
and the Dyno shows that on its own scale (0x5B3E40, 0x5B2800). Defaults, spans and limits
depend on the car and on the level of the part concerned, so they are read off by building
the car (0x5B4DC0) and asking for the shown value at different slider positions.
"""
from __future__ import annotations

import base64
import hashlib
import math
import struct
import sys
import zlib
from pathlib import Path

import pefile
from unicorn import UC_ARCH_X86, UC_MODE_32, Uc
from unicorn.x86_const import UC_X86_REG_ECX, UC_X86_REG_ESP, UC_X86_REG_FPCW, UC_X86_REG_FPSW, UC_X86_REG_FPTAG

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / "src/analyzer/analysis/game-tuning-data.ts"
EXE_SHA256 = "f9dd86c054878ce6276beb07c1fd61874f7a1e4bf1f241b084c65b73e24168a7"

# the game's functions and variables used here
LOAD_PARTS, SET_PARTS, BUILD_CAR, SHOWN_VALUE = 0x512C00, 0x5A64A0, 0x5B4DC0, 0x5B3E40
LEAST_SHOWN, MOST_SHOWN = 0x5B2BA0, 0x5B2BD0
PUSH_TABLE, CATCH_UP = 0x5B5AB0, 0x5B06A0
CAR_TYPES = 0x8A1CCC
# chunks of GLOBALB
CAR_CHUNK, PARTS_CHUNK = 0x34600, 0x80034A10
CAR_SIZE, PLAYER_CARS = 0x890, 31
# in a car's performance record
PARTS_AT, PHYSICS_AT, TUNING_AT, PUSH_AT = 0x2E0, 0x30, 0x374, 0x55C
SETUP_AT, SETUP_SIZE = 0x14, 41
PARTS_SIZE = 0x94
GEARS_AT, DRAG_AT, RADIUS_AT = 0x1D8, 0x290 - 0x30, (0x50 - 0x30, 0xB0 - 0x30)
REAR_SHARE_AT = 0x1F0 - 0x30

CATEGORIES = ["weight", "transmission", "nitrous", "engine", "turbo", "suspension", "brakes", "ecu", "tires", "aero"]
# the sliders by their place in the setup, with the part each belongs to
SLIDERS = 23
FIRST_GEAR, GEARS = 10, 6
ECU, TURBO, COLUMNS = 23, 24, 9
LEVELS = (1, 2, 3)
# whole numbers in the output
SCALE, TORQUE_SCALE = 1000, 10
MISSING = -0x8000

CARS_MEMORY, PARTS_MEMORY, CAR, STACK, RESULT, STOP = (0x20000000 + 0x1000000 * i for i in range(6))


def unpacked(data: bytes) -> bytes:
    """GLOBALB.LZC is the same file packed (JDLZ)."""
    if data[:4] != b"JDLZ":
        return data
    size, = struct.unpack_from("<I", data, 8)
    out = bytearray()
    at = 16
    kinds = shapes = 1
    while at < len(data) and len(out) < size:
        if kinds == 1:
            kinds = data[at] | 0x100
            at += 1
        if shapes == 1:
            shapes = data[at] | 0x100
            at += 1
        if kinds & 1:
            if shapes & 1:
                length, back = (data[at + 1] | (data[at] & 0xF0) << 4) + 3, (data[at] & 0x0F) + 1
            else:
                length, back = (data[at] & 0x1F) + 3, (data[at + 1] | (data[at] & 0xE0) << 3) + 17
            at += 2
            shapes >>= 1
            for _ in range(length):
                out.append(out[-back])
        else:
            out.append(data[at])
            at += 1
        kinds >>= 1
    return bytes(out)


def chunk_at(data: bytes, wanted: int) -> tuple[int, int]:
    at = 0
    while at + 8 <= len(data):
        kind, size = struct.unpack_from("<II", data, at)
        if kind == wanted:
            return at, size
        at += 8 + size
    raise SystemExit(f"no chunk {wanted:#x}: is this GLOBALB?")


class Game:
    def __init__(self, exe: bytes, globals_file: bytes) -> None:
        image = pefile.PE(data=exe, fast_load=True)
        base = image.OPTIONAL_HEADER.ImageBase
        self.cpu = Uc(UC_ARCH_X86, UC_MODE_32)
        self.cpu.mem_map(base, (image.OPTIONAL_HEADER.SizeOfImage + 0xFFFF) & ~0xFFFF)
        for section in image.sections:
            self.cpu.mem_write(base + section.VirtualAddress, section.get_data())
        for area in (CARS_MEMORY, PARTS_MEMORY, CAR, STACK, RESULT, STOP):
            self.cpu.mem_map(area, 0x200000)
        # the acceleration table and the catch-up option need more of the game and change no slider
        for unneeded in (PUSH_TABLE, CATCH_UP):
            self.cpu.mem_write(unneeded, b"\xc3")
        at, size = chunk_at(globals_file, CAR_CHUNK)
        # the records start on a multiple of 16
        self.cars = globals_file[at + 8 + (-(at + 8)) % 16:at + 8 + size]
        self.cpu.mem_write(CARS_MEMORY, self.cars)
        self.write(CAR_TYPES, CARS_MEMORY)
        at, size = chunk_at(globals_file, PARTS_CHUNK)
        self.cpu.mem_write(PARTS_MEMORY, globals_file[at:at + 8 + size])
        self.call(LOAD_PARTS, 0, PARTS_MEMORY)

    def write(self, at: int, value: int) -> None:
        self.cpu.mem_write(at, struct.pack("<I", value & 0xFFFFFFFF))

    def number(self, at: int) -> float:
        return struct.unpack("<f", self.cpu.mem_read(at, 4))[0]

    def call(self, function: int, this: int, *arguments: int) -> None:
        stack = STACK + 0x100000
        for argument in reversed(arguments):
            stack -= 4
            self.write(stack, argument)
        stack -= 4
        self.write(stack, STOP)
        for register, value in ((UC_X86_REG_ESP, stack), (UC_X86_REG_ECX, this), (UC_X86_REG_FPCW, 0x27F), (UC_X86_REG_FPTAG, 0xFFFF), (UC_X86_REG_FPSW, 0)):
            self.cpu.reg_write(register, value)
        self.cpu.emu_start(function, STOP)

    def name(self, car: int) -> str:
        return self.cars[car * CAR_SIZE:car * CAR_SIZE + 32].split(b"\0")[0].decode()

    def build(self, car: int, levels: dict[str, int], setup: list[int]) -> None:
        self.cpu.mem_write(CAR, bytes(0x1000))
        for i, part in enumerate(CATEGORIES):
            self.call(SET_PARTS, CAR + PARTS_AT, levels[part], i)
        self.build_block(car, bytes(self.cpu.mem_read(CAR + PARTS_AT, PARTS_SIZE)), setup)

    def build_block(self, car: int, parts: bytes, setup: list[int]) -> None:
        """A car from the parts as a save keeps them."""
        self.cpu.mem_write(CAR, bytes(0x1000))
        self.write(CAR, car)
        self.cpu.mem_write(CAR + PARTS_AT, parts)
        tuning = CAR + TUNING_AT
        # metric units, then where its parts and its physics are
        for offset, value in ((0, car), (4, 1), (8, CAR + PARTS_AT), (12, CAR + PHYSICS_AT)):
            self.write(tuning + offset, value)
        self.cpu.mem_write(tuning + SETUP_AT, bytes(setup))
        # an empty acceleration table: from 1 to 0 m/s
        self.cpu.mem_write(CAR + PUSH_AT + 4, struct.pack("<ff", 1, 0))
        self.call(BUILD_CAR, CAR, 0, 1, 1)

    def shown(self, slider: int, column: int = 0, function: int = SHOWN_VALUE) -> float:
        """What the Dyno shows for a slider (or its end), in metric units."""
        self.call(function, CAR + TUNING_AT, slider, column, 1)
        # the result is on the floating point stack: store it
        self.cpu.mem_write(STOP + 0x100, b"\xd9\x1d" + struct.pack("<I", RESULT))
        self.cpu.emu_start(STOP + 0x100, STOP + 0x106)
        return self.number(RESULT)

    def physics(self, offset: int) -> float:
        return self.number(CAR + PHYSICS_AT + offset)


STEP = 10
POSITIONS = (0, -100, 100, -STEP, STEP)


def rule(values: list[float], scale: int) -> list[int]:
    """[default, span, least, most] from the values at POSITIONS."""
    middle, low, high, before, after = values
    if any(math.isnan(value) for value in values):
        return [MISSING] * 4
    # one step can be cut short by a limit, not both
    span = max(middle - before, after - middle, key=abs) * 100 / STEP
    return [round(value * scale) for value in (middle, span, min(low, high), max(low, high))]


def numbers_of(game: Game, car: int) -> list[int]:
    out: list[int] = []

    def read(levels: dict[str, int], sliders: list[tuple[int, int]], scale: int) -> None:
        """The rules of sliders moved together (none of these change each other)."""
        columns: list[list[float]] = [[] for _ in sliders]
        for position in POSITIONS:
            setup = [100] * SETUP_SIZE
            for slider, column in sliders:
                setup[slider + column + (COLUMNS - 1 if slider == TURBO else 0)] = 100 + position
            game.build(car, levels, setup)
            for i, (slider, column) in enumerate(sliders):
                is_gear = FIRST_GEAR <= slider < FIRST_GEAR + GEARS
                columns[i].append(game.physics(GEARS_AT + 4 * (slider - FIRST_GEAR)) if is_gear else game.shown(slider, column))
        for (slider, column), values in zip(sliders, columns):
            numbers = rule(values, scale)
            if slider in (ECU, TURBO):
                # the graphs stop at ends of their own, which the shown value does not keep to
                numbers[2:] = [round(game.shown(slider, column, end) * scale) for end in (LEAST_SHOWN, MOST_SHOWN)]
            out.extend(numbers)

    for level in LEVELS:
        levels = dict.fromkeys(CATEGORIES, level)
        read(levels, [(slider, 0) for slider in range(SLIDERS) if not FIRST_GEAR <= slider < FIRST_GEAR + GEARS], SCALE)
        # a gear's limits depend on its neighbours, so one at a time
        for gear in range(GEARS):
            read(levels, [(FIRST_GEAR + gear, 0)], SCALE)
    for engine in (0, *LEVELS):
        for level in LEVELS:
            read(dict.fromkeys(CATEGORIES, 3) | {"engine": engine, "ecu": level}, [(ECU, column) for column in range(COLUMNS)], TORQUE_SCALE)
    for level in LEVELS:
        read(dict.fromkeys(CATEGORIES, 3) | {"turbo": level}, [(TURBO, column) for column in range(COLUMNS)], TORQUE_SCALE)
    return out


def body_of(game: Game, car: int) -> list[float]:
    """[drag in N per (m/s)², radius of the driven wheels in m]: the same whatever the parts."""
    game.build(car, dict.fromkeys(CATEGORIES, 3), [100] * SETUP_SIZE)
    rear = game.physics(REAR_SHARE_AT)
    front_radius, rear_radius = (game.physics(at) for at in RADIUS_AT)
    return [round(game.physics(DRAG_AT) * 1000, 4), round(front_radius * (1 - rear) + rear_radius * rear, 4)]


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    exe, globals_file = (Path(name).read_bytes() for name in sys.argv[1:])
    if hashlib.sha256(exe).hexdigest() != EXE_SHA256:
        sys.exit("this is not SPEED2.EXE v1.2 NA: the addresses here would be wrong")
    game = Game(exe, unpacked(globals_file))
    names = [game.name(car) for car in range(PLAYER_CARS)]
    bodies = [body_of(game, car) for car in range(PLAYER_CARS)]
    numbers: list[int] = []
    for car, name in enumerate(names):
        numbers += numbers_of(game, car)
        print(name, end=" ", flush=True)
    squeeze = zlib.compressobj(9, wbits=-15)
    packed = base64.b64encode(squeeze.compress(struct.pack(f"<{len(numbers)}h", *numbers)) + squeeze.flush()).decode()
    OUT.write_text(
        "// Generated by src/meta/scripts/game_tuning.py from the game's own code and data: do not edit.\n"
        "// Read it through game-tuning.ts, which says what the numbers are.\n\n"
        f"export const TUNED_CARS: readonly string[] = {names!r};\n\n"
        "/** Drag, N per (m/s)², and the driven wheels' radius, m, in the order of the cars. */\n"
        f"export const CAR_BODIES: readonly (readonly [number, number])[] = {bodies!r};\n\n"
        f"export const TUNING_NUMBERS =\n  '{packed}';\n"
    )
    print(f"\n{OUT.relative_to(REPO)}: {len(numbers)} numbers, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
