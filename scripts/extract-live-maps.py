#!/usr/bin/env python3
"""Download the live nfsu2.xyz TRACKMAP textures and export them as PNG.

The default output keeps only the bright track route (including alternate /
bypass strokes painted on the same texture) and drops the city/menu backdrop.
Pass --raw to export the full unfiltered map image instead.

Scratch downloads and outputs go under .tmp/ by default; no game binaries are
written into tracked directories.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import io
import json
import math
import pathlib
import struct
import urllib.request

from PIL import Image, ImageDraw
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
CATALOG = ROOT / "context/game-docs/map-data-export/catalog.json"
BASE_URL = "https://nfsu2.xyz/data"
DXT_FOURCCS = {b"DXT1", b"DXT3", b"DXT5"}
P8_COMPRESSION = 0x08
RAW_PLATFORM_FORMAT = 21


def magic_chunks(data: bytes, start: int, end: int):
    offset = start
    while offset + 8 <= end:
        chunk_id, size = struct.unpack_from("<II", data, offset)
        body = offset + 8
        if body + size > end:
            return
        yield chunk_id, body, size
        offset = body + size


def texture_packs(data: bytes, start: int, end: int, depth: int = 0):
    if depth > 4:
        return
    for chunk_id, body, size in magic_chunks(data, start, end):
        if chunk_id == 0xB3300000:
            yield body, body + size
        elif chunk_id & 0x80000000:
            yield from texture_packs(data, body, body + size, depth + 1)


def parse_tpk(data: bytes, start: int, end: int):
    info = pixel_data = None
    for chunk_id, body, size in magic_chunks(data, start, end):
        if chunk_id == 0xB3310000:
            info = (body, body + size)
        elif chunk_id == 0xB3320000:
            pixel_data = (body, body + size)
    if not info or not pixel_data:
        return
    entries = platforms = pixels = None
    for chunk_id, body, size in magic_chunks(data, info[0], info[1]):
        if chunk_id == 0x33310004:
            entries = (body, size)
        elif chunk_id == 0x33310005:
            platforms = (body, size)
    for chunk_id, body, size in magic_chunks(data, pixel_data[0], pixel_data[1]):
        if chunk_id == 0x33320002:
            pixels = (body + 0x7F) & ~0x7F
    if not entries or pixels is None:
        return
    for index in range(entries[1] // 0x7C):
        entry = entries[0] + index * 0x7C
        name = data[entry + 0x0C : entry + 0x24].split(b"\0")[0].decode("latin1")
        img_off, pal_off, img_size, pal_size, base_size = struct.unpack_from("<5I", data, entry + 0x30)
        width, height = struct.unpack_from("<HH", data, entry + 0x44)
        compression = data[entry + 0x4A]
        platform = platforms[0] + index * 0x20 if platforms else None
        fourcc = data[platform + 0x14 : platform + 0x18] if platform else b""
        platform_format = struct.unpack_from("<I", data, platform + 0x14)[0] if platform else 0
        yield {
            "name": name,
            "width": width,
            "height": height,
            "compression": compression,
            "fourcc": fourcc,
            "platform_format": platform_format,
            "img_off": img_off,
            "img_size": img_size,
            "base_size": base_size,
            "pixels": pixels,
        }


def decode_dxt(data: bytes, entry: dict) -> Image.Image:
    level = data[entry["pixels"] + entry["img_off"] : entry["pixels"] + entry["img_off"] + entry["base_size"]]
    width, height = entry["width"], entry["height"]
    header = bytearray(128)
    header[0:4] = b"DDS "
    struct.pack_into("<7I", header, 4, 124, 0x81007, height, width, len(level), 0, 1)
    struct.pack_into("<2I", header, 76, 32, 4)
    header[84:88] = entry["fourcc"]
    struct.pack_into("<I", header, 108, 0x1000)
    return Image.open(io.BytesIO(bytes(header) + level)).convert("RGBA")


def decode_raw_rgba(data: bytes, entry: dict) -> Image.Image:
    width, height = entry["width"], entry["height"]
    offset = entry["pixels"] + entry["img_off"]
    raw = data[offset : offset + width * height * 4]
    # The uncompressed platform payload is BGRA/XRGB; alpha is not stored.
    image = Image.frombuffer("RGBA", (width, height), raw, "raw", "BGRA", 0, 1)
    return image.convert("RGB")


def extract_texture(data: bytes) -> Image.Image | None:
    for pack_start, pack_end in texture_packs(data, 0, len(data)):
        for entry in parse_tpk(data, pack_start, pack_end):
            if not entry["name"].startswith("TRACKMAP") or entry["width"] <= 64:
                continue
            if entry["compression"] != P8_COMPRESSION and entry["fourcc"] in DXT_FOURCCS:
                return decode_dxt(data, entry)
            if entry["compression"] != P8_COMPRESSION and entry["platform_format"] == RAW_PLATFORM_FORMAT:
                return decode_raw_rgba(data, entry)
            raise RuntimeError(
                f"unsupported TRACKMAP texture {entry['name']}: compression={entry['compression']:#x}, "
                f"fourcc={entry['fourcc']!r}, platform={entry['platform_format']}"
            )
    return None


def kmeans_centers(values: np.ndarray, clusters: int = 3) -> list[float]:
    if values.size == 0:
        return [0.0]
    quantiles = [0.20, 0.80, 0.998] if clusters == 3 else [0.5]
    centers = [float(np.quantile(values, q)) for q in quantiles]
    for _ in range(12):
        labels = np.argmin(np.abs(values[:, None] - np.array(centers)[None, :]), axis=1)
        next_centers = []
        for index, center in enumerate(centers):
            selected = values[labels == index]
            next_centers.append(float(selected.mean()) if selected.size else center)
        if max(abs(a - b) for a, b in zip(centers, next_centers)) < 0.25:
            centers = next_centers
            break
        centers = next_centers
    return sorted(centers)


def route_mask(image: Image.Image) -> np.ndarray:
    rgba = image.convert("RGBA")
    array = np.asarray(rgba, dtype=np.float32)
    rgb = array[..., :3]
    luminance = rgb.mean(axis=2)
    saturation = rgb.max(axis=2) - rgb.min(axis=2)
    neutral = saturation <= 28
    values = luminance[neutral]
    if values.size < 16:
        return np.zeros(luminance.shape, dtype=bool)
    centers = kmeans_centers(values, 3)
    # Three classes: dark terrain, mid-grey city/base roads, bright track route.
    threshold = (centers[-1] + centers[-2]) / 2.0
    mask = neutral & (luminance >= threshold)
    return mask


def remove_small_specks(mask: np.ndarray, min_area: int = 4) -> np.ndarray:
    height, width = mask.shape
    seen = np.zeros(mask.shape, dtype=bool)
    output = np.zeros(mask.shape, dtype=bool)
    for y in range(height):
        for x in range(width):
            if not mask[y, x] or seen[y, x]:
                continue
            stack = [(x, y)]
            seen[y, x] = True
            pixels = []
            while stack:
                px, py = stack.pop()
                pixels.append((px, py))
                for nx, ny in ((px - 1, py), (px + 1, py), (px, py - 1), (px, py + 1)):
                    if 0 <= nx < width and 0 <= ny < height and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((nx, ny))
            if len(pixels) >= min_area:
                for px, py in pixels:
                    output[py, px] = True
    return output


def filtered_image(image: Image.Image) -> Image.Image:
    mask = remove_small_specks(route_mask(image))
    output = np.zeros((image.height, image.width, 4), dtype=np.uint8)
    output[mask] = (255, 255, 255, 255)
    return Image.fromarray(output, "RGBA")


def load_jobs() -> list[tuple[str, str, str]]:
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    jobs: list[tuple[str, str, str]] = []
    for key in catalog["original"]["trackKeys"]:
        key = str(key)
        jobs.append((key, "bayview", f"{BASE_URL}/TRACKS/TRACKMAP{key}.BIN"))
    for entry in catalog["site"]["entries"]:
        key = str(entry["key"])
        pack = entry["pack"]
        jobs.append((key, entry.get("name", ""), f"{BASE_URL}/MODPACKS/{pack}/TRACKS/TRACKMAP{key}.BIN"))
    return jobs


def download_job(job: tuple[str, str, str], bin_dir: pathlib.Path) -> tuple[str, str]:
    key, _name, url = job
    destination = bin_dir / f"TRACKMAP{key}.BIN"
    if destination.exists() and destination.stat().st_size > 0:
        return key, "cached"
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=90) as response:
        destination.write_bytes(response.read())
    return key, "downloaded"


def make_contact_sheet(files: list[pathlib.Path], output: pathlib.Path, background: tuple[int, int, int] = (8, 18, 18)):
    columns = 7
    thumb = 256
    row_height = thumb + 26
    rows = math.ceil(len(files) / columns)
    sheet = Image.new("RGB", (columns * thumb, rows * row_height), background)
    draw = ImageDraw.Draw(sheet)
    for index, file in enumerate(files):
        image = Image.open(file).convert("RGBA")
        cell = Image.new("RGBA", image.size, (*background, 255))
        cell.alpha_composite(image)
        cell = cell.convert("RGB").resize((thumb, thumb))
        x = (index % columns) * thumb
        y = (index // columns) * row_height
        sheet.paste(cell, (x, y))
        draw.text((x + 6, y + thumb + 5), file.stem, fill=(220, 240, 220))
    sheet.save(output)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=pathlib.Path, default=ROOT / ".tmp/live-maps-track")
    parser.add_argument("--bin-dir", type=pathlib.Path, default=ROOT / ".tmp/live-maps-bin")
    parser.add_argument("--raw", action="store_true", help="export the full map instead of the filtered track route")
    parser.add_argument("--workers", type=int, default=12)
    parser.add_argument("--contact", type=pathlib.Path, default=None)
    args = parser.parse_args()

    args.bin_dir.mkdir(parents=True, exist_ok=True)
    args.out.mkdir(parents=True, exist_ok=True)
    jobs = load_jobs()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for key, state in pool.map(lambda job: download_job(job, args.bin_dir), jobs):
            print(key, state)
    exported: list[pathlib.Path] = []
    for key, name, _url in sorted(jobs, key=lambda item: int(item[0])):
        source = args.bin_dir / f"TRACKMAP{key}.BIN"
        image = extract_texture(source.read_bytes())
        if image is None:
            print(key, "no TRACKMAP texture found", name)
            continue
        result = image if args.raw else filtered_image(image)
        destination = args.out / f"{key}.png"
        result.save(destination)
        exported.append(destination)
        print(key, f"{image.width}x{image.height}", name, "->", destination)
    contact = args.contact or args.out.with_name(args.out.name + "-contact.png")
    make_contact_sheet(exported, contact)
    print(f"exported {len(exported)} maps; contact sheet {contact}")


if __name__ == "__main__":
    main()
