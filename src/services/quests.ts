/**
 * Every quest in the game, as data for the quest log (quest-log.ts).
 *
 * The main quest is the lost-pet intro (quest.ts): the scenario picked on the title screen decides
 * its goal lines. Once the pet is home the neighborhood is free to explore, and the side quests
 * unlock (`after: [INTRO_QUEST]`).
 *
 * The first side quests each introduce a minigame, and the minigame stays locked until its quest
 * is done (the parent's rule, see CLAUDE.md: every new minigame ships with a quest that unlocks
 * it). Each one is offered by a person (a "!" over them), asks for something small (find a lost
 * ball, ask a grown-up), and ends at the minigame, which then opens.
 *
 * The mystery key (KEY_QUEST) is the exception: nobody offers it. The pet that came home brought it,
 * so it starts by itself, and it opens the sticker book.
 *
 * Dialogue for these lives in content/dialogue/quests.ink, by knot name:
 *   q_<quest>_offer           the giver offers the quest
 *   q_<quest>_<step>          the line when that step is done (talking to someone, picking
 *                             something up, or getting somewhere)
 *   q_<quest>_locked          a hint, when someone tries the minigame before its quest is done
 *
 * Plain TypeScript: tested in tests/unit/quests.test.ts.
 */
import type { QuestDef, QuestLog } from './quest-log';
import { CHRISTMAS_QUEST } from './christmas';
import { INTRO_QUEST, introQuest, type Route } from './quest';
import type { LookId } from './looks';
import type { Scenario, Spot } from './scenarios';

/** The minigames a quest can unlock. */
export type Minigame = 'library' | 'hoops' | 'archery' | 'trampoline' | 'bikes' | 'horses' | 'golf' | 'bird' | 'lava' | 'fishing' | 'drone' | 'pancakes' | 'snowball' | 'garden' | 'cattree' | 'topgolf';
export const MINIGAMES: readonly Minigame[] = ['library', 'hoops', 'archery', 'trampoline', 'bikes', 'horses', 'golf', 'bird', 'lava', 'fishing', 'drone', 'pancakes', 'snowball', 'garden', 'cattree', 'topgolf'];

/** How the "Quest complete" banner names each minigame it opens. */
export const UNLOCK_NAMES: Record<Minigame, string> = {
  library: 'The little library', hoops: 'Basketball', archery: 'Archery', trampoline: 'The trampoline', bikes: 'Bike riding', horses: 'Horse riding',
  golf: 'Golf with Dad', bird: 'The bird chase', lava: 'The floor is lava', fishing: 'Fishing at the creek', drone: 'The drone', pancakes: "Mom's pancake stack",
  snowball: 'The snowball fight', garden: 'Strawberry tag with Mom', cattree: "Stormy's cat tree", topgolf: 'Lobb Golf with Dad',
};

/** Something a quest asks the twins to find: drawn in code (objects/quest-items.ts), shown only while it is wanted. */
export interface QuestItem {
  id: string;
  spot: Spot;
}

interface ItemQuest extends QuestDef {
  /** Things to find, picked up with { type: 'picked', item: id }. */
  items?: QuestItem[];
}

export interface SideQuest extends ItemQuest {
  /** The minigame this quest unlocks. */
  unlocks: Minigame;
  /**
   * The seasonal look this quest and its minigame need (services/looks.ts). While that look is
   * off the quest rests (QuestLog.rest) and the minigame is closed, even with "Unlock all games".
   */
  look?: LookId;
}

/**
 * The minigame quests. Places a step can lead to (`reached` with `place`, and arrow targets):
 * library, court, archery, trampoline, bikes, pasture, cubby, playground, fishing, deck, snowfort, cat_tree, a person's id, or a quest item's id.
 */
export const SIDE_QUESTS: readonly SideQuest[] = [
  {
    id: 'library', title: 'A book to return', kind: 'side', giver: 'friend2', after: [INTRO_QUEST], unlocks: 'library',
    steps: [{ id: 'return_book', goal: "Put {friend2}'s book in the little library", target: 'library', when: { type: 'reached', place: 'library' } }],
  },
  {
    // Only while the snow is on. It comes before Mom's and Dad's other quests, because snow doesn't
    // last. When the Christmas ending has brought the snow they come over and start it themselves
    // (snowTalkDue); any other time either of them offers it. Olivia's fort is on the open snow
    // between her and the creek (FORT_SPOT in snowball.ts).
    id: 'snowball', title: 'Warm mittens first', kind: 'side', giver: 'parent2', alsoGiver: 'parent', after: [INTRO_QUEST], unlocks: 'snowball', look: 'snow',
    items: [{ id: 'mittens', spot: { marker: 'friend1', dx: 1, dy: -2 } }],
    steps: [
      { id: 'find_mittens', goal: "Find the mittens by {friend1}'s house", target: 'mittens', when: { type: 'picked', item: 'mittens' } },
      { id: 'to_fort', goal: 'Take the mittens to the snow fort', target: 'snowfort', when: { type: 'reached', place: 'snowfort' } },
    ],
  },
  {
    id: 'hoops', title: 'The lost basketball', kind: 'side', giver: 'friend3', after: [INTRO_QUEST], unlocks: 'hoops',
    items: [{ id: 'basketball', spot: { marker: 'playground', dx: 1, dy: 1 } }],
    steps: [
      { id: 'find_ball', goal: "Find {friend3}'s basketball", target: 'basketball', when: { type: 'picked', item: 'basketball' } },
      { id: 'give_ball', goal: 'Bring the ball to {friend3}', target: 'friend3', when: { type: 'talked', who: 'friend3' } },
    ],
  },
  {
    id: 'archery', title: 'Arrows for the target', kind: 'side', giver: 'parent', after: [INTRO_QUEST], unlocks: 'archery',
    items: [{ id: 'arrows', spot: { prop: 'barn', dx: -3 } }],
    steps: [
      { id: 'find_arrows', goal: 'Find the arrows by the barn', target: 'arrows', when: { type: 'picked', item: 'arrows' } },
      { id: 'to_target', goal: 'Take the arrows to the target', target: 'archery', when: { type: 'reached', place: 'archery' } },
    ],
  },
  {
    id: 'trampoline', title: 'Can we bounce?', kind: 'side', giver: 'friend1', after: [INTRO_QUEST], unlocks: 'trampoline',
    steps: [
      { id: 'ask_mom', goal: 'Ask {parent2_name} about the trampoline', target: 'parent2', when: { type: 'talked', who: 'parent2' } },
      { id: 'go_bounce', goal: 'Go to the trampoline', target: 'trampoline', when: { type: 'reached', place: 'trampoline' } },
    ],
  },
  {
    id: 'bikes', title: 'Helmets first', kind: 'side', giver: 'parent2', after: [INTRO_QUEST], unlocks: 'bikes',
    items: [{ id: 'helmets', spot: { marker: 'clue_tag', dx: 1 } }],
    steps: [
      { id: 'find_helmets', goal: 'Find your bike helmets', target: 'helmets', when: { type: 'picked', item: 'helmets' } },
      { id: 'to_bikes', goal: 'Go to your bikes', target: 'bikes', when: { type: 'reached', place: 'bikes' } },
    ],
  },
  {
    id: 'horses', title: 'An apple for the horses', kind: 'side', giver: 'parent', after: [INTRO_QUEST, 'archery'], unlocks: 'horses',
    items: [{ id: 'apple', spot: { marker: 'pasture', dx: 1, dy: -3 } }],
    steps: [
      { id: 'find_apple', goal: 'Find an apple for the horses', target: 'apple', when: { type: 'picked', item: 'apple' } },
      { id: 'to_pasture', goal: 'Take the apple to the horses', target: 'pasture', when: { type: 'reached', place: 'pasture' } },
    ],
  },
  {
    // Dad has been practicing his swing in the yard and the field; once his three balls are back,
    // he takes the twins golfing (a talk with Dad then offers the course)
    id: 'golf', title: "Dad's lucky golf balls", kind: 'side', giver: 'parent', after: [INTRO_QUEST], unlocks: 'golf',
    items: [
      { id: 'golf_ball1', spot: { marker: 'home_door', dx: -2, dy: 2 } },
      { id: 'golf_ball2', spot: { marker: 'archery', dx: -3, dy: 2 } },
      { id: 'golf_ball3', spot: { marker: 'playground', dx: -2, dy: 1 } },
    ],
    steps: [
      { id: 'find_ball1', goal: "Find Dad's first golf ball", target: 'golf_ball1', when: { type: 'picked', item: 'golf_ball1' } },
      { id: 'find_ball2', goal: "Find Dad's second golf ball", target: 'golf_ball2', when: { type: 'picked', item: 'golf_ball2' } },
      { id: 'find_ball3', goal: "Find Dad's last golf ball", target: 'golf_ball3', when: { type: 'picked', item: 'golf_ball3' } },
      { id: 'give_balls', goal: 'Bring the golf balls to {parent_name}', target: 'parent', when: { type: 'talked', who: 'parent' } },
    ],
  },
  {
    // A little blue bird visits Cubby by the front door. Once Cubby has its feather, Action next
    // to her offers the chase (as Cubby or as the bird).
    id: 'bird', title: 'The little blue feather', kind: 'side', giver: 'friend2', after: [INTRO_QUEST, 'library'], unlocks: 'bird',
    items: [{ id: 'feather', spot: { marker: 'lilly_spot', dx: 1, dy: 1 } }],
    steps: [
      { id: 'find_feather', goal: 'Find the blue feather by the creek', target: 'feather', when: { type: 'picked', item: 'feather' } },
      { id: 'show_cubby', goal: 'Show the feather to {cat2}', target: 'cubby', when: { type: 'reached', place: 'cubby' } },
    ],
  },
  {
    // Olivia saw a fish with a mustache. Her pole is on the trail in the big field, and the fishing
    // sign is where the field meets the creek (FISHING_SPOT in fishing.ts).
    id: 'fishing', title: 'The fish with a mustache', kind: 'side', giver: 'friend3', after: [INTRO_QUEST, 'hoops'], unlocks: 'fishing',
    items: [{ id: 'fishing_pole', spot: { marker: 'archery', dx: -6, dy: -10 } }],
    steps: [
      { id: 'find_pole', goal: "Find {friend3}'s fishing pole on the trail", target: 'fishing_pole', when: { type: 'picked', item: 'fishing_pole' } },
      { id: 'to_creek', goal: 'Go to the fishing sign by the creek', target: 'fishing', when: { type: 'reached', place: 'fishing' } },
    ],
  },
  {
    // Floor-is-lava is a race against the clock, so it needs Ellie's stopwatch. She lost it while
    // they were all bouncing.
    id: 'lava', title: "Ellie's lost stopwatch", kind: 'side', giver: 'friend1', after: [INTRO_QUEST, 'trampoline'], unlocks: 'lava',
    items: [{ id: 'stopwatch', spot: { marker: 'trampoline', dx: -4, dy: 1 } }],
    steps: [
      { id: 'find_watch', goal: "Find {friend1}'s stopwatch by the trampoline", target: 'stopwatch', when: { type: 'picked', item: 'stopwatch' } },
      { id: 'to_playground', goal: 'Take the stopwatch to the playground', target: 'playground', when: { type: 'reached', place: 'playground' } },
    ],
  },
  {
    // Dad wants to take the twins to Lobb Golf, at night. He left his golf glove at Marge's when he showed
    // her his swing, and Mom has to say yes to staying up late. It comes after golf, whose invite then
    // offers both.
    id: 'topgolf', title: 'A night out with Dad', kind: 'side', giver: 'parent', after: [INTRO_QUEST, 'golf'], unlocks: 'topgolf',
    items: [{ id: 'golf_glove', spot: { marker: 'friend2', dx: 2 } }],
    steps: [
      { id: 'find_glove', goal: "Find {parent_name}'s golf glove by {friend2}'s house", target: 'golf_glove', when: { type: 'picked', item: 'golf_glove' } },
      { id: 'ask_mom', goal: 'Ask {parent2_name} if you can stay up late', target: 'parent2', when: { type: 'talked', who: 'parent2' } },
      { id: 'tell_dad', goal: 'Tell {parent_name} the good news', target: 'parent', when: { type: 'talked', who: 'parent' } },
    ],
  },
  {
    // Dad wants photos of the neighborhood from the air, but the wind took his list off the deck.
    // It comes after golf, so its offer never covers his reminder about the golf balls.
    id: 'drone', title: "Dad's photo list", kind: 'side', giver: 'parent', after: [INTRO_QUEST, 'golf'], unlocks: 'drone',
    items: [{ id: 'photo_list', spot: { marker: 'clue_ball', dx: -4, dy: -2 } }],
    steps: [
      { id: 'find_list', goal: "Find {parent_name}'s photo list", target: 'photo_list', when: { type: 'picked', item: 'photo_list' } },
      { id: 'to_deck', goal: 'Take the list to the back deck', target: 'deck', when: { type: 'reached', place: 'deck' } },
    ],
  },
  {
    // Mom is making pancakes outside, on a griddle. The eggs are in front of the barn, she left her
    // blueberries by the creek, and Marge (who read about a dragon who loves pancakes) has syrup.
    id: 'pancakes', title: 'A pancake breakfast', kind: 'side', giver: 'parent2', after: [INTRO_QUEST, 'bikes'], unlocks: 'pancakes',
    items: [
      { id: 'eggs', spot: { prop: 'barn', dx: 1, dy: 1 } },
      { id: 'blueberries', spot: { marker: 'archery', dx: 3, dy: 8 } },
    ],
    steps: [
      { id: 'find_eggs', goal: 'Get the basket of eggs by the barn', target: 'eggs', when: { type: 'picked', item: 'eggs' } },
      { id: 'find_berries', goal: "Find {parent2_name}'s blueberries by the creek", target: 'blueberries', when: { type: 'picked', item: 'blueberries' } },
      { id: 'ask_syrup', goal: 'Ask {friend2} for some syrup', target: 'friend2', when: { type: 'talked', who: 'friend2' } },
      { id: 'give_food', goal: 'Bring it all to {parent2_name}', target: 'parent2', when: { type: 'talked', who: 'parent2' } },
    ],
  },
  {
    // Mom wants a big game of tag in her garden, so the twins invite every friend: Ellie, Marge and
    // then Olivia at the court, with the berry basket on the way home. It comes after the pancakes,
    // so its offer never covers what she still needs for those.
    id: 'garden', title: 'Everyone is invited', kind: 'side', giver: 'parent2', after: [INTRO_QUEST, 'pancakes'], unlocks: 'garden',
    items: [{ id: 'berry_basket', spot: { marker: 'playground', dx: 3, dy: 2 } }],
    steps: [
      { id: 'ask_friend1', goal: 'Invite {friend1} to play tag', target: 'friend1', when: { type: 'talked', who: 'friend1' } },
      { id: 'ask_friend2', goal: 'Invite {friend2} to play tag', target: 'friend2', when: { type: 'talked', who: 'friend2' } },
      { id: 'ask_friend3', goal: 'Invite {friend3} to play tag', target: 'friend3', when: { type: 'talked', who: 'friend3' } },
      { id: 'find_basket', goal: "Find {parent2_name}'s berry basket at the playground", target: 'berry_basket', when: { type: 'picked', item: 'berry_basket' } },
      { id: 'tell_mom', goal: 'Tell {parent2_name} everyone is coming', target: 'parent2', when: { type: 'talked', who: 'parent2' } },
    ],
  },
  {
    // Dad is building Stormy a tall cat tree. It needs rope for the posts, which he lent to Olivia, and
    // Stormy's toys, which she hid by the creek. It comes after golf, like the drone, so its offer never
    // covers his reminder about the golf balls.
    id: 'cattree', title: 'The tallest cat tree', kind: 'side', giver: 'parent', after: [INTRO_QUEST, 'golf'], unlocks: 'cattree',
    items: [{ id: 'cat_toys', spot: { marker: 'stormy', dx: 1 } }],
    steps: [
      { id: 'ask_rope', goal: 'Ask {friend3} for the rope', target: 'friend3', when: { type: 'talked', who: 'friend3' } },
      { id: 'find_toys', goal: "Find {cat}'s toys by the creek", target: 'cat_toys', when: { type: 'picked', item: 'cat_toys' } },
      { id: 'to_tree', goal: 'Bring it all to {cat} at home', target: 'cat_tree', when: { type: 'reached', place: 'cat_tree' } },
    ],
  },
];

/** The quest that opens the snowball fight. */
export const SNOW_QUEST = 'snowball';

/** The lost pet itself, once it is home: who to talk to and where the arrow points in the mystery key quest. */
export const HOME_PET = 'home_pet';

/**
 * The mystery the lost pet brings home: an old key with a riddle on its tag. Nobody gives this
 * quest, so it starts as soon as the pet is home (in an older save too). The two riddles have no
 * `target`, so no arrow gives the answer away; the hints do, after a while. The fishing sign has
 * its own place name here, so this and Olivia's fishing quest can both end up there.
 */
export const KEY_QUEST: ItemQuest = {
  id: 'key', title: 'The mystery key', kind: 'side', after: [INTRO_QUEST],
  items: [{ id: 'old_box', spot: { marker: 'pasture', dx: 12, dy: -3 } }],
  steps: [
    { id: 'look', goal: 'See what {pet} found', target: HOME_PET, when: { type: 'talked', who: HOME_PET } },
    { id: 'fish_sign', goal: 'Riddle: "Look by the sign where silly fish splash."', when: { type: 'reached', place: 'fish_sign' } },
    { id: 'open_box', goal: 'Riddle: "Look where long tails swish and big teeth crunch."', when: { type: 'picked', item: 'old_box' } },
  ],
};

/** Is the sticker book open? Once the mystery key has opened its box, or with "Unlock all games" on. */
export function stickerBookOpen(state: (quest: string) => string | undefined, all = false): boolean {
  return state(INTRO_QUEST) === 'done' && (all || state(KEY_QUEST.id) === 'done');
}

/** Every quest, for this scenario: the intro first. The mystery key is last, so a quest the twins take on is the one they follow. */
export function allQuests(s: Scenario, route?: Route): QuestDef[] {
  return [introQuest(s.goals, route), ...SIDE_QUESTS, KEY_QUEST];
}

/** Who to talk to for a quest, with names in {braces}: "{parent2_name} or {parent_name}". Undefined when it starts by itself. */
export function giverNames(q: QuestDef): string | undefined {
  const name = (who: string) => `{${who === 'parent' || who === 'parent2' ? `${who}_name` : who}}`;
  return q.giver && [q.giver, ...(q.alsoGiver ? [q.alsoGiver] : [])].map(name).join(' or ');
}

/**
 * Is it time for Mom and Dad to come over and start the snowball fight? Yes when the Christmas
 * ending has been seen, there is snow, and nobody has offered the quest yet. The quest log already
 * keeps all of that in the save, so closing the game before they have finished talking only means
 * they come over again next time.
 */
export function snowTalkDue(log: QuestLog, snow: boolean): boolean {
  return snow && log.state(INTRO_QUEST) === 'done' && log.state(CHRISTMAS_QUEST) === 'done' && log.offeredBy('parent2')?.id === SNOW_QUEST;
}

/** The quest that unlocks a minigame. */
export function questFor(game: Minigame): SideQuest | undefined {
  return SIDE_QUESTS.find((q) => q.unlocks === game);
}

/** A side quest by id (the quests that have items and unlock games). */
export function sideQuest(id: string): SideQuest | undefined {
  return SIDE_QUESTS.find((q) => q.id === id);
}

/** What the "Quest complete" banner says a quest opened (nothing for the main quests). */
export function unlockName(id: string): string | undefined {
  const q = sideQuest(id);
  return q ? UNLOCK_NAMES[q.unlocks] : id === KEY_QUEST.id ? 'The sticker book' : undefined;
}

/**
 * Is this minigame open? Only once its quest is done (a minigame without a quest is always open),
 * or when "Unlock all games" is on in the pause menu. A minigame that needs a seasonal look (the
 * snowball fight) is closed while that look is off, whatever else is true; `look` says what is on.
 */
export function isUnlocked(game: Minigame, state: (quest: string) => string | undefined, all = false, look: (id: LookId) => boolean = () => true): boolean {
  const q = questFor(game);
  if (q?.look && !look(q.look)) return false;
  return all || !q || state(q.id) === 'done';
}

// ---------------------------------------------------------------- "Unlock all games" (pause menu)
/** Minimal storage interface so tests can pass a fake instead of window.localStorage. */
export interface SettingStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const UNLOCK_ALL_KEY = 'twin-adventure.unlock-all';

/** The saved "Unlock all games" choice (off unless it was turned on). */
export function loadUnlockAll(store: SettingStore | null): boolean {
  try {
    return store?.getItem(UNLOCK_ALL_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveUnlockAll(store: SettingStore | null, on: boolean): void {
  try {
    store?.setItem(UNLOCK_ALL_KEY, on ? '1' : '0');
  } catch {
    // private browsing: the choice lasts until the page reloads
  }
}

// Shared state, like scenarios.ts: the pause menu flips it, World reads it.
let unlockAll = false;

export function setUnlockAll(on: boolean): void {
  unlockAll = on;
}

export function unlockAllOn(): boolean {
  return unlockAll;
}

/** Every quest item, with the quest it belongs to. */
export function questItems(): { quest: string; item: QuestItem }[] {
  return [...SIDE_QUESTS, KEY_QUEST].flatMap((q) => (q.items ?? []).map((item) => ({ quest: q.id, item })));
}

/** The dialogue knot for a quest moment (see the header). */
export function questKnot(quest: string, moment: string): string {
  return `q_${quest}_${moment}`;
}

/**
 * What Dad says about golf, or undefined for his usual lines. Once golf is open (his golf balls
 * are back, or "Unlock all games" is on) he invites the twins, even during the lost-pet story,
 * except when that story needs him: at the start, and when the pet comes home. While the twins
 * are still looking for his golf balls he reminds them.
 */
export function parentGolfKnot(stage: string, golfOpen: boolean, golfQuest: string | undefined): string | undefined {
  return inviteKnot('golf', stage, golfOpen, golfQuest);
}

/**
 * What Mom says about her games, or undefined for her usual lines: the same rules as Dad and his
 * golf. Strawberry tag comes after the pancakes, so once it is open her invite offers both, and
 * until then it is the pancakes. While the twins are inviting everyone she reminds them who is left,
 * and offers the pancakes too.
 */
export function parent2InviteKnot(stage: string, open: (game: Minigame) => boolean, state: (quest: string) => string | undefined): string | undefined {
  return inviteKnot('garden', stage, open('garden'), state('garden')) ?? inviteKnot('pancakes', stage, open('pancakes'), state('pancakes'));
}

function inviteKnot(game: 'golf' | 'pancakes' | 'garden', stage: string, open: boolean, quest: string | undefined): string | undefined {
  if (open && stage !== 'intro' && stage !== 'go_home') return questKnot(game, 'invite');
  if (stage === 'done' && quest === 'active') return questKnot(game, 'locked');
  return undefined;
}

/**
 * What Cubby's talk is, next to her on the map. Once the bird chase is open she offers it (even
 * during the lost-pet story, unless she is the lost pet); before that, with the pet home, a hint
 * about the bird. Otherwise her usual lines (the knot `cubby`).
 */
export function cubbyKnot(stage: string, chaseOpen: boolean, cubbyIsLost: boolean): string {
  if (stage !== 'done' && cubbyIsLost) return 'cubby';
  if (chaseOpen) return questKnot('bird', 'invite');
  return stage === 'done' ? questKnot('bird', 'locked') : 'cubby';
}

/**
 * What Stormy's talk is: once her cat tree is open she wants to play (even during the lost-pet story,
 * unless she is the lost pet or it is time for her to lead the way). Until then she has her usual lines, and while the twins are getting
 * things for the tree, a hint.
 */
export function stormyKnot(stage: string, treeOpen: boolean, quest: string | undefined, stormyIsLost: boolean): string {
  if (stage !== 'done' && (stormyIsLost || stage === 'find_pet')) return 'stormy';
  if (treeOpen) return questKnot('cattree', 'invite');
  return stage === 'done' && quest === 'active' ? questKnot('cattree', 'locked') : 'stormy';
}
