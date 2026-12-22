import * as Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { GAME_HEIGHT, GAME_WIDTH, UI_ZOOM } from './config';
import { BootScene } from './scenes/boot';
import { TitleScene } from './scenes/title';
import { WorldScene } from './scenes/world';
import { HudScene } from './scenes/hud';
import { EndScene } from './scenes/end';
import { PartyScene } from './scenes/party';
import { bus } from './services/event-bus';
import { createUpdateGate } from './services/update-gate';

// Text is drawn at UI_ZOOM resolution so it stays sharp under the zoomed UI camera.
type TextFactory = (x: number, y: number, text: string | string[], style?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text;
const factory = Phaser.GameObjects.GameObjectFactory.prototype as unknown as { text: TextFactory };
const makeText = factory.text;
factory.text = function (this: Phaser.GameObjects.GameObjectFactory, x, y, text, style) {
  return makeText.call(this, x, y, text, { resolution: UI_ZOOM, ...style });
};

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1d1b2e',
  pixelArt: true,
  roundPixels: true,
  scale: {
    // EXPAND keeps 1280x720 as the minimum and grows the visible area to fill the iPad's 4:3
    // screen, so there are no black bars (design 2.5).
    mode: Phaser.Scale.EXPAND,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  input: { activePointers: 3 },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, TitleScene, WorldScene, HudScene, EndScene, PartyScene],
});

// Exposed for the Playwright smoke test and for poking around in the browser console.
(window as unknown as { game: Phaser.Game }).game = game;

// Offline support: the service worker caches the game after the first visit. It checks for a
// new version on launch, whenever the app comes back to the front (an iPad Home Screen app is
// usually resumed, not relaunched) and every 30 minutes. A new version takes over on its own,
// but only on the title screen or the ending, so nobody loses an adventure in progress, even
// with the game open in two places (see services/update-gate.ts).
if (import.meta.env.PROD) {
  const gate = createUpdateGate({
    activate: () => void updateSW(),
    reload: () => window.location.reload(),
  });
  bus.on('update-safe', (safe: boolean) => gate.setSafe(safe));
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => gate.newVersionReady(),
    // called instead of an immediate reload once the new version is in charge
    onNeedReload: () => gate.versionSwitched(),
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = (): void => void registration.update().catch(() => undefined);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      setInterval(check, 30 * 60 * 1000);
    },
  });
}
