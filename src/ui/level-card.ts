import * as Phaser from 'phaser';
import { FONT } from '../config';
import { DIFFICULTIES, DIFFICULTY_NAMES, difficultyOf, levelWords, type Difficulty, type LeveledGame } from '../services/difficulty';
import { hoopsKey } from '../services/hoops';
import type { Push } from '../services/players';
import { UNLOCK_NAMES } from '../services/quests';
import { ChoiceButtons } from './choice-buttons';
import { viewSize } from './view';

const PANEL = 0x1d1b2e;
const CREAM = 0xf4e9c8;
const BTN_IDLE = 0x2a2d4a;
const BTN_W = 156;
const GAP = 14; // the space ChoiceButtons leaves between buttons
/** Presses do nothing for this long (ms), so the last tap of a conversation doesn't also pick. */
const SETTLE = 300;

/**
 * "Easy, Medium or Hard?": the card before a minigame starts, and behind "Level" on its end panel.
 * The words and the choices are in services/difficulty.ts.
 *
 * Phaser idea: a tap runs its button at once, in the middle of Phaser handing out that tap. If the
 * minigame opened right then, the same tap could reach it too. So the card only remembers what was
 * picked, and acts on it in tick(), which the HUD scene calls every frame.
 */
export class LevelCard {
  private root?: Phaser.GameObjects.Container;
  private choices?: ChoiceButtons;
  private then?: (picked?: Difficulty) => void;
  private answer?: { picked?: Difficulty };

  constructor(private readonly scene: Phaser.Scene) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  /** Ask how hard this game should be. `then` gets the answer, or nothing if they went back. The last choice starts out picked. */
  ask(game: LeveledGame, then: (picked?: Difficulty) => void): void {
    this.close();
    this.then = then;
    const s = this.scene;
    const { width, height } = viewSize(s);
    const shade = s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    const panel = s.add.container(width / 2, height / 2);
    this.root = s.add.container(0, 0, [shade, panel]).setDepth(320); // over a minigame's end panel
    panel.add(s.add.rectangle(0, 0, 540, 250, PANEL, 0.97).setStrokeStyle(3, CREAM));
    const line = (y: number, text: string, size: number, color: string) => panel.add(s.add.text(0, y, text, {
      fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center', wordWrap: { width: 500 },
    }).setOrigin(0.5, 0));
    line(-112, UNLOCK_NAMES[game], 22, '#ffd166');
    line(-80, 'Pick the one that sounds fun. You can change it any time.', 14, '#ffffff');
    this.choices = new ChoiceButtons(s, panel, -28, BTN_W, DIFFICULTIES.map((d) => ({ label: DIFFICULTY_NAMES[d], run: () => this.pick(d) })), {
      start: DIFFICULTIES.indexOf(difficultyOf(game)), settle: SETTLE,
    });
    DIFFICULTIES.forEach((d, i) => {
      panel.add(s.add.text((i - 1) * (BTN_W + GAP), 4, levelWords(game)[d], {
        fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center', wordWrap: { width: BTN_W - 8 },
      }).setOrigin(0.5, 0));
    });
    const back = s.add.container(0, 92, [
      s.add.rectangle(0, 0, 110, 44, BTN_IDLE).setStrokeStyle(2, 0xffffff),
      s.add.text(0, 0, 'Back', { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5),
    ]).setSize(110, 44).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.back());
    panel.add(back);
  }

  /** Put the card away without an answer. */
  close(): void {
    this.root?.destroy();
    this.root = this.choices = this.then = this.answer = undefined;
  }

  /** Esc, P or Backspace, or a controller's B or Start. */
  back(): void {
    this.answer ??= {};
  }

  key(e: KeyboardEvent): void {
    if (hoopsKey(e.key) === 'quit') this.back();
    else this.choices?.key(e);
  }

  pad(push: Push | undefined, a: boolean): void {
    this.choices?.pad(push, a);
  }

  /** Every frame from the HUD scene. */
  tick(deltaMs: number): void {
    this.choices?.tick(deltaMs);
    const { answer, then } = this;
    if (!answer) return;
    this.close();
    then?.(answer.picked);
  }

  private pick(picked: Difficulty): void {
    this.answer ??= { picked };
  }
}
