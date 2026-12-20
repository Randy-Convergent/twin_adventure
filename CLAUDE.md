# Twin Adventure: notes for coding agents

A gift RPG for two 9-year-old twins, set in their real neighborhood. Phaser 4 + TypeScript + Vite,
Tiled maps, Ink dialogue. Runs in iPad Safari (installed to the Home Screen) and desktop browsers.
The parent is an experienced developer who is new to games: explain Phaser ideas in PR descriptions.

## Standing rules

- **Phaser is pinned** (`phaser` in package.json, exact version). Do not upgrade without asking.
- **Scenes do not call each other.** Use the event bus (`src/services/event-bus.ts`) and shared
  state. Game rules (quest, inventory, saves) live in plain TypeScript with Vitest tests.
- **TypeScript strict.** `npm run typecheck`, `npm test` and `npm run build` must pass.
- **Write or update tests with every change.** Rule-heavy code gets tests first.
- **Art:** 64 x 64 tiles, characters 64 x 96, canvas 1280 x 720, `pixelArt: true`. Menus and the HUD
  are laid out in 640 x 360 points under a 2x camera zoom (`src/ui/view.ts`).
- **Non-violent.** Challenges are friendly; nobody gets hurt; there is no game over.
- **iPad first.** Touch targets at least 44 points; landscape only; no hover-only UI.

## Privacy rules (important: the repo may be public)

- Never commit raw photos, raw map extracts, coordinates, street names, house numbers or the
  family's address. Raw material lives outside the repo (the parent's private folder).
- Generated maps contain only tiles and story markers (R21.6).
- Only stylized sprites made from photos go in `public/assets/`. Strip all photo metadata.
- No analytics, trackers or network calls in the game.

## Layout

- `src/scenes/` Boot, Title, World (map + story), HUD (goal, clues, touch controls, dialogue), End
- `src/services/` quest state machine, event bus, input state, family names
- `src/objects/` character animation helper, follower trail
- `src/audio/` audio director (music and effects from bus events) and the mute button
- `content/family.json` names shown in the game; `content/dialogue/*.ink` dialogue (compiled at build)
- `public/assets/` maps (.tmj), tilesets, sprites. See `docs/swapping-art-and-map.md`.
- `tools/map_pipeline/` fetch map data and build the Tiled map; `tools/art/` placeholder art;
  `tools/audio/` original music and sound effects (rendered to `public/assets/audio/`)

## Commands

`npm run dev` (served on the home network for the iPad), `npm test`, `npm run typecheck`,
`npm run build`, `npm run test:e2e` (WebKit smoke test; `npx playwright install webkit` first).
