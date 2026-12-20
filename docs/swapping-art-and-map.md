# Swapping in real art, photos and the map

The demo runs on placeholder art drawn by code. Every asset has a fixed file name, size and
frame layout, so real art drops in without code changes. Keep raw photos and raw map data in your
private folder (for example `~/TwinAdventurePrivate/`), never in this repo.

## Names and words

Edit `content/family.json`: the twins' names, the parents, the friends, the map to load and
the end-screen line. Dialogue is in `content/dialogue/find_lilly.ink`. Open it in
[Inky](https://www.inklestudios.com/ink/) to play it through, or edit it as text. `npm run dev`
reloads the game on save.

## Characters (`public/assets/sprites/`)

| File | Frame size | Layout |
|---|---|---|
| `twin1.png`, `twin2.png`, `parent.png`, `parent2.png`, `friend1.png`, `friend2.png`, `friend3.png` | 32 x 48 | 3 columns (stand, step, step) x 4 rows (down, left, right, up) |
| `lilly.png` | 32 x 32 | rows: walk left, walk right, walk down, walk up (3 frames each); row 5: sit, wag, wag |
| `stormy.png` | 32 x 32 | row 1: sit, blink; row 2: walk left x3; row 3: walk right x3 |
| `items.png` | 32 x 32 | collar tag, paw prints, tennis ball, sparkle |

Draw over the placeholders in Aseprite or Pixelorama, keep the canvas size, and save with the
same name. Don't run `npm run art` again after that, or the placeholders come back.

## Tiles (`public/assets/tilesets/neighborhood.png`)

8 tiles per row, 32 x 32 each, in this order: grass, grass with flowers, road, road line,
sidewalk, driveway, park, water, red roof, gray roof, home roof, bush, tree top, fence, mud,
flower bed, hedge, sand, porch, door, tree trunk. A tile's position is its id in the map, so keep
the order (add new tiles at the end). Solid tiles are marked in the map's tileset
(`collides` property).

## The map (`public/assets/maps/`)

- `neighborhood.tmj`: generated from map data around home. `placeholder.tmj`: a made-up town.
  `content/family.json` → `"map"` picks which one loads.
- To edit: open the `.tmj` in [Tiled](https://www.mapeditor.org). Paint on `ground` (walkable
  ground), `solid` (roofs, bushes, anything that blocks), `above` (tree tops drawn over people).
- **Story markers** are points in the `markers` object layer: `spawn`, `home_door`, `parent`, `parent2`,
  `clue_tag`, `friend1`, `clue_prints`, `friend2`, `clue_ball`, `friend3`, `stormy`, `lilly_spot`.
  The generator places them automatically along walkable paths; drag them to the real spots
  (Lilly's favorite hiding place, the friends' front yards) and save.

### Regenerating the map from data

```bash
python3 -m pip install -r tools/requirements.txt
# 1. Download roads, buildings, land use and water for a small box (lon/lat, west,south,east,north)
python3 tools/map_pipeline/fetch_overture.py --bbox W,S,E,N --out ~/TwinAdventurePrivate/map/raw
# 2. Write ~/TwinAdventurePrivate/map/area.json:
#    {"center_lon": ..., "center_lat": ..., "half_width_m": 160, "half_height_m": 120, "meters_per_tile": 2}
# 3. Build the Tiled map (overwrites your hand edits, so copy it first if you've edited it)
python3 tools/map_pipeline/make_tilemap.py --area ~/TwinAdventurePrivate/map/area.json \
  --raw ~/TwinAdventurePrivate/map/raw --out public/assets/maps/neighborhood.tmj
```

`fetch_overture.py` reads OpenStreetMap-derived data from the Overture Maps open data bucket on
AWS (no account needed). The home is the building nearest the center of `area.json`.

## Music and sound (`public/assets/audio/`)

| File | Plays |
|---|---|
| `music-waltz.mp3` | title and end screens (loops) |
| `music-stroll.mp3` | while exploring (loops) |
| `jingle-reunion.mp3` | once, when the twins find Lilly (the music dips under it) |
| `sfx-clue.mp3`, `sfx-talk.mp3`, `sfx-goal.mp3`, `sfx-swap.mp3`, `sfx-tap.mp3` | clue found, someone talks, new goal, swap twins, sound button |

All of it is original and made by `python3 tools/audio/make_audio.py` (numpy and ffmpeg). The
tunes are written as notes near the bottom of that script, so they are easy to change. To use
other music, save an `.mp3` with the same name. Only use music you made or that is clearly
licensed for reuse (CC0, or royalty-free with the credit added to `docs/credits.md`). A looping
track loops best when its length is a whole number of bars. Which file plays when is set in
`src/services/audio-plan.ts`.

Sound starts after the first tap (browsers don't allow sound before that). The speaker button
(or the M key) turns all sound off and on, and the game remembers the choice. If the iPad stays
quiet, check its volume and that it isn't in silent mode.
