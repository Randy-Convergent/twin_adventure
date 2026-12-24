import * as Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { GAME_HEIGHT, GAME_WIDTH, UI_ZOOM } from './config';
import { BootScene } from './scenes/boot';
import { TitleScene } from './scenes/title';
import { WorldScene } from './scenes/world';
import { HouseScene } from './scenes/house';
import { HudScene } from './scenes/hud';
import { EndScene } from './scenes/end';
import { PartyScene } from './scenes/party';
import { bus } from './services/event-bus';
import { createUpdateGate } from './services/update-gate';
import { createFreshStart } from './services/fresh-start';
import { eraseAll } from './services/save';
import { closeStorage } from './services/storage';
import { inUse } from './services/pads';
import { KeepAwake } from './services/keep-awake';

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
  input: { activePointers: 4 },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, TitleScene, WorldScene, HouseScene, HudScene, EndScene, PartyScene],
});

// Exposed for the Playwright smoke test and for poking around in the browser console.
(window as unknown as { game: Phaser.Game }).game = game;

// A tablet dims its screen when nobody touches it, even while controllers are played (services/keep-awake.ts).
const keepAwake = new KeepAwake(navigator.wakeLock as WakeLock | undefined);
const pads = () => (navigator.getGamepads?.() ?? []).filter((p) => p !== null);
game.events.on(Phaser.Core.Events.STEP, () => keepAwake.tick(pads().some(inUse), performance.now()));
window.addEventListener('pointerup', () => keepAwake.touched(performance.now(), pads().length > 0));

// "Fresh start" on the pause menu's Save file page (see services/fresh-start.ts). The page loads
// again without anything after the ? in its address, so it opens on the title screen.
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('twin-adventure') : undefined;
const freshStart = createFreshStart({
  // not storage(), which gives nothing once saving has stopped
  erase: () => {
    try {
      return eraseAll(window.localStorage);
    } catch {
      return eraseAll(null); // the browser keeps nothing for this game
    }
  },
  stopSaving: closeStorage,
  tellOthers: () => tabs?.postMessage('fresh-start'),
  reload: () => window.location.replace(window.location.pathname),
});
bus.on('fresh-start', (failed: () => void) => freshStart.begin(failed));
tabs?.addEventListener('message', (e) => {
  if (e.data === 'fresh-start') freshStart.heard();
});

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
