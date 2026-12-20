import * as Phaser from 'phaser';

/**
 * One shared event emitter. Scenes never call each other directly; they emit and listen here
 * (design section 3, "Key pattern"). Event names used in the demo:
 *   quest-updated (stage)        clue-collected (item)
 *   dialogue-start (knot, vars)  dialogue-end (knot)
 *   swap                         leader-changed (index)
 *   mute-toggle (asks the AudioDirector to flip the sound on or off)
 *   update-safe (bool: whether a new version may reload the page now)
 */
export const bus = new Phaser.Events.EventEmitter();
