# Twin Adventure: "Find Lilly"

A small top-down adventure for two 9-year-old twins, set in their own neighborhood. One of the
family's pets is lost: Lilly the dog, or Stormy or Cubby the cats (pick on the title screen). Follow
the clues, ask their friends for help and bring the pet home.

Built with Phaser 4, TypeScript and Vite, with Tiled maps and Ink dialogue. It plays in a desktop
browser and on the iPad (Safari, installable to the Home Screen). It's a gift, built with coding
agents: the parent is an experienced developer who is new to games.

- Rules for coding agents (and humans): [CLAUDE.md](CLAUDE.md)
- Replacing art, photos, music and the map: [docs/swapping-art-and-map.md](docs/swapping-art-and-map.md)
- Hosting for the family (Cloudflare Pages and Access): [docs/parent-setup.md](docs/parent-setup.md)
- Credits: [docs/credits.md](docs/credits.md)
- Spec (requirements, design, tasks): [docs/spec/](docs/spec/README.md)
- Backlog of ideas and bugs, with status: [docs/backlog.md](docs/backlog.md)

## Play it

```bash
npm install
npm run dev
```

Open the address Vite prints. On the iPad, use the "Network" address (same Wi-Fi). The family
plays the deployed copy (see "Deploying" below).

**Keyboard.** Arrows or WASD walk. E or Enter is the Action key: it talks to whoever is near, or
opens and closes a yard gate. Space or E continues a conversation. Q or
Tab swaps twins. Space or J jumps. F switches the flashlights on and off at night. M opens the map, and M, Esc or a tap outside it closes it. N
turns sound off and on. Esc or P opens the pause menu.

**iPad.** Put a thumb anywhere on the left half to walk. Action, Swap and Jump buttons are on
the right, and after dark a Light button for the flashlights. Tap to continue talking. The round buttons at the top right are sound, map and the menu
(☰). A yellow arrow points to the next place to go
(the Settings page can turn it off).

**Stuck?** After two minutes with no progress on a quest, someone in the family or a friend calls on
the walkie-talkie with a hint. Tap it to put it away.

**Two players (same screen).** On the title screen, tap the "1 player" button (or press 2) to
switch to 2 players; the choice is remembered on the device. Amelia is player 1 and Madison is
player 2. On a keyboard, player 1 uses WASD, E for Action and Space to jump; player 2 uses the
arrows, Enter or / for Action and Right Shift or . to jump. At night F is player 1's flashlight
and , (comma) is player 2's. Game controllers (Joy-Con, Pro
Controller, Xbox or PlayStation pads, through the browser's Gamepad API) take one twin each (a
lone controller is player 2's):
the stick or d-pad walks, A is Action, B jumps, the left shoulder button (ZL on a single Joy-Con) is
the flashlight, Start opens the menu. On the title screen the d-pad picks the pet, Y switches 1 or 2 players and A starts. The camera follows the midpoint and a
leash keeps both twins on screen. Either twin can talk or pick up a clue. Swapping is off in
2-player mode. On an iPad the touch controls steer player 1 (or player 2, while only player 1 has a controller), so
two players need at least one controller. A single Joy-Con is held sideways: the bottom button is
Action and the ones beside it jump. A joined pair of Joy-Cons is split between two players.
The right shoulder button opens the sticker book; with two players Y (the top button) does too.

**Map and teleport.** One tap on the map puts a green ring on that spot. A quick second tap
(a double tap) takes the twins there, landing on the nearest open ground.

**Pause menu.** Resume, Map, Quests, Controls, Settings, Save file, Start over (which asks
first) and Title screen. Settings has the sound and volume, the text speed (slow, normal, fast or
all at once) and the yellow arrow on or off. Start over begins the adventure again but keeps stickers,
scores and settings. Fresh start, on the Save file page, asks twice, then erases everything the game keeps on that
device and opens it like the first time.

## Develop

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest): quest rules, menu, teleport, dialogue tags, the generated map, and more |
| `npm run typecheck` | TypeScript strict check |
| `npm run build` | Typecheck plus a production build into `dist/` (installable web app, works offline) |
| `npm run test:e2e` | Plays the demo start to finish in WebKit, and tests map teleport (`npx playwright install webkit` first) |
| `PW_BROWSER=chromium npx playwright test` | The same in Chromium (set `CHROMIUM_PATH` to use a preinstalled one) |
| `npm run art` | Redraws the tileset, sprites and props (`tools/art/`) |
| `npm run map:placeholder` | Rebuilds the made-up placeholder map (no private data needed) |

CI (GitHub Actions) runs typecheck, unit tests, build and the WebKit e2e test on every PR and on
`main`. The e2e tests are split over four machines, and the `test` check is green only when every
part passed. The test browser and its system packages are cached between runs
(`tools/ci/install-webkit.sh` explains why).

### Architecture in one page

Phaser runs a set of **scenes**, each with its own objects and update loop. Several can run at
once:

- `BootScene` loads every asset (spritesheets, the tilemap, audio, portraits).
- `TitleScene` shows the cast with names and waits for a tap.
- `WorldScene` owns the tilemap, characters, physics, the story and the map popout (a second
  camera zoomed out over the same world). It also does the map teleport.
- `HudScene` runs on top of it. It holds the goal line, clue slots, touch controls, the
  dialogue box and portraits, the pause menu, and the frame around the map popout.
- `EndScene` is the ending of the lost-pet story, and `PartyScene` the Christmas and birthday
  endings ([docs/party-endings.md](docs/party-endings.md)).

**Scenes never call each other.** They talk through one event bus (`src/services/event-bus.ts`,
whose header lists every event): `dialogue-start`, `quest-updated`, `map-toggle`, `map-pick`,
`menu-open`, `restart` and so on. The rules live in plain TypeScript in `src/services/`, with
Vitest tests:

- `quest.ts`: the story's state machine (parents, three clues and friends, find the pet, go home). The twins choose which of the first two clues comes first (a `Route`, kept in the save).
- `quest-log.ts`: the quest system. Quests are data (steps with a goal, an arrow target and the event that finishes them); the log tracks each quest's state (locked, available, active, done) and saves it. `quests.ts` lists the game's quests, with the lost-pet story as the intro quest. Each minigame (library, basketball, archery, trampoline, bikes, horse riding, golf, the bird chase, floor-is-lava, fishing, the drone, the pancake stack, the snowball fight, strawberry tag, Stormy's cat tree, Lobb Golf) has a side quest that unlocks it, offered by a family member or friend once the pet is home; the HUD's goal line tracks the current quest and the pause menu's Quests page lists them, with an "Unlock all games" switch.
- `save.ts`: the autosave (story step, pet, where the twins stand) in localStorage, and the save file the pause menu downloads or loads (every `twin-adventure.*` key). Versioned JSON with a `savedAt` time, ready for a cloud copy later.
- `scenarios.ts`: the lost-pet scenarios as data: which pet is lost, its three clues (icon and
  place), where it hides and which pet leads the way. Places are a map marker or a prop (`barn`,
  `playset`, `library`) plus a tile offset; `grid.ts` moves each onto open ground the twins can
  reach, and finds the guiding pet's walk around houses. The title screen offers the next scenario
  each visit (saved in localStorage) and shows "Scenario 2 of 3: Stormy is lost".
- `stickers.ts`: the sticker book (`ui/sticker-book.ts`): a sticker per friend, animal and minigame, with a hint for each one still missing. A new minigame gets its sticker by itself. The twins find the book at the end of the mystery key quest (`KEY_QUEST` in `quests.ts`).
- `menu.ts`: menu items and volume steps.
- `settings.ts`: the text speed and the yellow arrow setting, remembered between visits.
- `daylight.ts`: day and night: how long each part lasts, the color of the sky at each moment, and
  the choice on the Settings page. `objects/night.ts` lays the color over the world and adds the glow
  and the twins' flashlights (`flashlight.ts` says where they point and how their light spreads).
- `looks.ts`: the seasonal looks (snow, Christmas lights): off in a new adventure, turned on by the end of
  the Christmas party or the switches on the Settings page, and gone when their season ends. `snow.ts` paints the snow onto copies of the tiles and ground
  pictures while the game runs, and `holiday-lights.ts` finds the roof edges and front doors, so
  a new house or a redrawn map needs no extra art.
- `teleport.ts`: the double-tap rule and snapping to open ground.
- `map-view.ts`, `jump.ts`, `update-gate.ts`, `cast.ts`, `grazing.ts` and others.

Scenes just draw and route input.

**The map** is a Tiled `.tmj` file with these layers:

- `ground`: what you walk on. It is hidden when painted ground is used.
- `decor`: door steps and gates.
- `solid`: walls, houses, fences, trees, headstones. Collision is per tile, via a `collides`
  property in the tileset.
- `above`: roofs and treetops, drawn over the characters.
- `markers`: an object layer of named story spots, such as `spawn`, `home_door`, `friend1` and
  `lilly_spot`.

The smooth curvy roads, lawns and creek are **painted ground**: big JPEG chunks next to the map
(`neighborhood.ground_<row>_<col>.jpg`). `GroundStreamer` loads them around the camera. The tile
layers still decide where you can walk.

**Characters** are 64 x 96 spritesheets with rows for down, left, right and up. Only the leader
has an Arcade physics body that collides. The other twin, and later Lilly, follow a breadcrumb
trail (`objects/trail.ts`).

**Dialogue** is Ink, one file per scenario (`content/dialogue/find_<pet>.ink`, all with the same
knots), compiled at build time by a small Vite plugin. To add a scenario: add it to
`SCENARIOS`, write its `.ink` file, draw its clue icons in `items()` of
`tools/art/make_placeholder_art.py`, and list the file in `src/dialogue/stories.ts`. The tests
check that the knots, the places and the icons line up. Lines carry tags: `# speaker: Name` picks the portrait, and `# show: drawing` pops up a
picture. Names come from `content/family.json`, so the game can be re-cast without code changes.

**Small talk.** People notice when it is night, when there is snow and when the Christmas lights are
up. The rules are in `src/services/small-talk.ts` and the words in `content/dialogue/small_talk.ink`.
Each person mentions something new once, before their other lines, and after that small talk takes
turns with their unimportant lines, so nothing a quest needs is ever held back. Any `.ink` line can
also check `sky` ("day" or "night"), `snow` and `lights` ("yes" or "no").

**Inside the house.** Walking up against the front door takes the twins in (`src/scenes/house.ts`). World
goes to sleep meanwhile, so the neighborhood is just as they left it when they come out. Where the rooms and
furniture are is data in `content/house.json`; the rules for walking and looking are in `src/services/house.ts`,
what the twins say in `content/dialogue/house.ink`, and the pictures are drawn by
`python3 tools/art/house_inside.py` (needs only Pillow; run it after changing the rooms). A saved game keeps
the twins on the front step, so older saves need nothing new.

**The little library.** Action at the little free-library box (a prop on the map, by the house)
opens a shelf of short storybooks to read a page at a time. The stories are original and
live in `content/books.json`, written for 2nd to 3rd grade readers (short sentences, up to about 55 words a page; the shelf shows four at a time, with arrows to the next shelf); the rules are in
`services/library.ts` and the screen in `ui/library-shelf.ts`. Some pages have a picture, drawn in
code by `tools/art/make_book_pictures.py` (run it after changing a drawing). `tools/library_page/build.py`
builds the same books into a page of their own (a shelf and a reader, no game), in `dist-library/`; rebuild it when the
books change so the two stay the same.
Reading a book to the last page wins a prize: a celebration with a gold star, and a star sticker
on that cover that is saved in localStorage (`twin-adventure.books-read`). Finishing every book wins
the Super Reader trophy, which then stands beside the shelf's title. Clear that key to start over.

**Basketball.** Action anywhere on the court behind the house (except its bottom row, where
friends stand) starts a shooting game: a power meter slides back and forth and Action, Space or a
tap shoots. Green goes in, gold hits the rim. Each turn is five shots from five spots, from close by the hoop to far
out (`SPOTS`): a farther spot needs more power, so the green moves. The last ball is gold and worth two
points. With two players the twins take turns and the most points wins the round. Rules in `services/hoops.ts`, the screen in
`ui/hoops-court.ts`.

**Archery.** A target on a wooden stand stands in the big field behind the house (the map's
`archery` marker). Action next to it starts kid archery with suction-cup arrows: a sight drifts
over the target and Action, Space or a tap lets the arrow go. The rings score 10 (gold), 8, 6, 4
and 2, and each turn is five arrows. With two players the twins take turns and the most points
wins. Rules in `services/archery.ts`, the screen in `ui/archery-range.ts`.

**Bikes.** Two bikes (pink for the first twin, mint for the second) stand on the grass just past
the end of the home driveway (or at a `bikes` marker, if a map has one). Action beside one hops
on, riding is faster than walking, and Action again hops off and parks the bike right there.
With one player both twins ride together; with two each twin hops on and off by themselves.
The people aren't redrawn: the bike, drawn in code (`objects/bike.ts`), sits in front of the
rider, who is lifted a few pixels onto the seat, so the walking frames read as pedaling. Rules
in `services/bikes.ts`.

**Family bike ride.** On a bike, Action next to Mom or Dad asks them along (once each time on the
bike; otherwise Action on a bike hops off). They get their own bikes out and Dad leads the way
along the streets to the nearest roundabout, once around it and back home, with Mom behind him.
The parents wait whenever no twin is close, so nobody gets left behind. Getting off the bikes, a
map teleport, or a story scene where the parents speak (like bringing the pet home) ends the ride
and puts them back at home. The route is worked out from the map's road tiles (`services/family-ride.ts`: a roundabout
is a small, roundish island ringed by road), so a redrawn map needs no extra markers.

**Horse ride.** Inside the pasture (through its gate), Action next to a horse saddles it up. The
horse trots along a side-view trail on its own; Action or a tap hops it over logs (a bump is gentle:
it stops and steps over) and up to apples hanging from branches, while apples in the grass are
munched by staying on the ground. Most apples wins; in 2P each twin rides their own horse, taking
turns on the same trail. Over the fence, Action still talks to the horses. Rules in
`services/horse-ride.ts`, the screen in `ui/riding-trail.ts`.

**Cubby and the bird.** Action next to Cubby at her nap spot by the front door asks who to be: Cubby,
who dreams she can fly, or the little blue bird she watches. The sky scrolls by on its own; Action,
Space or a tap flaps. Fly between the pillow stacks and the clouds and collect stars. A bump is soft
(a "Boing!", a short stop and a lift to the opening), landing on the grass is fine, and the bird
always gets away. In 2P the twins take turns in the same sky, and the most stars wins. Cubby is her
drawn sprite, unchanged, with wing pictures around it; the bird is drawn in code
(`objects/bluebird.ts`). Rules in `services/bird-chase.ts`, the screen in `ui/bird-chase.ts`.

**Fishing at the creek.** Action at the wooden fish sign on the creek bank, past the archery target.
One button: drop a cracker (there is no hook), press again to pull it up early, and the first fish it
touches holds on, comes up, says something silly and splashes back. Five casts a turn; deeper fish are
worth more stars, so wait for a gap in the ones above. In 2P the twins take turns in the same creek, and
the most stars wins. The ten kinds of fish go in a fish book, saved on the device
(`twin-adventure.fish-book`). The fish and the sign are drawn in code (`objects/silly-fish.ts`). Rules in
`services/fishing.ts`, the screen in `ui/fishing-creek.ts`.

**The floor is lava.** Action at the playground starts a hopping race against Ellie's stopwatch: from the
picnic table to the slide without touching the ground. Tables and posts are safe, bark chips sink
under whoever waits on them, and tires bob up and down. Right (or Action) hops on, Up and Down pick
another row, or tap near a spot. Hot feet only bounce back to the last table or post, and when the
time is up the lava cools down. After a round someone finishes, the next one gives a little less
time. In 2P both twins race at once, each in their own lane on the same course; on one iPad each
twin taps in their own lane. Rules in `services/lava.ts`, the screen in `ui/lava-hop.ts`.

**The drone photo hunt.** Action on the back deck (behind the house, through the back yard gate) sends
the drone up. The screen is the World scene itself, zoomed out: the HUD says where the drone is and
World's camera goes there. Hold a finger where you want to fly (or use the arrow keys or a stick),
put something from the list in the box and press Snap (or Space, or A). Closer to the middle earns
more stars, and a better photo replaces an old one. After a while with no new photo a pointer shows
the way. The flight ends when the list is done or the battery runs out, and the real snapshots go
up on a photo wall. In 2P one twin flies and the other snaps, trading after each new photo. What can
be on the list is `SUBJECT_DEFS` in `services/drone.ts`; the screen is `ui/drone-flight.ts`.

**The snowball fight.** Only while there is snow (from the end of the Christmas party, or with the Snow switch): Olivia's snow fort then stands on the open
snow by the basketball court. Family and friends pop up behind five walls; tap one (or aim with left and right
and press Action) to give them a hat of soft snow, and duck (tap yourself, the Duck button, or down)
when a snowball comes back. Being hit only means giggling for a moment. Two players are one team,
throwing at the same time. A quest or minigame that needs a seasonal look says so in `quests.ts`
(`look: 'snow'`): without the look the quest *rests* (`QuestLog.rest`), so it isn't offered, listed
or followed but keeps its progress, and the game stays closed even with "Unlock all games". Mom and
Dad give the quest: once the Christmas ending has brought the snow they come and stand next to the twins
and start it (`snowTalkDue` in `quests.ts`, `parentsVisit` in World). The
numbers to tune are at the top of `services/snowball.ts`; the screen is `ui/snowball-fight.ts` and
the pictures are drawn in code (`objects/snow-fort.ts`).

**Best scores.** Basketball, archery, Lobb Golf, the horse ride, the bird chase, floor-is-lava (the quickest time),
the drone, the snowball fight, strawberry tag (gardens won before Done or Switch) and Stormy's cat tree (trees climbed in a row) keep the best score on the device
(`twin-adventure.bests`): each twin's own, and one for the team in the last four. The end panel shows it, and beating it brings a "New best!"
badge and confetti. A perfect round (or a won one) gets the confetti too. Rules in `services/bests.ts`, the
badge and confetti in `ui/best-score.ts`.

**Easy, medium or hard.** A card asks before a game starts, with the last choice already picked, and
"Level" on the end panel asks again. Medium is the game as it always was. Each level has its own best
scores. The words and the saved choices are in `services/difficulty.ts`, the card is `ui/level-card.ts`,
and the numbers a level changes are in the `LEVELS` table of each game's rules file. Golf
stays as it is, and strawberry tag's levels change nothing when the twins play against each other.

**Mom's pancake stack.** Talk to Mom once her quest is done: she cooks at a griddle outside and the twins
stack. A pancake slides back and forth over the plate, and Action, Space or a tap drops it. The tower
really balances: when the middle of everything above a pancake is no longer over it, the tower tips
into a silly pile, and before that the screen says which way to put the next one. A perfect drop
lands exactly in the middle; a miss flops on the table, with batter for three of those. Reach the goal
(8, then 10, up to 16) and the syrup comes out. In 2P the twins take turns on one tower, so they win
or topple together. The tallest tower is saved on the device (`twin-adventure.pancakes`). The numbers
to tune are at the top of `services/pancakes.ts`; the screen is `ui/pancake-stack.ts`, with the
pancakes drawn in code (`objects/pancake-pictures.ts`).

**Strawberry tag with Mom.** Talk to Mom once every friend is invited. First come the cards: each
player picks Mom, a twin or a friend, and the game plays everyone else (in 2P the first to pick
someone gets them). Then Mom runs through a hedge maze picking strawberries while the other five
chase her. Everyone keeps running until a hedge stops them; the arrow keys, a stick or a swipe turns
them, and in 2P each half of the screen is one player's. Catching Mom is a group hug, and three hugs
win for the chasers. A soap bucket turns it around for a few seconds: whoever Mom tags trots back to
the picnic blanket covered in bubbles. Every berry picked wins for Mom. Each garden is a new maze
made from a seed, and each win leads to a new kind of garden (`THEMES`: strawberries, pumpkins, snow, night). The numbers to tune are at the top of `services/garden.ts`; the screen is
`ui/garden-maze.ts`.

**Stormy's cat tree.** Talk to Stormy beside the house, past the little library, once Dad has built her tree (it then stands
behind her). A climb seen from the side: run along gray shelves, climb the rope posts, hop over the toys
Stormy tosses down (yarn that rolls, a ball that bounces, a wind-up mouse that dashes and stops), and
find five jingle bells. The last bell rolls down the rope to Stormy, and petting her climbs the tree. A
toy that bumps a twin sends her on a silly tumble to the shelf below; after six bumps (nine for two
players) Stormy wins that tree and it starts again. A fish treat makes Stormy stop to eat. Each new tree
has other shelves, another room (sunny, rainy, bedtime, a dream in the clouds), more toys and a little
more speed. 2P climbs together: they share the bells and bumps, and both have to reach the top. On a
touch screen there is a thumb pad and a Jump button (a pair on each side in 2P). The trees and the
numbers to tune are at the top of `services/cat-tree.ts`; the screen is `ui/cat-tree.ts`, with pictures
drawn in code (`objects/cat-tree-pictures.ts`).

**Lobb Golf with Dad.** Dad's other golf outing (he offers the course or Lobb Golf once both are open), always
at night: hit balls from an upstairs bay at five round targets that glow in the dark. Farther targets are
worth more, and so is a ball nearer the middle. A swing is the golf course's two presses, with a color on
the power meter for each target; on a touch screen, tap or drag on the field to aim. Each twin has ten
balls, five at a time, and for the last five a target lights up gold for each ball and counts double. Hard
has small targets and wind, which the screen shows before the swing. The targets, the levels and the
camera's perspective are in `services/topgolf.ts`; the screen is `ui/topgolf-bay.ts`, drawn in code.

**Trampoline.** A round trampoline stands in the next-door neighbor's backyard (the map's
`trampoline` marker), through the gate in their side yard. Standing on the mat, a twin hops by
itself; Jump (Space, J, controller B or the touch button) makes a big bounce, and pressing Jump
again just before landing goes higher each time (four levels, with a boing that rises). A bounce
with no press in time comes down a step. Each twin bounces on their own, so it works with two
players. Only the picture goes up, like a jump. Rules in `services/trampoline.ts`; World draws it
and does the bouncing.

**Walking neighbors.** Three made-up neighbors walk the sidewalks near home: a jogger, the mail
carrier, and a dog walker with Biscuit the dog on a leash. Each walks one stretch of sidewalk
(the ground layer's `sidewalk` tiles), mostly straight on, sometimes turning where it branches and
turning back at the end. They wait for anyone in their way and turn back if the wait drags on, and
Action next to one stops them for a friendly chat (knots `jogger`, `mail_carrier` and `dog_walker`,
the same in every scenario). They have no physics body, so they can never trap the twins. Rules in
`services/strollers.ts`, drawing in `objects/neighbors.ts`.

**Cars.** Now and then a car drives by on the street, sometimes with a second one behind it. A car slows
down near people and stops for anyone in the road (twins, pets, neighbors, a parked bike). It waits,
beeps, and turns around if nobody moves, so nobody is ever hit and no street stays blocked. A car is
solid, like a parked one. `services/streets.ts` finds the drives from the map's road tiles when the
world loads, `services/traffic.ts` has the driving rules (how often, how fast), `objects/cars.ts` draws
them, and `tools/art/make_cars.py` makes their pictures from the parked cars' drawings.

**Audio.** `AudioDirector` plays music and effects in response to bus events. While exploring,
`objects/outdoor-sounds.ts` reports footsteps (by the tile underfoot) and how near the creek is
(rules in `services/footsteps.ts`), and birds loop quietly under the music. Volume and mute
are saved in `localStorage`. All music and effects are original, rendered by
`tools/audio/make_audio.py`. Each minigame has its own tune (`make_minigame_music.py`), fetched when
the game opens; the exploring music waits and then picks up where it stopped.

**Offline and updates.** `vite-plugin-pwa` makes it an installable web app with a service worker.
A new version downloads in the background but only takes over on the title screen or the ending,
so nobody loses an adventure in progress (`services/update-gate.ts`). If a parent says "I don't
see the new changes", the fix is to go back to the title screen, or close and reopen the app (a
refresh or two in a desktop browser).

### Art and map pipelines (Python)

`python3 -m pip install -r tools/requirements.txt` installs Pillow, Shapely, PyArrow, s3fs and
rembg.

- **Art:** `cd tools/art && python3 make_placeholder_art.py`.
  - It writes the tileset (`public/assets/tilesets/neighborhood.png`), the sprites, the props and
    `tools/art/tile_names.json`.
  - Everything is drawn in code: houses (`houses.py`), people (`people.py`, including the walking
    neighbors `jogger`, `mail_carrier` and `dog_walker`), and props, trees,
    fences and headstones (`props.py`), and the parked cars (`cars.py`). Sprites listed in `tools/art/drawn_art.json` are
    skipped, because drawn art replaced them (next item).
  - The dog walker's dog is Lilly's drawn sheet recolored: `python3 tools/art/neighbor_dog.py`.
  - The tile list is in `tile_names.py` and is **append-only**.
- **Map:** `tools/map_pipeline/make_tilemap.py` builds the `.tmj` and the painted ground. It has
  two modes:
  - `--placeholder --out public/assets/maps/placeholder.tmj` is a made-up town that needs no
    private data. Regenerate it whenever the tile list changes.
  - The real neighborhood needs the parent's **private** files, which are never in Git:
    `--area area.json --raw raw_street/ --extras extras.json --out public/assets/maps/neighborhood.tmj`.
    - `area.json` holds the center, rotation and frame.
    - `raw_street/` holds the Overture map extract, fetched by `fetch_overture.py`.
    - `extras.json` holds hand-placed things the map data doesn't have, in meters from home: the
      court, trails, fences, the pasture, props, house designs, the playground, the church
      grounds, roundabouts and story markers. `load_extras()` documents every key.
    - Cemeteries come from the map data's land use.
- **Drawn characters:** `python3 tools/art/import_sheets.py --src <private character-art folder>`.
  - The people, Lilly and the cats are drawn with an image model from the private
    `sprite-prompts.md` (`<name>-sheet.png` and `<name>-portrait.png`).
  - It slices the sheets into the game's frames, scales each kind by one factor so heights stay
    true, stands every frame on one baseline, writes each person's standing frame larger
    for the title and the endings (`sprites/standing/`), writes 192 px portraits, and records the keys in
    `tools/art/drawn_art.json`.
  - See `docs/swapping-art-and-map.md` for the frame layouts.
- **Home Screen icon:** `python3 tools/art/make_app_icon.py --src <private character-art folder>`
  builds `public/icons/` from the drawn portraits. Then raise the `?v=` number in `index.html`.
- **Portraits:** `tools/photo_pipeline/make_portraits.py --photos <private photos> --config portraits.json`.
  - It crops each photo, removes the background locally (rembg) and reduces it to pixel art.
  - It writes `public/assets/portraits/<id>.png` with no metadata.
  - Per-portrait options (tint, recolor, rotate, squash) live in the private `portraits.json`.
  - It skips portraits that drawn art replaced unless you pass `--force`.
- **Audio:** `python3 tools/audio/make_audio.py`, and `python3 tools/audio/make_minigame_music.py`
  for the minigames' tunes (both need numpy and ffmpeg).

### Private material

The photos, the map extract, the hand-drawn map extras and the drawn character art are private.
The parent hands them over separately as a private bundle (`TwinAdventurePrivate.zip`), never in
this repo. Unzip it outside the repo, for example to `~/TwinAdventurePrivate/`. Its
`README-PRIVATE.md` lists every file and the exact commands that rebuild the map, the drawn
characters and the photo portraits from it:

| In the bundle | Passed to |
|---|---|
| `area.json`, `raw_street/`, `extras.json` | `make_tilemap.py --area`, `--raw`, `--extras` |
| `character-art/` | `import_sheets.py --src` (copy the PNGs to a scratch folder first) |
| `photos/`, `portraits.json` | `make_portraits.py --photos`, `--config` |
| `sprite-prompts.md`, `character-photos.zip` | the image model, to redo a character |

Never commit any of it, or anything derived from it other than stylized sprites, portraits and
the tile map.

## Deploying

`main` deploys itself: Cloudflare Pages builds every push to `main` (`npm run build`, output
`dist`). Every PR branch gets a preview URL, posted on the PR by the Cloudflare bot. Cloudflare
Access puts a family-only sign-in (email one-time code) in front of production and the previews.
See [docs/parent-setup.md](docs/parent-setup.md).

## How we work

- Small PRs, merged quickly. Unfinished work goes in the next PR.
- Every PR gets a Codex review (comment `@codex review`). Fix the findings that are real, reply on
  each thread and resolve it, then ask again. Merge once Codex finds no major issues and CI and
  Cloudflare Pages are green.
- PR descriptions explain the Phaser ideas involved, for a developer new to games.
- Privacy rules in [CLAUDE.md](CLAUDE.md) are non-negotiable.

## Roadmap

**Demo (Dec 27): "Find Lilly"**, playable on the iPad.

- Done: the real neighborhood map and story, title cast, drawn character sprites and portraits, the pause menu with
  volume, map teleport, parked cars, the church and cemetery, the playground, the pasture with
  goats and horses.
- Same-screen 2-player: one twin per game controller or half the keyboard, chosen on the title
  screen (see "Two players" above). iPad touch stays single-player, and 1-player is the default.

**After the demo** (ideas the parent parked, roughly by interest; the full list with status is in
[docs/backlog.md](docs/backlog.md)):

- Activities: laser tag.
- Places to visit: upstairs in the family's house (and a surprise visitor), friends' houses when
  invited, a grocery store with shopping (needs money and an inventory), and the school by
  school bus.
- A livelier neighborhood: more neighbors out walking, and friends who join the group.
- Settings: more seasonal looks (Halloween).
- Multi-device multiplayer, which needs a server.

**Birthday target (March 21):** a decent playable version; feature freeze around March 7.
