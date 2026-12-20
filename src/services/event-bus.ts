import * as Phaser from 'phaser';

/**
 * One shared event emitter. Scenes never call each other directly; they emit and listen here
 * (design section 3, "Key pattern"). Event names used in the demo:
 *   quest-updated (stage)        clue-collected (item)
 *   dialogue-start (knot, vars)  dialogue-end (knot)
 *   swap
 */
export const bus = new Phaser.Events.EventEmitter();
