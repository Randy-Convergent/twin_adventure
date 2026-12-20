import * as Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { GAME_HEIGHT, GAME_WIDTH } from './config';
import { BootScene } from './scenes/boot';
import { TitleScene } from './scenes/title';
import { WorldScene } from './scenes/world';
import { HudScene } from './scenes/hud';
import { EndScene } from './scenes/end';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1d1b2e',
  pixelArt: true,
  roundPixels: true,
  scale: {
    // EXPAND keeps 640x360 as the minimum and grows the visible area to fill the iPad's 4:3
    // screen, so there are no black bars (design 2.5).
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  input: { activePointers: 3 },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, TitleScene, WorldScene, HudScene, EndScene],
});

// Exposed for the Playwright smoke test and for poking around in the browser console.
(window as unknown as { game: Phaser.Game }).game = game;

// Offline support: the service worker caches the game after the first visit. When a new
// version is deployed, it waits and installs on the next launch.
if (import.meta.env.PROD) registerSW({ immediate: true });
