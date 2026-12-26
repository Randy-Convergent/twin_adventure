import * as Phaser from 'phaser';
import { consume, inputState } from '../services/input-state';
import { KEYS, NO_INPUT, PadReader, keyAxes, keyButton, type PlayerCount, type PlayerInput } from '../services/players';
import { readPads } from '../services/pads';

/**
 * What each player does this frame: keys, controllers and (from the HUD) the iPad's touch controls.
 * The scenes where the twins walk (World and the inside of the house) each make one in create().
 *
 * Movement reads the keys held down each frame. Buttons (Action, Jump, Swap) use key events, so a
 * quick tap is never missed between frames.
 */
export class Controls {
  /** Keys held down right now (KeyboardEvent.code). */
  private held = new Set<string>();
  /** Button presses waiting for the next frame, per player (two players only; one player uses inputState). */
  private pending = [{ action: false, jump: false, swap: false, light: false }, { action: false, jump: false, swap: false, light: false }];
  private pads = [new PadReader(), new PadReader()];
  /** With two players, whose twin the iPad's touch controls steer. */
  toucher = 0;

  /** `quiet` says when button presses count for nothing: in a conversation, and in the frame that closed one. */
  constructor(scene: Phaser.Scene, private readonly players: PlayerCount, private readonly quiet: () => boolean) {
    const kb = scene.input.keyboard;
    if (!kb) return;
    kb.addCapture('TAB,SPACE,SHIFT');
    kb.on('keydown', (e: KeyboardEvent) => {
      this.held.add(e.code);
      if (this.quiet()) return;
      if (this.players === 1) {
        const b = keyButton(KEYS.one, e.code);
        if (b) inputState[b] = true;
        return;
      }
      ([KEYS.p1, KEYS.p2] as const).forEach((layout, i) => {
        const b = keyButton(layout, e.code);
        if (b && b !== 'swap') this.pending[i]![b] = true;
      });
    });
    kb.on('keyup', (e: KeyboardEvent) => this.held.delete(e.code));
    scene.game.events.on(Phaser.Core.Events.BLUR, this.clear, this);
    scene.events.once('shutdown', () => scene.game.events.off(Phaser.Core.Events.BLUR, this.clear, this));
  }

  /** Forgets every key held down: a key let go while the game was paused or hidden sends no keyup here. */
  clear(): void {
    this.held.clear();
    for (const p of this.pending) p.action = p.jump = p.swap = p.light = false;
  }

  /** Controller buttons held right now count as already down, not as new presses. */
  settle(): void {
    for (const p of this.pads) p.reset();
  }

  /**
   * With one player any controller steers; with two, each twin has her own (services/pads.ts).
   * `busy`: nobody walks (a conversation, or the map).
   */
  read(busy: boolean): PlayerInput[] {
    const pads = readPads(this.players);
    // the button press that closed a conversation (A on a controller) must not also open the next one
    const quiet = busy || this.quiet();
    if (this.players === 1) {
      const k = keyAxes(KEYS.one, this.held);
      const p = this.pads[0]!.read(pads[0]);
      let x = k.x || p.x || inputState.stickX;
      let y = k.y || p.y || inputState.stickY;
      const swap = consume('swap') || p.swap;
      const action = consume('action') || p.action;
      const jump = consume('jump') || p.jump;
      const light = consume('light') || p.light;
      if (busy) x = y = 0;
      return [{ x, y, swap: !quiet && swap, action: !quiet && action, jump: !quiet && jump, light: !quiet && light, map: p.map }];
    }
    // With two players the iPad's touch controls steer player 1, or player 2 while she is the only one
    // without a controller, so nobody is left standing. Swap does nothing here.
    const touch = { x: inputState.stickX, y: inputState.stickY, action: consume('action'), jump: consume('jump'), light: consume('light') };
    consume('swap');
    this.toucher = pads[0] && !pads[1] ? 1 : 0;
    return ([KEYS.p1, KEYS.p2] as const).map((layout, i) => {
      const k = keyAxes(layout, this.held);
      const p = this.pads[i]!.read(pads[i]);
      const press = this.pending[i]!;
      const t = i === this.toucher ? touch : { x: 0, y: 0, action: false, jump: false, light: false };
      const out: PlayerInput = busy ? { ...NO_INPUT, map: p.map } : {
        x: k.x || p.x || t.x,
        y: k.y || p.y || t.y,
        action: !quiet && (press.action || p.action || t.action),
        jump: !quiet && (press.jump || p.jump || t.jump),
        light: !quiet && (press.light || p.light || t.light),
        swap: false,
        map: p.map,
      };
      press.action = press.jump = press.swap = press.light = false;
      return out;
    });
  }
}
