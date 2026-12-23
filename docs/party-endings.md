# The party endings: Christmas and the birthday

Each is one last main quest that starts by itself once the lost pet is home, from its first day on.
Everyone is there: a song, something for each twin to do, a letter, and the credits. Then the twins
go on exploring, and Action at the same spot has the party again.

| | Christmas | Birthday |
|---|---|---|
| Where | at a big tree down the street | at a table in the backyard |
| What the twins do | turn on the lights, half the tree each | blow out the candles on their cakes |
| Song | "We Wish You a Merry Christmas" | "Happy Birthday to You" |
| Words and days | [`content/christmas.json`](../content/christmas.json) | [`content/birthday.json`](../content/birthday.json) |
| Ends | after its last day the tree and its quest are put away | stays |
| Preview | `?christmas` | `?party` |

After the Christmas party the twins come back to a neighborhood in snow and Christmas lights, at
night (`snowyNight` in its `PartyDef`), whether they watched the credits or skipped them. The looks
stay on, in the saved game too, until January 6 or until someone switches them off in Settings. A
game set to always day goes back to day and night, so the night can come.

The birthday party is a surprise. Nothing in the game, the Christmas party included, mentions it
before its day.

## The words

Anyone can read this repo, so leave out anything private.

| Field | What it is |
|---|---|
| `opens` | the first day the party can be found, by the device's own clock |
| `closes` | the last day (leave it out and the party stays) |
| `candles`, `lights` | how many each twin has |
| `banner` | the big words over the party |
| `letter` | who it is from (their portrait shows), its title, and `pages`: one line of the list is one page, about 40 words at most |
| `credits` | sections from top to bottom: a `heading`, then `cast` (names and portraits from `family.json`) or `lines` |
| `theEnd`, `keepPlaying` | the last screen |

A line that starts with `TODO` is a placeholder. A preview shows it in red; the real party leaves it
out, so an unfinished line never reaches the twins. With no finished pages, the letter is skipped.

To have the Christmas party again next year, change `opens` and `closes`. The save forgets the
quest once the days are over, so it starts fresh.

## Seeing one early

Open the game in a browser with one of these at the end of the address:

- `?christmas=now` or `?party=now` goes straight to the party.
- `?christmas` or `?party` plays the game with that party open. Finish the lost-pet story (or
  continue a saved game where it is done), and the goal says where to go.

These work only while the party isn't open yet (or is over). The game installed on the Home Screen
has no address bar, so playtesters don't come across them, and "Unlock all games" doesn't open a
party. A preview leaves no trace of the party in the saved game. It shows the snowy
night afterwards if there is a saved game to go back to, but doesn't save it: open the game again and
it is gone.

## Skipping ahead

- A press moves on from the song, and from each page of the letter, once it has been up for a moment.
- The credits scroll by themselves. Holding a finger, Action or A makes them roll faster. After a
  moment a Skip button shows; it, Escape, or B or Start on a controller goes to the last screen.
  An ordinary press never skips them.

## How it works

- `src/services/party.ts` has the rules they share: the days, the preview, which words to show, and
  the order of the party (`PartyShow`). `birthday.ts` and `christmas.ts` each describe one party (a
  `PartyDef`: its quest, place, song and lines), and `parties.ts` lists them. The quest has no
  giver, so it starts by itself; to ask for more first, add quest ids to its `after` list.
- `src/scenes/party.ts` runs either one. Another guest (a visitor at the house, say) is one more
  line in `GUESTS` there. The scenery is in `src/objects/birthday-look.ts` and `christmas-look.ts`.
- What stands in the neighborhood comes from `src/objects/party-piece.ts`: the birthday table, or
  the Christmas tree, dark until the twins have lit it. World starts the scene when a twin gets there.
- The songs are `birthday_song()` and `carol()` in `tools/audio/make_audio.py`. If a tempo changes,
  change the line times in that party's `song` too.
