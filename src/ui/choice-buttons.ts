import * as Phaser from 'phaser';
import { FONT } from '../config';
import { Choice, choiceKey, choicePush, type ChoiceInput } from '../services/choice';
import type { Push } from '../services/players';

const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;
const GAP = 14;

/** One button: its words and what it does. */
export interface ChoiceButton {
  label: string;
  run: () => void;
}

/**
 * The row of buttons on a minigame's end panel. Tap one, or pick it with the arrow keys, WASD or a
 * controller and press Action. The rules are in services/choice.ts.
 *
 * Every minigame shows its row through its `choices` field. While that is set, the HUD scene sends
 * keys and controllers here instead of to the minigame, so a minigame has no input code of its own
 * for its end panel (and TypeScript won't let a new one into the HUD without a `choices` field).
 *
 * Phaser idea: a Container groups pictures so they move and scale together. Each button is one (a
 * rectangle and its words), which is why the picked button can grow a little with one setScale().
 */
export class ChoiceButtons {
  private readonly choice: Choice;
  private readonly boxes: Phaser.GameObjects.Container[];

  /** Draws the row centered in `panel`, `y` points below its middle. The first button starts out picked, unless `o` says another (see Choice). */
  constructor(
    scene: Phaser.Scene, panel: Phaser.GameObjects.Container, y: number, w: number, private readonly buttons: ChoiceButton[],
    o: { start?: number; settle?: number } = {},
  ) {
    this.choice = new Choice(buttons.length, o.start, o.settle);
    this.boxes = buttons.map((b, i) => {
      const bg = scene.add.rectangle(0, 0, w, BTN_H, BTN_IDLE);
      const t = scene.add.text(0, 0, b.label, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
      t.setScale(Math.min(1, (w - 10) / t.width)); // fonts are wider on some devices
      const box = scene.add.container((i - (buttons.length - 1) / 2) * (w + GAP), y, [bg, t])
        .setSize(w, BTN_H).setInteractive({ useHandCursor: true });
      // the buttons can appear right under a finger that is still tapping at the game
      box.on('pointerdown', () => { if (this.choice.ready) b.run(); });
      return box;
    });
    panel.add(this.boxes);
    this.show();
  }

  /** The picked button, counted from the left (the e2e test reads it). */
  get picked(): number {
    return this.choice.picked;
  }

  /** Every frame, from the HUD scene. */
  tick(deltaMs: number): void {
    this.choice.tick(deltaMs);
  }

  /** A key press. Returns true when it was a choosing key. A key still held from the game only repeats, and does nothing. */
  key(e: KeyboardEvent): boolean {
    const i = choiceKey(e);
    if (i && !e.repeat) this.input(i);
    return !!i;
  }

  /** A controller's new presses: a push of the stick or d-pad, and A. */
  pad(push: Push | undefined, a: boolean): void {
    if (push) this.input(choicePush(push));
    else if (a) this.input('ok');
  }

  private input(i: ChoiceInput): void {
    if (this.choice.input(i)) this.buttons[this.choice.picked]!.run();
    else this.show();
  }

  private show(): void {
    this.boxes.forEach((box, i) => {
      const on = i === this.choice.picked;
      (box.getAt(0) as Phaser.GameObjects.Rectangle).setFillStyle(on ? BTN : BTN_IDLE).setStrokeStyle(on ? 4 : 2, on ? GOLD : 0xffffff);
      box.setScale(on ? 1.05 : 1);
    });
  }
}
