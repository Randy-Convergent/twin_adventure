# Backlog

Every idea the family parked and every bug reported, with its status. Updated December 23, 2026.
New ideas go at the end of their section. Any new minigame needs its own unlock quest (see
[CLAUDE.md](../CLAUDE.md)), and bug fixes come before new features.

Statuses: **Done** (merged, PR number given), **Open** (wanted, not started), **Idea** (needs more
detail from the family before it can be built), **On hold** (wanted, but waiting on something named
in the notes), **Built, needs words** (merged, but the family still has to write some of its text).

## Bugs

| Bug | Status | Notes |
|---|---|---|
| The twins' eyes looked half shut and smeared on the title screen and the Christmas card | **Done** (#139 and its follow-up) | Those screens drew the small walking frames at up to twice their size, and the browser then stretched the canvas by repeating some pixels. They now use larger pictures from the same drawings (`src/objects/standing.ts`) and are stretched smoothly (`smoothStretch` in `src/ui/view.ts`). The drawings themselves are unchanged. |
| The Christmas and birthday endings filled only part of the screen when the phone was turned after opening them | **Done** (#136) | They are drawn again for the new size, as far along as they were. So is "Lilly is home!". |
| Picking another pet on the title screen replaced the saved adventure without asking | **Done** (#135) | It asks first. "Keep playing" is picked to start with, and a second tap in the same place can't answer. |
| Opening the game with the iPad upright and then turning it left the bottom of the title screen out of sight (the line-up, "Tap to start", the players button) | **Done** (#134) | The title screen is drawn again when the screen changes shape, and keeps the pet and the number of players that were picked. |
| The Quests page showed only the first seven quests, so once several were done it hid the ones still to do (and always the mystery key) | **Done** (#134) | What the twins can do now comes first, then the finished ones; "... and 8 more" when they don't all fit. |
| The joystick could stay pressed when the game went into the background | **Done** (#134) | It is let go when the game is hidden. |
| A tap still going when a minigame ended picked "Play again", "Level" or "Done" by accident | **Done** (#133) | Taps on the end buttons now wait 0.7 seconds, as keys and controllers already did. |
| Tapping an answer in a conversation skipped the first line of the reply (with "all at once" text) or cut its typing short | **Done** (#133) | The tap that picks an answer no longer also moves the talk on. |
| Tapping Snap pulled the drone toward the button; holding Space or E shot every ball or arrow at once; the players button covered two names on the title screen | **Done** (#133) | |
| On a touch screen, touching the golf course started the swing, so nobody could aim | **Done** (#131) | Touching or dragging on the course now turns the aim that way, as in Lobb Golf. Only "Aim it!" moves on to the swing, and then a tap anywhere swings. |
| Front-facing cars: the roof's perspective still looks off | **Done** (#72) | Redrawn from in front and a little above, the same tilt as the side-facing cars: the roof is on top, the windshield leans in, and the back window and trunk are hidden behind it (`front_view` in `tools/art/cars.py`, test in `tests/unit/cars.test.ts`). |
| Dad still talks about the lost pet after every game is unlocked | **Done** (#69, #70) | With "Unlock all games" on, Dad invites the twins golfing even during the intro quest, except at its very start and when the pet comes home, where the story needs him (`parentGolfKnot`). Once the pet is home, Mom and Dad have new lines (#70). Rechecked in the running game in a desktop browser on December 22; still to recheck on the iPad. |
| The horses' apple lay behind the barn roof, almost out of sight | **Done** (#74) | It now lies in the open grass above the pasture fence, and a test checks that no quest item is under a roof or treetop. Mom also said the bike helmets were in the backyard; she now says the field by the house, where they are. |
| The gate into the animals' field was level with the little library | **Done** (#93) | It now hangs right beside the fence corner. The map builder puts a pasture gate beside the corner post when it is near one (tested in `map.test.ts`). |
| When a minigame ends, the direction buttons can't choose "Play again" or "Done" | **Done** (#94) | Every end panel now shares one row of buttons (`src/ui/choice-buttons.ts`), picked with the arrow keys, WASD, or either controller's stick or d-pad, then Action. For the first 0.7 seconds presses do nothing, so the last hop of a game doesn't pick a button. The controller stick also works in the pause menu, the library, dialogue choices and the title screen, where only the d-pad did. |
| On a slow device the twin behind (and Lilly) trailed much too far back | **Done** (#120) | The trail laid one point per frame, so fewer frames a second meant a longer gap. Points now lie a fixed distance apart (`src/objects/trail.ts`). |
| A twin could sometimes walk right through a stopped car | **Done** (#120) | It happened when the twin behind stood at her usual distance: the car took her for someone inside it and stopped being solid. |
| In one-player mode the twin behind walked straight through a fence the leader jumped | **Done** (#123) | She now hops over fences, hedges and bushes herself, and so does the pet on its way home (`src/services/follow-hop.ts`). |
| The home's fence and its spacing to the path didn't match the neighbor's | **Done** (#124) | The path ran right along the house and the back fence stopped at the roof. Now both sides match: grass, a fence, and a side yard closed by a gate against the house wall. The path bends a little behind the yards, the neighbor's house stands two tiles further right, and the bikes wait on the grass by the driveway (tested in `map.test.ts`). |
| The cats sat so close to the little library that Action picked a cat, and the library blocked too much ground behind it | **Done** (#125) | Stormy now waits beside the house and Cubby in front of the door, both out of reach of the library (tested in `scenarios.test.ts`). Only the foot of the library's post blocks, and a twin behind it is drawn behind it (`src/services/fences.ts`). |
| The wooden fence was missing on the left side of the home | **Done** | It now runs down both sides of the yard and meets the house. The electric fence runs beside it, one tile outside, and the only side gate is on the right. The gate at the back (to the court) and the gate into the animals' field stay. Stormy's cat tree moved a little further back, clear of the fences and the fir (tested in `map.test.ts`). |
| The twins don't start at the house | **Open** | Reported once, not reproduced: a new adventure starts at the family's front door for every pet, with one or two players, and tests now hold it there (#103). "Tap to continue" puts the twins back where the last save left them, which may be what was seen. Waiting on the parent to say which it was, and whether Continue should start at the house. |

## Minigames and activities

| Idea | Status | Notes |
|---|---|---|
| Basketball at the court | **Done** (#48) | Power meter, 5 shots a turn, 2P takes turns. Unlock quest "The lost basketball". |
| Archery in the big field | **Done** (#51) | Suction-cup arrows, rings 10 to 2. Unlock quest "Arrows for the target". |
| Little free library storybooks | **Done** (#40, #43, #44, #46, #47, #49, #50, #52) | Original stories for 2nd to 3rd grade readers, pictures, a bookcase shelf, a star per book and a Super Reader trophy, and a standalone library page built from the same books. |
| Trampoline in the neighbor's backyard | **Done** (#53) | Timed jumps bounce higher. Unlock quest "Can we bounce?". |
| Bikes, and a family bike ride | **Done** (#54, #59, #63) | Ride faster; Mom and Dad lead a ride to the roundabout and back. Unlock quest "Helmets first". |
| Horse ride in the pasture | **Done** (#55, #57, #60) | Side-view trail, hop logs, collect apples. Unlock quest "An apple for the horses". |
| Golf with Dad | **Done** (#64, #67, #69) | The golf course (the driving range it came with is now Lobb Golf). Unlock quest "Dad's lucky golf balls", then Dad's invite. |
| Better golf, with nine holes modeled on Wildwood Golf Course | **Done** (#84, #89, #98) | The view follows the ball, a mark on the meter shows the power needed, and a splash costs a stroke but not the shot (#84). Nine holes with the front nine's real pars and forward-tee lengths, a scorecard after each hole, and a round that can be stopped and carried on (#89). The game shows the name Wildwood with the real course's Bigfoot logo (#98). Hole 4 and the exact shapes are guesses: `src/services/golf-holes.ts` says what is known about each hole. |
| Cubby hunts a bird: tap-to-flap side-scroller | **Done** (#76) | Action next to Cubby at home: she dozes off and dreams she can fly. Play as Cubby or as the bird, flap between pillow stacks and clouds, and collect stars. A bump is a soft "Boing!", and the bird always gets away. Unlock quest "The little blue feather" (Marge, after her library quest). |
| Drone from the back deck | **Done** (#81) | Action on the back deck sends the drone up over the game's own map, zoomed out. Fly over five things on a list, frame each one and snap; the closer to the middle, the more stars. The real snapshots go up on a photo wall. 2P is a team: one flies, one snaps, then they trade. Unlock quest "Dad's photo list" (Dad, after his golf quest). |
| Real aerial photos as the drone's high view | **Idea** | The first plan was public-domain USDA NAIP photos. They would show where the family lives, and the game is built from this public repo, so they need private hosting (behind Access) first. |
| Fishing at the creek | **Done** (#78) | Action at the fish sign on the creek bank. Drop a cracker (no hook), and a silly fish holds on, says hello and splashes back. Deeper fish are worth more stars, and all ten kinds go in a fish book. Unlock quest "The fish with a mustache" (Olivia, after her basketball quest). |
| Floor-is-lava at the playground | **Done** (#77) | Hop from the picnic table to the slide over posts, sinking bark chips and bobbing tires before the stopwatch runs out; each round won gives a little less time. 2P race at the same time, a lane each. Hot feet only bounce back. Unlock quest "Ellie's lost stopwatch" (Ellie, after the trampoline). |
| Street crossing at a main intersection | **Idea** | A dodge-the-traffic game with original art and levels, with a look-both-ways safety twist. Needs its own unlock quest. |
| Laser tag | **Idea** | |
| Play-fighting | **Idea** | Keep it gentle and silly (pillow fight, tickle tag), since there is no violence in the game. |
| Walk Lilly on a leash | **Idea** | She stops to poop along the way, and the twins pick it up with a poop bag. |
| Mom's pancake stack | **Done** (#86) | Talk to Mom: she cooks at a griddle outside, and a tap drops each sliding pancake onto a tower that sways and can tip into a silly pile. Reach 8 for syrup, then 10, up to 16; three misses are fine. 2P is a team on one tower. Unlock quest "A pancake breakfast" (Mom, after her bike quest): eggs by the barn, blueberries by the creek, syrup from Marge. |
| Snowball fight, only while the snow is on | **Done** (#101) | At Olivia's snow fort by the basketball court, there only while the Snow look is on. Friends and family pop up behind snow walls; a soft snowball gives them a snowy hat and the giggles, and nobody is out. 2P is one team. Unlock quest "Warm mittens first" (Mom and Dad together, who come over and start it right after the Christmas ending), which rests when the snow goes and keeps its progress. |
| Maze chase with Mom (strawberry tag) | **Done** (#115) | Talk to Mom: she runs through a hedge maze picking strawberries, and the twins, Ellie, Marge and Olivia try to hug her. Each player picks who to be, Mom or anyone who chases her, and the game plays everyone else. Three hugs win for the chasers, every berry wins for Mom, and a soap bucket lets her chase them for a moment. Every garden is a new maze, and each one won leads to a new kind: strawberries, a pumpkin patch, candy canes in the snow, fireflies at night. The most gardens won is kept as the best score. Unlock quest "Everyone is invited" (Mom, after her pancake quest). |
| Stormy's cat tree: a climbing game | **Done** (#122) | Talk to Stormy beside the house. A side-view climb with our own art and trees: the twins climb rope posts, hop over the yarn, bouncy balls and wind-up mice Stormy tosses, and find five bells that roll down the last rope. A bump is a silly tumble to the shelf below; six on one tree (nine for two) and Stormy wins it. Each tree has other shelves, another room and more toys, and is a little faster. 2P climbs together. Unlock quest "The tallest cat tree" (Dad, after golf): rope from Olivia, Stormy's toys by the creek. |
| Lobb Golf with Dad, in place of the driving range | **Done** (#129) | A night out: hit balls from an upstairs bay at five glowing targets. Farther ones and balls nearer the middle score more, ten balls each, and gold targets count double for the last five. Easy, medium and hard (small targets and wind). 2P takes turns, five balls at a time. Unlock quest "A night out with Dad" (Dad, after golf): his glove by Marge's house, then a yes from Mom to stay up late. |
| Bring the best of Lobb Golf to the golf course | **Done** | The golfer has a club that swings, the ball leaves a streak in the air, the other twin watches beside Dad and cheers, big words say whose turn it is, and the words during the swing say what to do. The golf is no easier. Clubs, the back nine and 9 or 18 holes are still to come. |
| Choose how hard the minigames are | **Done** (#126 and the pull request after it) | Easy, Medium or Hard, asked before a game starts and changed with "Level" after a round. Every minigame with a score has it except golf, which stays as it is. |
| Creek activities: swimming, floating on an inner tube | **Open** | Next, after the difficulty choice. Still to decide: one game or two, what the twins do on the way (steer around rocks, splash, collect things), how two players share it, whether it rests while the snow is on, and its own tune and unlock quest. |
| Best scores and a bigger win | **Done** (#116) | Basketball, archery, the horse ride, the bird chase, floor-is-lava, the drone and the snowball fight remember the best score: one for each twin, and one for the team in the drone and the snowball fight. Beating it brings a "New best!" badge and confetti, and so does a perfect round. A fresh start erases them (`src/services/bests.ts`). |
| Basketball from five spots | **Done** (#119) | Each shot is from a different spot on the court with its own power mark, and the last ball is gold and worth double (`SPOTS` in `src/services/hoops.ts`). |
| Horse ride side by side | **Open** | After Christmas. Both twins ride at the same time instead of taking turns, and each round is a little faster. |
| Trampoline tricks | **Open** | After Christmas. Spins and star jumps, and an extra-high bounce when the twins land together. |
| A timed bike loop | **Open** | After Christmas. A course around the neighborhood with things to collect and a best time. |
| Golf improvements | **Open** | After Christmas. Three parts left: choose a club; add the back nine at Wildwood; and play the front nine, the back nine or all 18. (The fourth, Lobb Golf, is done.) |
| Dad's golf cart | **Idea** | A new minigame for Dad: driving the golf cart. Needs its own unlock quest and tune. |
| Skateboarding, and a game at the local skate park | **Idea** | Skateboards for the twins, and a minigame at the skate park. Needs its own unlock quest and tune. |
| Roller blading, and a roller derby game at a roller rink | **Idea** | Roller blades for the twins, and a derby at the rink with playful bumping, as in real roller derby (the parent said some hitting and bumping is fine here). Needs its own unlock quest and tune. |
| Kayaking | **Idea** | A kayaking minigame. Needs its own unlock quest and tune. |
| Fly a Navy plane, like their grandpa | **Idea** | A flying minigame, non-violent. Ideas, not decided: loops, flying through rings, a landing on an aircraft carrier, and a quest that starts at the ribbons and wings in the front room of the house. Needs its own unlock quest and tune. |
| More stages for Cubby and the bird | **Open** | After Christmas. More stages to fly through in the bird chase. |
| A camera and a photo album | **Open** | After Christmas. The twins earn a camera through a quest. The pictures they take with it are saved in a photo album to look at later, and so are the pictures from the drone. |

## Quests and story

| Idea | Status | Notes |
|---|---|---|
| Lost-pet intro with three scenarios (Lilly, Stormy, Cubby) | **Done** | Pet picker on the title screen. |
| More engaging lost-pet stories: a choice of clues, and an ending that starts a new quest with a sticker book | **Done** (#87, #88, #92, #102) | The twins choose which clue to follow first, and Ellie and Marge answer differently. The sticker book (the star button, or B) has a sticker for every friend, animal and game, with a hint for each one still missing. The pet brings home an old key with a riddle on its tag (`KEY_QUEST` in `src/services/quests.ts`): two riddles lead to a box by the horses with the sticker book in it. Who hid the box is still a mystery, for a later story. Near misses (the pet spotted on the way, then dashing off, #87) were taken out again after playtesting: they didn't fit with following clues. |
| Open world: the neighborhood stays open after the intro | **Done** (#65) | |
| Every minigame locked until its quest is done, plus an "Unlock all games" switch | **Done** (#68) | |
| Quest tracker for several quests at once | **Done** (#68) | The HUD goal line tracks one quest; the pause menu's Quests page lists them all and "Follow next quest" switches which one the goal line and arrow follow. |
| A hint from a friendly character when the twins are stuck | **Done** (#74) | After two minutes with no progress on a quest, someone calls on the walkie-talkie: a nudge first, then exactly where to go. It never stops the game. The waits are at the top of `src/services/hints.ts`. |
| A personal birthday ending, with credits | **Built, needs words** (#82) | A surprise party in the backyard: a song, candles, a letter and the credits. Hidden until its day. Still to write in `content/birthday.json`: the letter and what each twin added. How to preview it: [party-endings.md](party-endings.md). Keep it a surprise for the twins. |
| A Christmas ending, like the birthday one | **Done** (#85, #90, #97) | From December 23 through January 6, once the lost pet is home: a big tree on the street, a carol, lights for the twins to turn on, Dad's card, and the credits. It can be played again at the tree until it is put away. Dates, words and preview: [party-endings.md](party-endings.md). |
| A way to skip the credits | **Done** (#90) | A Skip button in both party endings, or Escape, or B or Start on a controller. It shows after a moment, so tapping along never skips by accident. |
| People talk about the time of day and the weather | **Done** (#110) | The family, friends and neighbors notice when it is night, when there is snow and when the Christmas lights are up (the lights switch, not the date, so nobody gives the surprise away). Something new comes up once before a person's other lines, then small talk takes turns with their unimportant lines. Quest directions never change. Words: `content/dialogue/small_talk.ink`. The lost-pet stories fit the screen too (no sunny naps at night, no butterflies in the snow), and the pets, goats and horses join in once the lost pet is home. |
| More storylines after the side quests | **Open** | |

## Places

| Idea | Status | Notes |
|---|---|---|
| Inside the family's house | **Done** (#138) | Walk up against the front door to go in: a hall, living room, dining room, kitchen, bathroom, closet and front room, with about 40 things to look at and the pets that are home. The Christmas tree and stockings are out while the Christmas lights are on. The stairs and the garage stay closed for now. |
| A surprise relative inside the house | **Idea** | The house interior is in (#138), so this can be built now. |
| Friends' houses, when a friend invites the twins in | **Idea** | |
| The local grocery store, with shopping | **Idea** | Extends the map. Needs money and a real inventory first. |
| The twins' school, reached by school bus | **Idea** | The bus loads a school map. |

## A livelier neighborhood

| Idea | Status | Notes |
|---|---|---|
| Jump over the electric fence too | **Done** (#111) | The same Jump that clears yard fences. The farm gate still works. |
| Neighbors who walk around | **Done** (#56) | A jogger, the mail carrier and a dog walker with Biscuit. They are drawn in code and could be redrawn to match the family's art. |
| Moving cars on the streets | **Done** (#80) | Now and then a car drives by, sometimes two. They stop for anyone in the road, beep, and turn around if nobody moves, so they never hit anyone. How often they come and how fast they go are at the top of `src/services/traffic.ts`. |
| Friends who join the group and follow the twins | **Open** | |
| Other dogs in the neighborhood | **Idea** | Which dogs, and where, still to be decided. |
| Music for each minigame | **Done** (#91) | Eleven looping tunes, one per game, the trampoline and the family bike ride included. The little library keeps the exploring music, so it stays calm for reading. |
| More sound effects: footsteps, doors, gates, the dog, ambient sounds | **Done** (#75) | Footsteps on grass, hard ground and dirt, the front door and the little library's door, a gate shutting, a bark for Lilly and Biscuit, birds, and the creek when it is near. Not yet: sounds for the cats, goats and horses. |
| Day and night cycle | **Done** (#100) | About 11 minutes around: 5 of day, a sunset, 4 of night, a sunrise. The game opens two minutes before sunset. At night the windows and Christmas lights glow, clues have a soft light, and each twin has a flashlight that points where she faces (#109) and can be switched off and on (Light button, F, comma for player 2, or the left shoulder button). Settings can keep it always day or always night. The lengths and colors are at the top of `src/services/daylight.ts`. Not yet: night sounds, headlights, a night sky in the minigames. |
| A Christmas look: snow, lights and decorations | **Done** (#95, #106) | Falling snow and snow on the ground, roofs, trees and parked cars; lights on every house and some trees, wreaths, candy canes, reindeer and snowmen. Both are off in a new adventure and come on, at night, as the surprise after the Christmas party; they go away after January 6. Each also has its own switch in Settings. Starting over puts them away again. Not yet: footsteps in the snow, snow on the title screen and inside the minigames. |
| More seasonal looks: Halloween decorations | **Idea** | `src/services/looks.ts` is ready for more: a look has a name, its days and a switch. |

## Saves and multiplayer

| Idea | Status | Notes |
|---|---|---|
| Autosave, Continue, and a save file to download and load | **Done** (#58) | |
| A fresh start that erases everything on the device | **Done** | On the Save file page; asks twice. Start over still keeps stickers, scores and settings. |
| Same-screen two players with controllers | **Done** (#39) | |
| Joy-Con and Xbox controllers | **Done** in code, not yet tried with real ones | Every screen and minigame plays with controllers alone. A is Action on every kind. Two Joy-Cons joined into one controller (Chrome always does it, an iPad usually) are split again with two players: one each, held sideways. Each twin keeps her own when one falls asleep. The screen stays on while controllers are used. Rules: `src/services/pads.ts`. Not yet: moving a pointer on the map to travel. Not supported: Joy-Cons in Firefox. |
| Cloud saves | **Open** | Cloudflare Worker with a Durable Object per family member, newest save wins. Adds a network call, so confirm with the parent before building. |
| Two players on two devices | **Open** | Cloudflare Durable Objects with WebSocket Hibernation (chosen over Supabase). Same okay needed as cloud saves. |

## Polish and tools

| Idea | Status | Notes |
|---|---|---|
| Volume control | **Done** (#19) | Volume steps in the pause menu (now on its Settings page). |
| Settings for text speed and the yellow arrow | **Done** (#79) | The pause menu's Settings page: text slow, normal, fast or all at once, and the arrow on or off. Both are remembered. The walkie-talkie hints still come with the arrow off. |
| Drawn character art that looks like the real people | **Done** (#27) | Image-model drawings, used as they are. |
| Ellie's sprite and portrait, updated to look more like her | **Done** (#96) | A new image-model sheet and portrait: long straight dark hair, a gray sweater and pink sneakers. Imported with `tools/art/import_sheets.py`; the big drawings stay in the private folder. |
| Home Screen icon drawn from the characters | **Done** (#99) | The twins and Lilly, from the drawn portraits (`tools/art/make_app_icon.py`). |
| Handoff docs for a new developer account | **Done** (#26 and this spec) | The private bundle is handed over separately, never in the repo. |
| Fill the little library from PDFs of real books | **Idea** | Only books the family owns, kept out of the public repo. |
| A feedback and bug report option in the menu | **On hold** | Low priority, paused until the parent asks for it. Reports are to be sent to the parent; how is still to design, and it would be the game's first network call. |
