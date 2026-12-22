/**
 * The birthday ending: a surprise party in the backyard, with candles to blow out. The rules are
 * in party.ts, the words in content/birthday.json, the picture in objects/birthday-look.ts.
 */
import content from '../../content/birthday.json';
import type { PartyContent, PartyDef } from './party';
import { INTRO_QUEST } from './save';

export const birthday: PartyContent & { /** Candles on each twin's cake. */ candles: number } = content;

export const PARTY_QUEST = 'party';

export const birthdayParty: PartyDef = {
  id: PARTY_QUEST,
  param: 'party',
  content: birthday,
  quest: {
    id: PARTY_QUEST, title: 'Something is up', kind: 'main', after: [INTRO_QUEST],
    steps: [{ id: 'to_yard', goal: 'Go look in the backyard', target: PARTY_QUEST, when: { type: 'reached', place: PARTY_QUEST } }],
  },
  /** The fenced backyard, between the back deck and the gate to the court (clear of both). */
  spot: { marker: 'home_door', dx: -1, dy: -10 },
  // "Happy Birthday to You". The times match birthday_song() in tools/audio/make_audio.py.
  song: {
    key: 'jingle-birthday',
    lines: [
      { at: 0, text: 'Happy birthday to you!' },
      { at: 3600, text: 'Happy birthday to you!' },
      { at: 7200, text: 'Happy birthday, dear {twin1} and {twin2}!' },
      { at: 10_800, text: 'Happy birthday to you!' },
    ],
    ms: 15_000,
  },
  each: birthday.candles,
  eachSound: 'sfx-puff',
  says: {
    hello: 'SURPRISE!', begin: 'Tap to start the party', wish: 'Make a wish!',
    tap: 'Tap to blow out the candles', tapTwo: 'Press your button to blow out your candles', cheer: 'Hooray!',
  },
};
