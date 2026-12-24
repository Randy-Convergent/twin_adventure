# Swapping in real art, photos and the map

The demo runs on placeholder art drawn by code. Every asset has a fixed file name, size and
frame layout, so real art drops in without code changes. Keep raw photos and raw map data in your
private folder (for example `~/TwinAdventurePrivate/`), never in this repo.

## Names and words

Edit `content/family.json`: the twins' names, the parents, the friends, the map to load and
the end-screen line. Dialogue is in `content/dialogue/find_lilly.ink`, `find_stormy.ink` and
`find_cubby.ink` (one per lost pet). Open them in
[Inky](https://www.inklestudios.com/ink/) to play it through, or edit it as text. `npm run dev`
reloads the game on save.

## Characters (`public/assets/sprites/`)

| File | Frame size | Layout |
|---|---|---|
| `twin1.png`, `twin2.png`, `parent.png`, `parent2.png`, `friend1.png`, `friend2.png`, `friend3.png` | 64 x 96 | 3 columns (stand, step, step) x 4 rows (down, left, right, up) |
| `jogger.png`, `mail_carrier.png`, `dog_walker.png` (made-up neighbors, drawn in code by `tools/art/people.py`) | 64 x 96 | same as the people |
| `neighbor_dog.png` (the dog walker's dog, Lilly recolored by `tools/art/neighbor_dog.py`) | 64 x 64 | same as `lilly.png` |
| `lilly.png` | 64 x 64 | rows: walk left, walk right, walk down, walk up (3 frames each); row 5: sit, wag, wag |
| `stormy.png`, `cubby.png` | 64 x 64 | row 1: sit, sit, blink; row 2: walk left x3; row 3: walk right x3 |
| `items.png` | 64 x 64 | collar tag, paw prints, tennis ball, sparkle |
| `gate.png`, `gate_side.png` | 64 x 64 | a yard gate swinging open: closed, turning, nearly edge-on, open (face-on and in a side fence) |

The people, Lilly and the cats are drawn art made with an image model from the prompts in the
private `sprite-prompts.md`. The big drawings stay in the private folder (`character-art/`);
`tools/art/import_sheets.py` slices them, shrinks them to the frame sizes above (one scale per
kind, so grown-ups stay taller than the twins), stands every frame on the same baseline and writes
the sprites and portraits:

```bash
python3 tools/art/import_sheets.py --src ~/TwinAdventurePrivate/character-art
```

Each person's standing frame is also written larger to `sprites/standing/`, at four sizes from
96 x 144 to 256 x 384. The title screen and the endings use the one that fits the screen
(`src/objects/standing.ts`) and draw at the screen's own resolution (`useSharpUiCamera`).

It lists what it wrote in `tools/art/drawn_art.json`; `npm run art` and `make_portraits.py` skip
those files so the drawings are never overwritten (`make_portraits.py --force` overrides). To
redo one character, replace its `<name>-sheet.png` or `<name>-portrait.png` and run it again.

## Tiles (`public/assets/tilesets/neighborhood.png`)

8 tiles per row, 64 x 64 each (some are still 32-pixel drawings doubled, waiting to be redrawn). The list and its order live in `tools/art/tile_names.py`: ground
tiles first, then outdoor places (field, trail, court, hoop, creek bank), then 3/4-view house
parts in five siding colors, then the family home cut into 7 x 6 tiles. A tile's position is its
id in the map, so only ever add new tiles at the end. Solid tiles are marked in the map's tileset
(`collides` property). `npm run art` redraws them all; `tools/art/houses.py` draws the houses and
the home (drawn by hand from a street photo that stays private).

## Dialogue portraits (`public/assets/portraits/`)

192 x 192 pictures shown in the dialogue box next to whoever is talking. Most are now the drawn
portraits (see Characters). The older photo pipeline still works for anyone new, from family
photos on your own computer; only the finished picture goes in Git:

```bash
python3 -m pip install -r tools/requirements.txt
python3 tools/photo_pipeline/make_portraits.py --photos ~/TwinAdventurePrivate/photos \
  --config ~/TwinAdventurePrivate/photos/portraits.json
```

`portraits.json` (private) says which photo and crop each portrait comes from, and can recolor
clothes (see the script's help). `content/family.json` links a person to a portrait with
`"portrait": "<file name>"`. Anyone without one is shown with their walking sprite instead.

## The map (`public/assets/maps/`)

- `neighborhood.tmj`: generated from map data around home. `placeholder.tmj`: a made-up town.
  `content/family.json` → `"map"` picks which one loads.
- To edit: open the `.tmj` in [Tiled](https://www.mapeditor.org). Paint on `ground` (walkable
  ground), `solid` (roofs, bushes, anything that blocks), `above` (tree tops drawn over people).
- **Story markers** are points in the `markers` object layer: `spawn`, `home_door`, `parent`, `parent2`,
  `clue_tag`, `friend1`, `clue_prints`, `friend2`, `clue_ball`, `friend3`, `stormy`, `lilly_spot`.
  The generator places them along walkable paths, or where `extras.json` says (below); you can
  also drag them in Tiled and save.

### Regenerating the map from data

```bash
python3 -m pip install -r tools/requirements.txt
# 1. Download roads, buildings, land use and water for a small box (lon/lat, west,south,east,north)
python3 tools/map_pipeline/fetch_overture.py --bbox W,S,E,N --out ~/TwinAdventurePrivate/map/raw
# 2. Write ~/TwinAdventurePrivate/map/area.json:
#    {"center_lon": ..., "center_lat": ..., "meters_per_tile": 2,
#     "rotate_deg": 70, "frame_m": [-90, -150, 110, 60]}
#    rotate_deg turns the map clockwise so the home's front faces down the screen (the 3/4 view
#    shows the south side of buildings). frame_m is [left, top, right, bottom] in meters from home.
# 3. Optional ~/TwinAdventurePrivate/map/extras.json: places the map data doesn't have, drawn
#    from a satellite view, in meters from home (x east, y south): fences, court, trails, field,
#    streets, and story spots ("markers", or "house_markers" for a friend's front door).
#    See load_extras() in make_tilemap.py for the format.
# 4. Build the Tiled map (overwrites your hand edits, so copy it first if you've edited it)
python3 tools/map_pipeline/make_tilemap.py --area ~/TwinAdventurePrivate/map/area.json \
  --raw ~/TwinAdventurePrivate/map/raw --extras ~/TwinAdventurePrivate/map/extras.json \
  --out public/assets/maps/neighborhood.tmj
```

`fetch_overture.py` reads OpenStreetMap-derived data from the Overture Maps open data bucket on
AWS (no account needed). The home is the building nearest the center of `area.json`.

## Music and sound (`public/assets/audio/`)

| File | Plays |
|---|---|
| `music-waltz.mp3` | title and end screens (loops) |
| `music-stroll.mp3`, `music-tiptoe.mp3`, `music-nap.mp3` | while exploring (loops): Lilly's, Stormy's and Cubby's scenario |
| `music-hoops.mp3`, `music-archery.mp3`, `music-horse-ride.mp3`, `music-golf.mp3`, `music-bird-chase.mp3`, `music-fishing.mp3`, `music-lava.mp3`, `music-drone.mp3`, `music-pancakes.mp3`, `music-garden.mp3`, `music-cat-tree.mp3`, `music-topgolf.mp3`, `music-trampoline.mp3`, `music-family-ride.mp3` | during that minigame (loops), while the exploring music waits. Only the seconds set in `GAME_MUSIC` repeat, so a replacement needs that length plus 0.4 s, or a new value there |
| `jingle-reunion.mp3`, `jingle-stormy.mp3`, `jingle-cubby.mp3` | once, when the twins find Lilly, Stormy or Cubby (the music dips under it) |
| `sfx-clue.mp3`, `sfx-talk.mp3`, `sfx-goal.mp3`, `sfx-swap.mp3`, `sfx-tap.mp3`, `sfx-jump.mp3`, `sfx-gate.mp3` | clue found, someone talks, new goal, swap twins, buttons and map, jump, a gate opening |
| `sfx-gate-shut.mp3`, `sfx-door.mp3` | a gate closing (and the little library's door), the front door when the pet is home (and the little library opening) |
| `sfx-step-grass.mp3`, `sfx-step-hard.mp3`, `sfx-step-dirt.mp3` | each footstep, by what is underfoot |
| `sfx-bark.mp3` | talking to a dog (Lilly, or Biscuit a little higher) |
| `sfx-splash.mp3` | the cracker or a fish going into the creek, in the fishing game |
| `sfx-shutter.mp3` | taking a photo with the drone |
| `jingle-birthday.mp3` | the song at the birthday ending (15 s; its words are timed in `src/services/birthday.ts`) |
| `sfx-puff.mp3` | blowing out a candle |
| `jingle-christmas.mp3` | the carol at the Christmas ending (21 s; its words are timed in `src/services/christmas.ts`) |
| `sfx-bell.mp3` | turning on a light on the Christmas tree |
| `amb-birds.mp3`, `amb-creek.mp3` | quiet loops under the music while exploring: birds everywhere, the creek when it is near. Only the stretch set in `AMBIENCE_LOOP` repeats, so a replacement needs those lengths or a new value there |

All of it is original and made by `python3 tools/audio/make_audio.py`, and the minigames' tunes by
`python3 tools/audio/make_minigame_music.py` (add a game's name to remake only that one). Both need
numpy and ffmpeg. The
tunes are written as notes in those scripts, so they are easy to change. To use
other music, save an `.mp3` with the same name. Only use music you made or that is clearly
licensed for reuse (CC0, or royalty-free with the credit added to `docs/credits.md`). A looping
track loops best when its length is a whole number of bars. Which file plays when is set in
`src/services/audio-plan.ts`.

Sound starts after the first tap (browsers don't allow sound before that). The speaker button
(or the N key) turns all sound off and on, and the game remembers the choice. If the iPad stays
quiet, check its volume and that it isn't in silent mode.

## Painted ground and house pictures

- `make_tilemap.py` also paints the ground (grass, field, creek, roads, sidewalks, trails) as smooth
  pictures, `maps/<map>.ground_<x>_<y>.jpg`, listed in the map's `groundChunks` property. The game
  draws them under everything and hides the blocky `ground` layer, which still decides where you can
  walk. A `decor` layer keeps door steps, gates and the court. Use `--no-paint` for plain tiles.
  If you hand-edit the ground layer in Tiled, re-run the builder so the painting matches.
- Every house faces its nearest street. Neighbor houses are whole pictures (`HOUSE_PICS` in
  `tools/art/tile_names.py`, drawn in `tools/art/houses.py`): fronts for houses facing down, backs
  for houses whose front is on the far side, side walls for houses facing left or right.
- Yards: neighbors share one side fence; the gap between houses is closed by a fence with a gate a
  quarter of the way back from the front.
- Small changes to a settled map go in the extras' `touch_ups` (another line for a path or a wire
  fence, a house moved a few tiles). The wild trees, flowers and parked cars then stay where they were, instead of being
  drawn again at random. The home's side yard was made this way: its fence, gate and strip of grass
  match the neighbor's across the path. An optional `bikes` marker says where the bikes are parked.
- Dialogue portraits are 192 x 192 and shown at half size, so they are sharp under the 2x UI zoom.

## The dead end, the farm and the family cars

- `tools/art/props.py` draws, at full 64-px detail: the curved red-and-white dead-end barricade with
  its sign, the little free-library box, the white barn, the wire field fence
  (with its electric top strand), the metal farm gate, a fire hydrant and a street sign. Multi-tile
  pictures are listed in `PROPS` (`tools/art/tile_names.py`); their top rows go in the `above` layer
  (drawn over the twins), the rest block walking.
- `tools/art/cars.py` draws the parked cars: a front view (nose toward the viewer) and a side view
  (nose to the left) for the generic sedans, Mom's silver SUV with its roof rack, and Dad's dark gray
  hatchback. Colors and shapes are plain data at the top of the file.
- The goats and horses (`sprites/goat.png`, `horse.png`, `horse2.png`: 5 frames a row, walk x3 and
  graze x2; row 0 faces left, row 1 right) graze inside the map object `pasture` (an area in the
  `markers` layer, with `goat` and `horse` counts). Their rules are in `src/services/grazing.ts`.
- Where these go comes from the private `extras.json`: `pasture`, `pasture_gate`, `animals`,
  `wire_fences`, `props` (top-left corner of each picture), `house_designs` (a house drawn from its
  own photos, like Ellie's), `hydrants`, `street_signs` and `fire_lanes` (red curbs, painted with the
  ground). Points are in meters from the home, like the rest of that file.
- A `pasture_gate` within three tiles of a fence corner is hung right beside the corner post. Farm
  gates always stand open, so they have no open and close or sound.

## The little playground

The private `extras.json` can describe a small park on a street with a `playground` entry (all in
meters from the home, like the other extras):

- `lot`: the lawn's outline. Wild trees and bushes are cleared from it.
- `bark`: the outline of the bark-chip area under the playset (painted with soft edges).
- `path`: the curving asphalt path from the sidewalk, as a line.
- `fence`: tall wood privacy fences, as lines.
- `trees`: young street trees, as points.

The playset (3 x 3 tiles) and the picnic table (2 x 1) are ordinary `props`. The map gets a
`playground` area object around the bark, which the map tests use to check the twins can walk there.
