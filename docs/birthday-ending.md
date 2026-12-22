# The birthday ending

A surprise party in the backyard: everyone shouts, sings, the twins blow out their candles, open a
letter, and the credits roll. Then they go on exploring. It is kept a surprise, so nothing in the
game mentions it before its day.

## The words

Every personal word is in [`content/birthday.json`](../content/birthday.json). Anyone can read this
repo, so leave out anything private.

| Field | What it is |
|---|---|
| `opens` | the first day the party can be found, by the device's own clock |
| `candles` | candles on each twin's cake |
| `banner` | the big words over the party |
| `letter` | who it is from (their portrait shows), its title, and `pages`: one line of the list is one page, about 40 words at most |
| `credits` | sections from top to bottom: a `heading`, then `cast` (names and portraits from `family.json`) or `lines` |
| `theEnd`, `keepPlaying` | the last screen |

A line that starts with `TODO` is a placeholder. A preview shows it in red; the real party leaves it
out, so an unfinished line never reaches the twins. With no finished pages, the letter is skipped.

## Seeing it early

Open the game in a browser with one of these at the end of the address:

- `?party=now` goes straight to the party.
- `?party` plays the game with the party open. Finish the lost-pet story (or continue a saved game
  where it is done), and the goal says to go look in the backyard.

The game installed on the Home Screen has no address bar, so playtesters don't come across it, and
"Unlock all games" doesn't open it. A preview leaves no trace of the party in the saved game.

## How it works

- `src/services/birthday.ts` has the rules: the day, the quest, which words to show, and the order
  of the party (`PartyShow`). The party quest has no giver, so it starts by itself once the lost pet
  is home; no other quest is needed. To ask for more first, add quest ids to its `after` list.
- `src/scenes/party.ts` draws it. Another guest (a visitor at the house, say) is one more line in
  `GUESTS` there. `src/objects/party-table.ts` draws the table in the backyard.
- World starts the scene when a twin gets to the table. Afterwards the table stays: Action there has
  the party again.
- The song is `birthday_song()` in `tools/audio/make_audio.py`. If its tempo changes, change the line
  times in `SONG` (`birthday.ts`) too.
