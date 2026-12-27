# Map / road data export package

What this is: a self-contained reference for future analyzer map drawing.
It records **how the game and nfsu2.xyz store track maps, road geometry,
calibration and telemetry coordinates**, plus what still needs extraction.
No game binaries are copied here.

Related durable checklist:
`context/history/0013-0013-analyzer-game-verification.md` (sections "Map storage note",
"Road geometry facts", "Map export requirements").

## 1. What the analyzer needs

Per track/map key:

1. **Road geometry** — vector polylines in game world coordinates (`x`, `y`, `z`,
   z-up). Export format: readable compressed JSON, e.g.
   `tracks/<key>/geometry.json.gz` or compact arrays with explicit units.
   Must include track key, name, map, reverse flags, bounds.
2. **Map image** — decoded raster minimap for user display.
   Export format: PNG/WebP.
3. **World→map transform** — explicit origin, scale, rotation (if any), world
   bounds and image dimensions, so telemetry `pos_x/pos_y` lands on the
   correct place on the road/image.
4. **Metadata** — track key, names, `map` value (`bayview`, `ug1`, `rockport`,
   `palmont`), reverse variants, source pack, calibration values, version.

Telemetry coordinate facts (site feed contract, `context/game-docs/snapshots/2026-12-21/feeds.txt`):
- `pos` is `[x, y, z]`; **z is up**, x/y are ground axes.
- yaw is measured from +x toward +y.
- speed/units SI; analyzer stores `pos_x`, `pos_y`, `pos_z`.

## 2. Original game (UG2 / Bayview and its race maps)

World and map data comes from the original `SPEED2.EXE` era files.

### 2.1 Map image files

- `TRACKS\TRACKMAP<track>.BIN` (e.g. `TRACKMAP4000.BIN`,
  `TRACKMAP4001.BIN`, ... `TRACKMAP4709.BIN`).
- Each is a texture-pack container (TPK) with a texture resource named
  `TRACKMAP<track>`.
- Minimap/map UI fixed names: `Track2000_map`, `Minimap_Mask`,
  `Minimap_North_indicator`, `TrackMapTargetRing`
  (`revived-web/runtime/splitscreen.c:991-1000`).

### 2.2 TPK texture format (original game v1.2 observed layout)

Source: `.local/game-sources/revived-web/tools/texpack/texpack.py`.

- Container:
  - `0xB3300000 TPK` -> `0xB3310000 info` and `0xB3320000 data`
  - info -> `0x33310004 TextureInfo[0x7C]`, `0x33310005 platform records[0x20]`
  - data -> `0x33320002 pixels` (128-byte aligned)
- `TextureInfo` (`0x7C` bytes):
  - `+0x0C` name[24] latin1
  - `+0x30` image offset
  - `+0x34` palette offset
  - `+0x38` image size
  - `+0x3C` palette size
  - `+0x40` level-0 size
  - `+0x44` width u16
  - `+0x46` height u16
  - `+0x4A` compression (0x08 = P8)
  - `+0x4E` mip levels
- Platform record at `+0x14` holds FourCC (`DXT1`, `DXT3`, `DXT5`).
- Site `main.js` also handles JDLZ-compressed texture payloads (magic `JDLZ`)
  and ARGB/DXT decoding (`Kpt`, `Ypt`, `hy`, `jpt`, `Xpt`).

### 2.3 Map calibration (Tracks table)

`GLOBAL\GLOBALB.LZC` Tracks table (`TrackInfo`, `0x128` bytes each, track number
at `+0x8A`; addresses `G_TRACKS=0x00883da0`, `G_TRACKS_N=0x00883da4`).

Relevant fields (floats), from
`.local/game-sources/revived-web/runtime/web/texrep_web.c:138-144,455-477`:

| field | offset |
|---|---|
| `TrackMapCalibrationOffsetX` | `0xAC` |
| `TrackMapCalibrationOffsetY` | `0xB0` |
| `TrackMapCalibrationZoomIn` | `0xC0` |
| `MenuMapZoomOffsetX` | `0x118` |
| `MenuMapZoomOffsetY` | `0x11C` |
| `MenuMapZoomWidth` | `0x120` |

These are the game's own map placement/zoom parameters for minimap/world map.
Verify them against recorded GPS traces before relying on them for every map
variant.

### 2.4 Road geometry (runtime road network)

The road network used by traffic/car placement is the runtime road table:

- `G_ROADS = 0x0088A334`: 2048 pointers to roads.
- Each road:
  - `+0x0A` s16: road's own index
  - `+0x34` s16: node count
  - `+0x8C`: first node, stride `0x38`
- Each node (`0x38` bytes):
  - `+0x00` f32 x
  - `+0x04` f32 y
  - `+0x12` s16 z height in 1/8 m
  - `+0x0C` low 11 bits: road index
- Road joints:
  - `G_JOINTS = 0x00883DB0`
  - count at `0x00883DB4`
  - stride `0x20`: road indices at `+0x08/+0x0A`, node indices at `+0x04/+0x06`
- Sources:
  - `.local/game-sources/revived-web/runtime/walls.c:1-70`
  - `.local/game-sources/revived-web/runtime/travel.c:251,383-430`

Static loader found (so no live memory dump is required for the original game):

- Bin section magic **`0x34121`** is the road network. Handler:
  `LoadBinSection34121_34122_34123_34124` at `0x5DEB80` (gen-local
  `sub_005deb80`, `shard_0010.c:38024`), registered bin-section handler.
  Unload at `0x5E4820` (`sub_005e4820`).
- For magic `0x34121` the handler calls `sub_005de1c0` with `ecx = 0x88a320`
  and the BinSection pointer. `sub_005de1c0` walks the section payload starting
  at `section + 8`; each record is:
  - `0x8C`-byte header; road index s16 at `+0x0A`, node count s16 at `+0x34`
  - followed by `nodeCount * 0x38` bytes of nodes (node layout above)
  - next record = record + `0x8C + nodeCount * 0x38`
  - stores the record pointer into `G_ROADS[roadIndex]` (`0x88A334 + index*4`),
    updates road/node counters on the manager at `0x88A320 + 0x467C/0x4680/0x4684`.
- Other sections in the same handler:
  - `0x34122`: joints pointer -> `0x883DB0`, count -> `0x883DB4`, capacity -> `0x883DB8`
  - `0x34123`: pointer -> `0x883DBC`, count/size -> `0x883DC0`
  - `0x34124`: pointer -> `0x883DC4`, count/size -> `0x883DC8`
- Verified asset: `TRACKS/ROUTESL4R<L>/RoutesFreeRoam.bin` (or site
  `MODPACKS/<pack>/TRACKS/ROUTESL4R<L>/RoutesFreeRoam.bin`) for a region's
  road network; a specific layout's network is `Routes<key>F.bin` in the same
  folder. Do not confuse with `Paths*.bin`, `L4R<L>.BUN` world/stream sections
  (`0x80034150`/`0x34152`) or `STREAM*.BUN`.

### 2.5 Route / marker / start line files

- `TRACKS\ROUTESL4R%c\Paths%d.bin`, nested section `0x80034147`:
  - `0x34148`: layout/start line (first node start, second node heading;
    `.local/game-sources/revived-web/runtime/travel.c:15-17`)
  - `0x34149`, `0x3414C`, `0x3414D`: other path data
  - `0x3414A`: career markers (money, race, shop, garage, neighbourhood, ...),
    loaded into `PathsData+0x43C`, count `+0x434`, type index `+0x440`;
    `.local/game-sources/nfsu2-re/docs/docs.txt:3909-3928`
- These are not the full road network and not the map image.

## 3. Site nfsu2.xyz extra cities/maps

The site adds UG1/Olympic City, Rockport (Most Wanted), Palmont (Carbon) and
related tracks. These assets are site-side/closed, not in original game files.
Reference bundle: `.local/site-main.js` (from `https://nfsu2.xyz/main.js?...`).

Path resolver in site `main.js` (`zpt(n)`):
- default track 0: `TRACKS/TRACKMAP4000.BIN` (or UG1 variant
  `TRACKS/L2RA/TrackMaps.bin`)
- listed `Fi[n-1]` entry: `TRACKS/TRACKMAP<key>.BIN`
- entry with `pack`: `MODPACKS/<PACK>/TRACKS/TRACKMAP<key>.BIN`
- packs: `ug1 -> UG1`, `rockport -> ROCKPORT`, `palmont -> PALMONT`

Track keys and pack mapping: see `catalog.json` in this directory.

Site feed `map` values: `bayview`, `ug1`, `rockport`, `palmont`.
The analyzer `MAPS` display names currently: Bayview = `Bayview`,
ug1 = `Olympic City`, rockport = `Rockport`, palmont = `Palmont`.

## 4. Recommended export layout

```
map-data/
  README.md
  catalog.json
  tracks/
    <track-key>/
      meta.json          # key, name, map, reverse, pack, bounds, transform version
      map.png            # decoded minimap/world-map image
      geometry.json.gz   # road network polylines in world x/y/z + metadata
      calibration.json   # Tracks-table values + world<->pixel transform
```

Do not change recorder/feed/site-export formats for map drawing. The analyzer
already produces world-coordinate paths from telemetry; map drawing only needs
the exported assets + transform.

## 5. Source index

- Feed contract / coordinates: `context/game-docs/snapshots/2026-12-21/feeds.txt`
- Game map/UI/calibration:
  `.local/game-sources/revived-web/runtime/splitscreen.c`
  `.local/game-sources/revived-web/runtime/web/texrep_web.c`
  `.local/game-sources/revived-web/tools/texpacks.py`
  `.local/game-sources/revived-web/tools/texpack/texpack.py`
- Road table: `.local/game-sources/revived-web/runtime/walls.c`,
  `.local/game-sources/revived-web/runtime/travel.c`
- Route/markers: `.local/game-sources/nfsu2-re/docs/docs.txt`
  `.local/game-sources/revived-web/tools/map_jumps.py`
- Site maps/parser: `.local/site-main.js`
- Durable checklist: `context/history/0013-0013-analyzer-game-verification.md`
