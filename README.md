# Twin Adventure: "Find Lilly"

A small top-down adventure for two 9-year-old twins, set in their own neighborhood. Lilly the dog
slipped out of the gate. Follow the clues, ask their friends for help and bring her home.

Built with Phaser 4, TypeScript and Vite, with Tiled maps and Ink dialogue. Plays in a desktop
browser and on the iPad (Safari, installable to the Home Screen).

## Play it locally

```bash
npm install
npm run dev
```

Open the address Vite prints. On the iPad, use the "Network" address (same Wi-Fi).

**Controls.** Keyboard: arrows or WASD to walk, E or Enter to talk, Space or E to continue talking,
Q or Tab to swap twins, Space (or J) to jump, M for the map (M, Esc or a tap closes it), N to turn sound off and on.
iPad: put a thumb anywhere on the left half to walk; Talk, Swap and Jump buttons on the right;
tap to continue talking. The round buttons at the top right turn sound off and on and open the
map. A yellow arrow always points to the next place to go.

## Develop

| Command | What it does |
|---|---|
| `npm test` | Unit tests (quest rules, dialogue, follower trail) |
| `npm run typecheck` | TypeScript strict check |
| `npm run build` | Production build into `dist/` (installable web app, works offline) |
| `npm run test:e2e` | Plays the demo start to finish in WebKit (`npx playwright install webkit` first) |
| `npm run art` | Redraws the placeholder art |

- How the code is laid out and the rules agents follow: [CLAUDE.md](CLAUDE.md)
- Replacing placeholder art, photos and the map: [docs/swapping-art-and-map.md](docs/swapping-art-and-map.md)
- Credits: [docs/credits.md](docs/credits.md)
