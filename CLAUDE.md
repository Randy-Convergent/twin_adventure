# Twin Adventure: notes for coding agents

A gift RPG for two 9-year-old twins, set in their real neighborhood. Phaser 4 + TypeScript + Vite,
Tiled maps, Ink dialogue. Runs in iPad Safari (installed to the Home Screen) and desktop browsers.
The parent is an experienced developer who is new to games: explain Phaser ideas in PR descriptions.
Start with [README.md](README.md) for the architecture, pipelines and roadmap.
The spec (requirements, design, tasks) is in [docs/spec/](docs/spec/README.md) and every parked idea
and reported bug is in [docs/backlog.md](docs/backlog.md). When a PR finishes a backlog item or
changes what the game does, update its status there and in the spec.

## Standing rules

- **Phaser is pinned** (`phaser` in package.json, exact version). Do not upgrade without asking.
- **Scenes do not call each other.** Use the event bus (`src/services/event-bus.ts`, which lists
  every event) and shared state. Game rules (quest, menu, teleport, saves) live in plain
  TypeScript in `src/services/` with Vitest tests.
- **TypeScript strict.** `npm run typecheck`, `npm test` and `npm run build` must pass.
- **Write or update tests with every change.** Rule-heavy code gets tests first. Map changes get a
  test in `tests/unit/map.test.ts` (it reads the generated `.tmj`).
- **Art:** 64 x 64 tiles, characters 64 x 96, canvas 1280 x 720, `pixelArt: true`. Menus and the HUD
  are laid out in 640 x 360 points under a 2x camera zoom (`src/ui/view.ts`).
- **`TILE_NAMES` is append-only** (`tools/art/tile_names.py`). A tile's number is its place in the
  list and the maps store those numbers. After adding tiles, redraw the tileset and regenerate
  both maps (see README).
- **Non-violent.** Challenges are friendly; nobody gets hurt; there is no game over.
- **Read controllers with `readPads`** (`src/services/pads.ts`), never `navigator.getGamepads`: it evens out
  the kinds and browsers and knows which twin has which.
- **iPad first.** Touch targets at least 44 points; landscape only; no hover-only UI.
- **Open world with quests.** The lost-pet story is the intro quest; after it the neighborhood is
  free to explore. Quests are data in `src/services/quests.ts` (run by `quest-log.ts`), with
  dialogue in `content/dialogue/quests.ink` (knots `q_<quest>_offer`, `q_<quest>_<step>`,
  `q_<quest>_locked`, `q_<quest>_stuck`).
- **Every new minigame gets its own tune**: a function in `tools/audio/make_minigame_music.py` and a line
  in `GAME_MUSIC` (`src/services/audio-plan.ts`), named after the game's `-open` and `-close` events.
- **Every new minigame ships with a quest that unlocks it** (the parent's rule). Add an entry to
  `SIDE_QUESTS` with `unlocks: '<minigame>'`, its knots in `quests.ink`, and gate the minigame's
  trigger in World with `this.open('<minigame>')` (a locked minigame plays its `q_<quest>_locked`
  hint instead). Its open event also goes in `GAME_OF` in World, so playing it earns its
  sticker. The mystery key (`KEY_QUEST`) is
  the one side quest with no giver: the found pet starts it, and it opens the sticker book.
  The pause menu's "Unlock all games" switch (Quests page) opens everything.
- **A minigame with a score remembers the best one**: a line in `BEST_GAMES` (`src/services/bests.ts`), and
  a `RoundKeeper` and `showBest` (`src/ui/best-score.ts`) where it draws its end panel.

- **A minigame has three levels** (easy, medium, hard): words in `SAYS` (`src/services/difficulty.ts`), a `LEVELS`
  table in its rules file, `difficultyOf('<minigame>')` when a round starts, a line in `leveled()` in the HUD and a
  "Level" button on its end panel. Medium is the default. No words may make a girl feel bad for picking easy.
  The golf course has no levels (the parent wants it no easier).

## How work is done (the parent's standing instructions)

- **Small PRs, merged quickly.** Work still in progress goes into the next PR rather than holding
  up the current one.
- **Codex review loop on every PR.** Comment `@codex review`. Fix valid findings, reply on the
  thread and resolve it, then comment `@codex review` again. Once Codex says it found no major
  issues and CI (`test`) and Cloudflare Pages are green, merge the PR yourself. The parent
  pre-approved merging on those conditions.
- PR descriptions: what changed, how it works (Phaser notes for a developer new to games), tests.
- Several PRs that regenerate `public/assets/maps/` will conflict with each other. Merge main into
  the later branch, regenerate the maps (don't hand-merge the `.tmj` or the ground pictures), rerun
  the tests and push.

## Privacy rules (important: the repo may be public)

- Never commit raw photos, raw map extracts, coordinates, street names, house numbers or the
  family's address. Raw material lives outside the repo, in the parent's private folder
  (`area.json`, `extras.json`, `raw_street/`, photos, `portraits.json`, `character-art/`). Keep them out of commit
  messages, code comments and PR text too.
- Generated maps contain only tiles and story markers.
- Only stylized sprites made from photos go in `public/assets/`. Strip all photo metadata.
- No license plates and no house numbers in the art. Satellite and street photos are drawing
  references only: never embed map tiles or watermarks.
- No analytics, trackers or network calls in the game.

## Layout

- `src/scenes/` Boot, Title, World (map, story, map popout, teleport), Party (the Christmas and birthday endings), HUD (goal, clues, touch
  controls, dialogue, pause menu, map frame), End, House (inside the family's house; World sleeps meanwhile)
- `src/services/` plain-TypeScript rules: quest state machine, hints when stuck, the sticker book, best scores (bests), easy, medium or hard (difficulty), players (2P keys, gamepads, leash), lost-pet scenarios (data), the party endings (party, birthday, christmas), walking grid, event bus, input state, family
  names, cast order, menu, settings (text speed, guide arrow), seasonal looks (looks, snow, holiday lights), day and night (daylight, flashlight), small talk about them (small-talk), end-panel choices (choice), fader (sound fades), basketball (hoops), archery, trampoline, horse ride, teleport, map view, jump, update gate, fresh start, painted ground, grazing, walking neighbors (strollers), streets and traffic (cars that drive by), footsteps and the creek's loudness, fence shapes, bikes, family bike ride, golf (the rules, the course holes, the view, rounds kept for later), bird chase, floor-is-lava, fishing, drone photo hunt, pancake stack, snowball fight, strawberry tag (garden), Stormy's cat tree (cat-tree), Lobb Golf with Dad (topgolf), the inside of the house (house: rooms and furniture are in `content/house.json`)
- `src/ui/` HUD widgets (pause menu, sticker book, end-panel buttons, best scores and confetti, the level card, hint card, little library bookshelf, basketball court, archery range, riding trail, golf course, bird chase, floor-is-lava, fishing creek, drone flight, pancake stack, snowball fight, strawberry tag maze, Stormy's cat tree, Lobb Golf bay, map and menu buttons, 640 x 360 view helper)
- `src/objects/` character animation helper, controls (keys, controllers and touch for every scene the twins walk in), large standing people (title and endings), follower trail, ground streamer, grazing herd, walking neighbors, driving cars, outdoor sounds, bike pictures, bluebird pictures, silly fish pictures, back deck and drone pictures, pancake pictures, snow fort and snowball pictures, strawberry tag pictures, cat tree pictures, party scenery, the Christmas tree, snow, Christmas lights and decorations, night
- `src/dialogue/` Ink runner and line tags (`# speaker:`, `# show:`)
- `src/audio/` audio director (music and effects from bus events) and the mute button
- `content/family.json` names shown in the game; `content/birthday.json` and `content/christmas.json` the words of the party endings (see `docs/party-endings.md`); `content/books.json` the little library's storybooks; `content/dialogue/find_<pet>.ink` dialogue, one per scenario, `quests.ink` for the side quests and `small_talk.ink` for what people say about night, snow and the Christmas lights, `house.ink` for things inside the house (compiled at build)
- `public/assets/` maps (.tmj and painted ground pictures), tilesets, sprites, portraits, pictures,
  audio. See `docs/swapping-art-and-map.md`.
- `tools/map_pipeline/` fetch map data and build the Tiled map; `tools/art/` the drawn art (`house_inside.py` draws the rooms; `import_sheets.py` brings in the image-model character sheets);
  `tools/photo_pipeline/` photo portraits; `tools/audio/` original music and sound effects

## Commands

`npm run dev` (served on the home network for the iPad), `npm test`, `npm run typecheck`,
`npm run build`, `npm run test:e2e` (WebKit smoke test; `npx playwright install webkit` first).
With Chromium instead: `PW_BROWSER=chromium npx playwright test` (set `CHROMIUM_PATH` if needed).
