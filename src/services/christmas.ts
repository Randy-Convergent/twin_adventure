/**
 * The Christmas ending: everyone meets at a big tree on the street, sings, and the twins turn on
 * its lights. The rules are in party.ts, the words and the days in content/christmas.json, the
 * picture in objects/christmas-look.ts.
 *
 * After its last day (`closes`) the tree is put away, and the quest leaves the save with it.
 */
import content from '../../content/christmas.json';
import type { PartyContent, PartyDef } from './party';
import { INTRO_QUEST } from './save';

export const christmas: PartyContent & { /** Lights on each twin's side of the tree. */ lights: number } = content;

export const CHRISTMAS_QUEST = 'christmas';

/** A beat of the carol, in ms: CAROL_BEAT in tools/audio/make_audio.py. */
const BEAT = 400;

export const christmasParty: PartyDef = {
  id: CHRISTMAS_QUEST,
  param: 'christmas',
  content: christmas,
  quest: {
    id: CHRISTMAS_QUEST, title: 'The Christmas tree', kind: 'main', after: [INTRO_QUEST],
    steps: [{ id: 'to_tree', goal: 'Go see the big tree on our street', target: CHRISTMAS_QUEST, when: { type: 'reached', place: CHRISTMAS_QUEST } }],
  },
  /** The lawn between two houses, a short walk down the street from home. The twins come to it from the sidewalk in front. */
  spot: { marker: 'home_door', dx: 16, dy: 1 },
  // "We Wish You a Merry Christmas" (a public-domain carol). The times match carol() in tools/audio/make_audio.py.
  song: {
    key: 'jingle-christmas',
    lines: [
      { at: 0, text: 'We wish you a merry Christmas!' },
      { at: 6 * BEAT, text: 'We wish you a merry Christmas!' },
      { at: 12 * BEAT, text: 'We wish you a merry Christmas,' },
      { at: 18 * BEAT, text: 'and a happy New Year!' },
      { at: 24 * BEAT, text: 'Good tidings we bring to you and your kin!' },
      { at: 36 * BEAT, text: 'We wish you a merry Christmas,' },
      { at: 42 * BEAT, text: 'and a happy New Year!' },
    ],
    ms: 21_000,
  },
  snowyNight: true,
  each: christmas.lights,
  eachSound: 'sfx-bell',
  says: {
    hello: 'Merry Christmas!', begin: 'Tap to sing a carol', wish: 'Light up the tree!',
    tap: 'Tap to turn on the lights', tapTwo: 'Press your button to turn on your lights', cheer: 'It\'s beautiful!',
  },
};
