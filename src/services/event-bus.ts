import * as Phaser from 'phaser';

/**
 * One shared event emitter. Scenes never call each other directly; they emit and listen here
 * (design section 3, "Key pattern"). Event names used in the demo:
 *   quest-updated (stage)        clue-collected (item)
 *   dialogue-start (knot, vars)  dialogue-end (knot, outcome: what a choice decided, or '')
 *   swap                         leader-changed (index)
 *   mute-toggle (asks the AudioDirector to flip the sound on or off)
 *   update-safe (bool: whether a new version may reload the page now)
 *   menu-open (bool: the pause menu opened or closed; World pauses)   volume-set (0..1)
 *   restart (start the adventure over)   go-title (back to the title screen)
 *   map-pick (fx, fy, go: a tap on the map popout; go = it was a double tap)   teleported
 *   jumped   gate-moved (open: a yard gate swung open, or shut)
 *   library-open (a twin pressed Action at the little library: the HUD shows the bookshelf)
 *   library-close (the bookshelf closed: World lets the twins walk again)
 *   book-read ({ newStar, trophy }: a book was read to the end and its prize shows, for its sound)
 *   hoops-open (twin: a twin pressed Action on the basketball court: the HUD starts the game)
 *   hoops-close (the basketball game closed: World lets the twins walk again)
 *   hoops-shot (result: a shot landed, for its sound)   hoops-over (a round of shots ended)
 *   archery-open (twin: a twin pressed Action at the archery target: the HUD starts the game)
 *   archery-close (the archery game closed: World lets the twins walk again)
 *   archery-shot (points: an arrow landed, for its sound)   archery-over (a round of arrows ended)
 *   horse-ride-open (twin, horse: a twin pressed Action at a horse inside the pasture: the HUD starts the ride on that horse)
 *   horse-ride-close (the horse ride closed: World lets the twins walk again)
 *   horse-ride (RideEvent: a hop, an apple, a jump, a bump or the finish, for its sound)
 *   horse-ride-over (a round of rides ended)
 *   golf-open (twin, mode: Dad takes the twins golfing, 'range' or 'course': the HUD starts the game)
 *   golf-close (golf closed: World lets the twins walk again)
 *   golf-shot (GolfSound: a swing, a ball in the cup or on a flag, or a splash, for its sound)   golf-over (a round ended)
 *   bounced (level: a big bounce took off on the trampoline, 1 to 4, for its boing)
 *   bike (riding: a twin hopped on a bike, or off it)
 *   family-ride (on: Mom and Dad set off on the family bike ride, or it ended)
 *   hud-ready (the HUD has started: World answers with quest-updated and clue-collected, for a saved game)
 *   save-now (write the autosave now, e.g. before the pause menu downloads a save file)
 *   load-save (a save file was loaded: World starts again from it; see services/save.ts)
 *   settings-loaded (a save file replaced the stored settings: the audio director reads them again)
 *   quest-goal (goal, lines: the HUD's goal line and the Quests page's list, names still in {braces})
 *   quest-done (title, unlocked: a side quest finished and the minigame it opened, for the banner)
 *   quest-follow-next (the Quests page asks to follow the next active side quest)
 *   hint (knot, vars: the twins seem stuck, so the HUD shows the hint this knot says; see services/hints.ts)
 *   unlock-all (on: the pause menu's "Unlock all games" switch changed)
 */
export const bus = new Phaser.Events.EventEmitter();
