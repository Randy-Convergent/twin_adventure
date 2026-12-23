import * as Phaser from 'phaser';
import { FONT } from '../config';
import { bestLine, keepBests, newBestWords, type Best, type BestGame, type RoundScore } from '../services/bests';
import { difficultyOf } from '../services/difficulty';
import { bus } from '../services/event-bus';
import { family } from '../services/family';
import { storage } from '../services/storage';

const PANEL = 0x1d1b2e;
const GOLD = 0xffd166;
const CREAM = 0xf4e9c8;
const COLORS = [0xffd166, 0xe8618c, 0x3fb8a0, 0x6fb7ff, 0xff9f5a, 0xffffff];
const PIECES = 44;
const STRIP_H = 24;

/**
 * Keeps a minigame's scores, once for each round. The end panel comes up a moment after a round is
 * over, and somebody may press Done before it does, so a minigame asks when the panel comes up and
 * again when it closes; whichever is first counts.
 */
export class RoundKeeper {
  private bests?: Best[];

  constructor(private readonly game: BestGame) {}

  /** Has this round been kept already? */
  get kept(): boolean {
    return !!this.bests;
  }

  keep(round: readonly RoundScore[]): Best[] {
    return (this.bests ??= keepBests(storage(), this.game, round, difficultyOf(this.game)));
  }

  /** The next round starts, or the minigame closes. `round` is one that is over but may not be kept yet. */
  reset(round?: readonly RoundScore[]): void {
    if (round) this.keep(round);
    this.bests = undefined;
  }
}

/**
 * The best scores on a minigame's end panel: a strip under it with the best so far, and, when somebody
 * beat hers, a gold "New best!" badge on top. Confetti falls for a new best, and for a round that went
 * as well as it can (`won`).
 *
 * Phaser ideas used here:
 *  - Everything is added to the panel's own Container, so it moves and goes away with the panel.
 *  - Each piece of confetti is a small rectangle with one tween: Phaser moves it from its start to its
 *    end over a time of its own. A tween doesn't stop by itself when its picture is destroyed, so the
 *    panel's "destroy" event stops them. Rectangles take no taps, so the buttons work right away.
 */
export function showBest(
  scene: Phaser.Scene,
  panel: Phaser.GameObjects.Container,
  /** The panel's height, whether the round was a big win, and how many pictures lie behind the panel's own box. */
  o: { game: BestGame; bests: readonly Best[]; height: number; won: boolean; behind?: number },
): void {
  const names = family.twins.map((t) => t.name);
  const moving: Phaser.GameObjects.GameObject[] = [];
  panel.once(Phaser.GameObjects.Events.DESTROY, () => scene.tweens.killTweensOf(moving));

  const line = bestLine(o.game, o.bests, names, difficultyOf(o.game));
  if (line) {
    const y = o.height / 2 + STRIP_H / 2;
    const t = scene.add.text(0, y, line, { fontFamily: FONT, fontSize: '13px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5);
    panel.add([scene.add.rectangle(0, y, t.width + 28, STRIP_H, PANEL, 0.95).setStrokeStyle(2, CREAM), t]);
  }

  const news = newBestWords(o.bests, names);
  if (news || o.won) {
    const confetti = scene.add.container(0, 0, Array.from({ length: PIECES }, (_, i) => {
      const bit = scene.add.rectangle(Phaser.Math.Between(-290, 290), -panel.y - 12, 7, 11, COLORS[i % COLORS.length]).setAngle(Phaser.Math.Between(0, 90));
      scene.tweens.add({
        targets: bit, y: 360 - panel.y + 20, x: bit.x + Phaser.Math.Between(-40, 40), angle: bit.angle + Phaser.Math.Between(-500, 500),
        duration: Phaser.Math.Between(1700, 3000), delay: Phaser.Math.Between(0, 700),
      });
      moving.push(bit);
      return bit;
    }));
    panel.addAt(confetti, o.behind ?? 0);
  }
  if (!news) return;

  const words = scene.add.text(0, 0, `★ ${news} ★`, { fontFamily: FONT, fontSize: '18px', color: '#1d1b2e', fontStyle: 'bold' }).setOrigin(0.5);
  const badge = scene.add.container(0, -o.height / 2 - 18, [
    scene.add.rectangle(0, 0, words.width + 32, 32, GOLD).setStrokeStyle(3, 0x8a5a00), words,
  ]).setScale(0);
  panel.add(badge);
  moving.push(badge);
  scene.tweens.add({ targets: badge, scale: 1, delay: 350, duration: 350, ease: 'Back.Out', onStart: () => bus.emit('new-best') });
}
