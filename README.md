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

**Controls.** Keyboard: arrows or WASD to walk, Space/E to talk and continue, Q or Tab to swap
twins. iPad: put a thumb anywhere on the left half to walk; Talk and Swap buttons on the right;
tap to continue talking. A yellow arrow always points to the next place to go.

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
