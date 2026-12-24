# Requirements: Twin Adventure

> Kiro-style spec. Acceptance criteria use EARS wording (WHEN / WHILE / IF / WHERE ... THE system
> SHALL ...). Companion documents: [design.md](design.md) and [tasks.md](tasks.md).
> Revision 3 (December 21, 2026) describes the game as built. Each requirement and each criterion
> carries a status:
>
> - **Built**: in the game on `main`, with tests.
> - **Partly built**: some criteria are built; the rest are marked Planned.
> - **Planned**: wanted, not built yet (see [../backlog.md](../backlog.md)).
> - **Dropped**: decided against, kept here so nobody re-adds it by accident.

## Introduction

Twin Adventure is a small top-down adventure made as a gift for two 9-year-old twins, set in their
own neighborhood. The twins are the heroes. They explore familiar streets, talk to family, friends,
neighbors and pets, follow quests, and play gentle minigames. Nobody gets hurt and there is no game
over.

It is a web game (Phaser 4, TypeScript, Vite), played mainly on the family iPad (installed to the
Home Screen) and also in desktop browsers. It is hosted on Cloudflare Pages behind a family-only
sign-in and keeps working offline once installed.

The game opens with an intro quest: one of the family's pets (Lilly the dog, or Stormy or Cubby the
cats) is lost, and the twins follow clues to bring it home. After that the neighborhood is open,
and side quests unlock the minigames.

### Release targets

| Release | Date | What it is | Status |
|---|---|---|---|
| Demo (v0.1) | December 27, 2026 | "Find Lilly": the lost-pet story near home, playable on the iPad | Built (ahead of date), plus much more |
| Birthday release (v1.0) | The twins' birthday, spring 2027; feature freeze two weeks before | A complete-feeling open world: quests, minigames, saves, a personal ending | In progress |
| Updates (v1.1 and later) | After the birthday | Ideas from the backlog | Planned |

### Assumptions

| # | Assumption |
|---|---|
| A1 | The builder is an experienced developer new to games, building mostly through coding agents. PR descriptions explain the Phaser ideas involved. |
| A2 | The players are twins, age 9: short sentences, no baby talk, gentle challenge, nothing scary. Storybooks are written for 2nd to 3rd grade readers. |
| A3 | The game is for the family and friends only, behind a sign-in. It is never published to a store or a public game site. |
| A4 | The main target is an iPad in landscape (Safari, Home Screen app) with touch, plus game controllers for two players. Desktop browsers with keyboard or controllers are the second target. |
| A5 | The code repository is public for now. So the repo holds only stylized art, first names, a generated tile map and story markers; no address, street names, coordinates, raw photos or surname (R5). |
| A6 | The twins help after the demo: ideas, playtesting, drawings. The ending can stay a surprise. |
| A7 | All music and sound is original, made in code. Any outside asset must be CC0 or similarly clear, and credited. |

### Glossary

- **Twin**: a playable hero. One twin leads and the other follows (1P), or each player steers one (2P).
- **Intro quest**: the lost-pet story, picked on the title screen (three scenarios).
- **Side quest**: a short quest after the intro, offered by a family member or friend. Each unlocks a minigame.
- **Minigame**: a short game opened from the world (basketball, archery, golf, horse ride, and so on).
- **Unlock all games**: a pause-menu switch that opens every minigame without its quest.
- **Painted ground**: big pictures of roads, lawns and the creek drawn under the tile map.
- **Marker**: a named story spot on the map's object layer (`spawn`, `home_door`, `archery` ...).

---

## Requirements

### R1. The twins as heroes (Built)

**User story:** As a twin, I want to play as myself and my sister, so that the adventure is about us.

1. WHEN a game starts THE system SHALL show both twins with their names, sprites and portraits. (Built)
2. WHEN the player presses Swap (Q, Tab or the touch button) in one-player mode THE system SHALL switch control to the other twin, and the first SHALL follow. (Built)
3. WHILE one twin leads THE system SHALL have the other follow the leader's trail without blocking paths. She, and the pet on its way home, SHALL hop over whatever the leader jumped. (Built)
4. IF the parent edits names in `content/family.json` THEN THE system SHALL use them in all dialogue and menus with no code change. (Built)
5. WHERE a twin has a unique ability THE system SHALL need it for some puzzle. (Planned, low priority)

### R2. Same-screen two players (Built)

**User story:** As two sisters, we want to each steer our own twin at the same time.

1. WHEN the title screen's player button (or key 2, or controller Y) is switched to 2 players THE system SHALL give player 1 one twin and player 2 the other, and remember the choice on the device. (Built)
2. THE system SHALL support one keyboard split in half (P1: WASD, E, Space; P2: arrows, Enter or /, Right Shift or .) and game controllers through the Gamepad API (stick or d-pad walks, A Action, B Jump, Start menu). A lone controller belongs to player 2. (Built)
   - WHERE a controller is an Xbox one, a Pro Controller, one Joy-Con held sideways or a joined pair THE system SHALL give the button printed A (or the bottom one of a sideways Joy-Con) the same job, Action. (Built, not yet tried with real ones)
   - WHEN a controller disconnects THE other twin SHALL keep hers, a note SHALL say whose is asleep, touch SHALL steer the twin without one, and the controller SHALL go back to the same twin when it returns. (Built)
3. WHILE two players play THE camera SHALL follow their midpoint and a leash SHALL keep both twins on screen. (Built)
4. WHILE two players play on an iPad THE touch controls SHALL steer player 1, or player 2 while only player 1 has a controller. (Built)
5. WHEN a minigame is played by two players THE system SHALL let the twins take turns and name the winner, with ties allowed. (Built)
6. THE system SHALL let two players on two devices play together, using a small server (Cloudflare Durable Objects). (Planned)

### R3. The neighborhood world (Partly built)

**User story:** As a twin, I want to walk around our real neighborhood and find places I know.

1. WHEN the game loads THE system SHALL show a top-down map whose layout follows the real neighborhood, built from public map data plus hand-placed extras. (Built)
2. THE map SHALL include the family home, the friends' houses, the dead end with its barricade, the pasture with goats and horses, the basketball court, the big field and creek woods, the little playground, the church and cemetery, roundabouts, parked family cars and the little free library. (Built)
3. WHEN a twin walks into a house, fence, tree or car THE system SHALL stop the twin at its edge; fences block only a thin strip at their foot, so twins can walk right up to and along them with correct depth. (Built)
4. WHEN a twin presses Action at a yard gate THE system SHALL open or close it. Every gate hangs between two posts with open ground on both sides. (Built)
5. WHEN the player opens the map (M, the map button) THE system SHALL show the whole neighborhood. One tap marks a spot; a double tap takes the twins there, onto the nearest open ground. (Built)
6. WHEN a twin presses Jump THE system SHALL make the twin hop: the picture rises while the body stays on the ground, and WHILE in the air the twin SHALL pass over low obstacles (fences, the electric pasture fence too, hedges, bushes) but not houses, trees, cars or water. (Built)
7. WHEN a twin walks up against the family's front door THE system SHALL take both twins inside, where they can look at things, and back out to the same step; the neighborhood SHALL wait meanwhile. (Built: the first floor. Other houses: Planned)
8. THE map SHALL grow to more places (a grocery store, the school by school bus). (Planned)

### R4. Art (Built, approach changed)

**User story:** As the parent, I want the people, pets and places to look like ours without drawing everything by hand.

1. THE system SHALL use 64 x 64 tiles, 64 x 96 character frames, a 1280 x 720 canvas and `pixelArt: true` scaling. (Built)
2. THE people and pets SHALL be drawn by an image model from private reference photos, then imported by `tools/art/import_sheets.py`, which slices the sheets, keeps true relative heights, stands every frame on one baseline and writes 192 px portraits. The drawings are used as they are, not redrawn. (Built)
3. THE tiles, houses, fences, props, cars, horses and walking neighbors SHALL be drawn in code (`tools/art/`), so they can be regenerated. (Built)
4. THE art SHALL show no house numbers, license plates, street signs with real names or watermarks. (Built)
5. Paper-doll characters built from parts, and a photo-to-palette pipeline for landmarks. (Dropped: replaced by the image-model drawings and code-drawn art)

### R5. Privacy (Built)

**User story:** As the parent, I want our photos and location kept private.

1. THE repository SHALL NOT contain raw photos, raw map extracts, coordinates, street names, house numbers, the family's address or surname, in files, commit messages, code comments or PR text. (Built; checked on every PR)
2. THE private material SHALL live outside the repo and be handed over as a private bundle. (Built)
3. THE committed art SHALL be stylized sprites and portraits with all metadata stripped. (Built)
4. THE generated map SHALL contain only tiles and story markers. (Built)
5. THE game SHALL make no network calls while playing other than loading its own files, and SHALL have no analytics or trackers. (Built)
6. THE hosted game SHALL be reachable only after a family sign-in (Cloudflare Access, email one-time code), over HTTPS, with only the manifest, icons and robots file open so it can install. (Built)
7. Friends SHALL appear by first name only. (Built)

### R6. Quests (Built)

**User story:** As a twin, I want goals to chase, so I always know what to do next.

1. WHEN a new game starts THE system SHALL run the intro quest: the lost-pet scenario picked on the title screen (Lilly, Stormy or Cubby), with three clues, three friends to ask, the hiding spot, and bringing the pet home. (Built)
2. WHEN the intro quest is done THE system SHALL leave the neighborhood open to explore and offer side quests through family members and friends. (Built)
3. THE quests SHALL be data (`src/services/quests.ts`): steps with a goal line, an arrow target and the event that finishes them (reached a place, picked up an item, talked to someone), run by the quest log. (Built)
4. THE system SHALL show the tracked quest's goal on the HUD and a yellow arrow toward its target. (Built)
5. WHERE more than one side quest is active THE pause menu's Quests page SHALL list them and offer "Follow next quest", which switches the goal line and arrow. (Built)
6. WHEN a quest is finished THE system SHALL cheer and name the minigame it unlocked. (Built)
7. IF the player has not made progress for a while THEN a friendly character SHALL offer a hint on the walkie-talkie without stopping the game: a nudge after two minutes, then a clear hint a minute and a half later, then one every five minutes. (Built)
8. THE system SHALL grow more storylines after the side quests (for example chapters). (Planned; the birthday ending is built, see R14)

### R7. Dialogue (Built)

**User story:** As a twin, I want to talk to the people and animals I know.

1. WHEN a twin presses Action next to a person or animal THE system SHALL open a dialogue box with the speaker's name, portrait and text. (Built)
2. THE dialogue SHALL be written in Ink: one file per lost-pet scenario (`find_<pet>.ink`, same knots) and `quests.ink` for side quests (knots `q_<quest>_offer`, `q_<quest>_<step>`, `q_<quest>_locked`). (Built)
3. THE lines SHALL carry tags: `# speaker:` picks the portrait and `# show:` pops up a picture. (Built)
4. WHERE a line offers choices THE system SHALL show them as buttons for touch, keys and controllers, and MAY return the choice as an outcome (for example Dad's golf invite: the course or Lobb Golf). (Built)
5. WHEN story progress changes THE system SHALL pick people's lines from it, so Mom and Dad say new things once the pet is home. (Built)
6. THE dialogue SHALL never call the twins "detectives" (a test checks the Ink). (Built)
7. WHERE a recorded voice clip exists THE system SHALL play it with the line. (Planned)
8. WHILE it is night, snowy, or the Christmas lights are up THE family, friends, neighbors and animals SHALL talk about it, AND quest directions SHALL stay the same. (Built)

### R8. Minigames instead of combat (Built)

**User story:** As the parent, I want the challenges to be friendly and fun.

1. THE game SHALL have no fighting, no hurting and no game over. Every minigame ends with a friendly result and "Play again". (Built)
2. EVERY minigame SHALL ship with a side quest that unlocks it (`unlocks: '<minigame>'`), and WHILE it is locked its spot SHALL play the quest's `locked` hint instead. (Built)
3. WHEN "Unlock all games" is on in the pause menu THE system SHALL open every minigame at once, even during the intro quest (except where the story needs the person, such as the start and bringing the pet home). (Built)
4. THE game SHALL include these minigames (all Built):

| Minigame | Where | Unlock quest | How it plays |
|---|---|---|---|
| Little library | the book box by home | "A book to return" (Marge) | Read storybooks a page at a time; a gold star per book read, a trophy for all |
| Basketball | the court behind home | "The lost basketball" (Olivia) | Power meter, 5 shots a turn from five spots, each with its own power mark; the last ball is gold and worth double |
| Archery | the target in the big field | "Arrows for the target" (Dad) | Suction-cup arrows, a drifting sight, rings 10 to 2 |
| Trampoline | the neighbor's backyard | "Can we bounce?" (Ellie) | Timed jumps bounce higher, four levels |
| Bikes | past the home driveway | "Helmets first" (Mom) | Ride faster; Mom and Dad can lead a family ride to the roundabout and back |
| Horse ride | inside the pasture | "An apple for the horses" (Dad, after archery) | Side-view trail, hop logs, collect apples |
| Golf | from Dad's invite | "Dad's lucky golf balls" (Dad) | Nine holes modeled on the front nine of Wildwood Golf Course; aim (keys, controller, or touch and drag on the course) then power, with a mark on the meter. A round can be stopped after any swing and carried on later. The course is called Wildwood in the game, with the real course's Bigfoot logo |
| Bird chase | Cubby, by the front door | "The little blue feather" (Marge, after the library) | Cubby dreams she can fly: tap to flap as Cubby or as the bird, collect stars; the bird always gets away |
| Fishing | the fish sign on the creek bank | "The fish with a mustache" (Olivia, after basketball) | Drop a cracker (no hook), bring up a silly fish, let it go; deeper fish are worth more stars; a fish book of ten kinds |
| The floor is lava | the playground | "Ellie's lost stopwatch" (Ellie, after the trampoline) | Hop from the picnic table to the slide before time runs out; bark chips sink and tires bob; a 2P race in two lanes |
| Drone photo hunt | the back deck | "Dad's photo list" (Dad, after golf) | Fly high over the neighborhood, frame five things on a list and snap; 1 to 3 stars each; a photo wall at the end; in 2P one flies and one snaps |
| Snowball fight | at the snow fort by the basketball court, only while the Snow look is on | "Warm mittens first" (Mom and Dad, who come over and start it when the Christmas ending has brought the snow; with the snow switched on by hand, either of them offers it) | Throw soft snowballs at family and friends who pop up behind snow walls; each hit is a snowy hat and a giggle; duck when one comes back; in 2P the twins are one team |
| Mom's pancake stack | from Mom's invite | "A pancake breakfast" (Mom, after the bikes) | Drop sliding pancakes onto a tower that sways and can tip over; reach the goal for syrup; in 2P the twins share one tower |
| Strawberry tag with Mom | from Mom's invite | "Everyone is invited" (Mom, after the pancakes) | A hedge maze: Mom picks strawberries while the twins, Ellie, Marge and Olivia chase her. Each player picks who to be and the game plays the rest. Three hugs win for the chasers, every berry for Mom; soap lets her chase them for a moment, for a bubble bath |
| Stormy's cat tree | next to Stormy, beside the house | "The tallest cat tree" (Dad, after golf) | A side-view climb: rope posts, shelves, five bells to find, and cat toys to hop over; pet Stormy at the top. A bump is a silly tumble, one shelf down. New shelves, room and toys on each tree; in 2P the twins climb together |
| Lobb Golf with Dad | from Dad's invite | "A night out with Dad" (Dad, after golf) | Hit balls from an upstairs bay at five glowing targets; farther targets and balls nearer the middle score more; ten balls each, and gold targets worth double for the last five; in 2P the twins take turns, five balls at a time |

5. The turn-based "Grumpy meter" challenges with critters and bosses. (Dropped: replaced by minigames)
6. WHEN a round of basketball, archery, Lobb Golf, the horse ride, the bird chase, floor-is-lava, the drone, the snowball fight, strawberry tag or Stormy's cat tree ends THE system SHALL keep the best score on the device (each twin's own; one for the team in 2P for the last four), show it, and celebrate a new best. (Built)
7. WHEN a minigame with levels starts THE system SHALL let the players pick easy, medium or hard, with their last choice picked already, and SHALL keep best scores apart for each level. Both players share one level; golf has none. (Built)
8. More minigames from the backlog, each with its own unlock quest. (Planned)

### R9. Items (Partly built)

1. WHEN a twin walks over a quest item (a clue, a basketball, arrows, helmets, an apple, golf balls, a feather, a stopwatch, a fishing pole, a photo list, a basket of eggs, a bucket of blueberries, a berry basket, a basket of cat toys, a golf glove) THE system SHALL pick it up and move the quest on. (Built)
2. THE system SHALL keep an inventory with icons, counts and descriptions, and hidden collectibles. (Planned; needed for a store with shopping)

### R10. Rewards (Partly built)

1. WHEN a twin reads a storybook to its last page THE system SHALL celebrate and put a star sticker on its cover, saved on the device; reading every book SHALL win a trophy. (Built)
2. Badges for quests, experience points and levels. (Planned, low priority; levels may be dropped)

### R11. Saving (Built)

**User story:** As a twin, I want my game saved, so I can stop at bedtime and go on tomorrow.

1. WHEN the story moves on, a quest changes, or the app goes to the background THE system SHALL autosave one versioned JSON document (scenario, every quest's state and step, where the twins stand, `savedAt`). (Built)
2. WHEN a save exists THE title screen SHALL offer Continue, and SHALL ask before a new adventure with another pet replaces it. (Built)
3. IF a save is missing, broken or from an unknown version THEN THE system SHALL start fresh without crashing. (Built)
4. WHEN the parent chooses "Save file" in the pause menu THE system SHALL download everything the game keeps (every `twin-adventure.*` key) as one file, and load such a file back. (Built)
5. THE system SHALL keep a cloud copy per family member, newest wins, through a Cloudflare Worker with Durable Objects. (Planned; needs the parent's okay because it adds a network call)
6. WHEN someone chooses "Fresh start" on the Save file page and says yes twice THE system SHALL erase everything the game keeps on that device and open the title screen as on a first visit. (Built)
7. Three save slots. (Dropped for now: one autosave plus the save file)

### R12. Controls and reading support (Partly built)

1. THE game SHALL play with keyboard, touch and standard game controllers, needing at most Action, Jump, Swap, the flashlight and Menu. (Built)
2. WHEN played on a touch screen THE system SHALL let a thumb anywhere on the left half walk and show Action, Swap and Jump buttons on the right (and a flashlight button after dark), with every touch target at least 44 points. (Built)
3. THE game SHALL play in landscape only and have no hover-only interface. (Built)
4. THE pause menu SHALL offer Resume, Map, Quests, Controls, Settings (volume steps, mute, text speed, guide arrow), Save file, Start over and Title screen; Start over asks first. (Built)
5. THE game SHALL never need reading under time pressure. (Built)
6. THE Settings page SHALL offer a text speed (slow, normal, fast, all at once) and turn the yellow guide arrow, the snow and the Christmas lights on or off, and choose the time of day, all remembered between visits; walkie-talkie hints come either way. (Built)
7. Settings for easy mode and read aloud. (Planned)

### R13. Audio (Built)

1. THE system SHALL play cheerful music for the title, exploring and the ending, with its own tune and reunion jingle for each lost-pet scenario. (Built)
2. WHEN key events happen (clue, talk, goal, swap, jump, gate, minigame moments) THE system SHALL play a sound effect. (Built)
3. ALL music and effects SHALL be original, made by the scripts in `tools/audio/`, and credited. (Built)
4. WHILE exploring THE system SHALL play footsteps that match the ground, door and gate sounds, a dog's bark, birds, and the creek when the twins are near it, all quieter than the music. (Built)
5. WHILE a minigame is being played (the trampoline and the family bike ride too) THE system SHALL loop that game's own tune, and WHEN it ends THE system SHALL carry on with the exploring music where it stopped. (Built)

### R14. Gift presentation (Partly built)

1. WHEN the game opens THE title screen SHALL show the cast with names and a pet picker (the next scenario each visit, or chosen). (Built)
2. WHEN the intro quest ends THE system SHALL show an ending screen that invites more exploring. (Built)
3. THE game SHALL install to the iPad Home Screen with its own icon and open full screen. (Built)
4. FROM the birthday on, WHEN the lost pet is home THE system SHALL lead the twins to a surprise party in the backyard, with a song, candles to blow out, the parent's letter, and credits that list the twins as stars. Before that day nothing in the game SHALL give it away. (Built; the parent's words go in `content/birthday.json`)
5. FROM December 23 through January 6, WHEN the lost pet is home THE system SHALL lead the twins to a big Christmas tree on their street, with a carol, lights each twin turns on, the parent's card, and the credits. After that THE tree SHALL be put away. It SHALL NOT give away the birthday party. (Done; the words are in `content/christmas.json`)

### R15. Platform, offline and updates (Built)

1. THE game SHALL run in iPad Safari and current desktop browsers. (Built)
2. WHEN installed and opened once THE game SHALL work offline (service worker). (Built)
3. WHEN a new version is downloaded THE system SHALL switch to it only on the title screen or the ending, so nobody loses an adventure in progress. (Built)
4. THE painted ground SHALL stream in chunks around the camera to keep memory low on the iPad. (Built)

### R16. Easy content changes and parent controls (Partly built)

1. THE names, storybooks, quests, scenarios and dialogue SHALL live in data files (`content/family.json`, `content/books.json`, `quests.ts`, `scenarios.ts`, Ink files), checked by unit tests. (Built)
2. THE pause menu's "Unlock all games" switch SHALL act as the parent's shortcut to every minigame. (Built)
3. A hidden parent mode (jump to a quest step, toggle collision outlines). (Planned)

### R17. Friends (Partly built)

1. THE twins' friends (Ellie, Marge, Olivia) SHALL live at their own spots, help in the intro quest and give side quests. (Built)
2. THREE made-up neighbors (a jogger, the mail carrier, a dog walker with Biscuit) SHALL walk the sidewalks near home, wait for anyone in their way, and chat when asked. (Built)
3. Friends who join the group and follow the twins. (Planned)
4. Friends as playable heroes, and a Friend Maker. (Planned, may be dropped now that characters are image-model drawings)
5. Entering a friend's house when invited. (Planned)

### R18. The twins as co-creators (Planned)

1. THE twins' drawings SHALL be usable as game art, and their ideas SHALL go in the backlog marked birthday, later or no.
2. THE credits SHALL list each twin's contributions. (The sections are there, waiting for the words)

### R19. The lost-pet intro (Built)

1. THE game SHALL offer three lost-pet scenarios (Lilly, Stormy, Cubby) as data: which pet is lost, three clues with icons and places, the hiding spot and which pet leads the way. (Built)
2. WHEN the twins find the pet THE system SHALL play a reunion, and the pet SHALL follow them home. (Built)
3. THE places SHALL be map markers or props plus a tile offset, moved onto ground the twins can reach. (Built)
4. AT the end of the opening talk THE twins SHALL choose which of the first two clues to follow first, and their friends SHALL answer to match. The choice is saved. (Built)
5. ONCE the lost pet is home THE pet SHALL show the twins an old key with a riddle on it, which starts a quest by itself (in a game finished earlier too); its riddles SHALL have no arrow, only hints, and lead to a box with the sticker book. (Built)
6. ONCE the twins have found it, or with "Unlock all games" on after the story, THE HUD SHALL offer a sticker book with a sticker for each friend, animal and minigame, earned by talking or playing, and a hint for each one missing. Stickers SHALL be kept on the device and in the save file. (Built)

### R20. A living neighborhood (Partly built)

1. THE goats and horses SHALL graze and wander inside the pasture. (Built)
2. THE family cars SHALL be parked where they really park, drawn from in front and a little above. (Built)
3. Cars SHALL drive the streets near the twins now and then, at most two at a time. WHEN anyone (a twin, a pet, a neighbor) or a parked bike is in the way THE car SHALL stop short of them, beep, and turn around if the way stays blocked; a car SHALL never move onto a spot where someone stands. The streets are empty during the family bike ride. (Built)
4. A Halloween look. (Planned)
5. THE neighborhood SHALL have a Christmas look in two parts, snow and Christmas lights with decorations. Both SHALL be off in a new adventure. WHEN the twins come back from the Christmas party THE neighborhood SHALL be in snow and lights, at night, and stay in them until January 6. The Settings page SHALL switch each on or off at any time. (Built)
6. WHILE there is snow THE roads, sidewalks and trails SHALL stay clear, and each clue or lost thing SHALL lie on a bare patch, so they are as easy to see as on grass. (Built)
7. THE neighborhood SHALL go slowly through day, sunset, night and sunrise. At night windows and Christmas lights SHALL glow, each twin SHALL have a flashlight that shines the way she faces and can be switched off and on (with two players, each her own), people, paths and clues SHALL stay easy to find, and no quest SHALL depend on the time. The Settings page SHALL also keep it always day or always night. (Built)

### R21. Map from public data (Built)

1. THE map pipeline SHALL build the layout from OpenStreetMap data (through the Overture Maps release), credited in `docs/credits.md`. (Built)
2. THE raw extract and the hand-placed extras (which hold real positions) SHALL stay private; only the generated `.tmj` and painted ground pictures go in the repo. (Built)
3. THE output SHALL be deterministic: the same inputs give the same map. (Built)
4. Satellite and street photos SHALL be drawing references only, never embedded. Public-domain aerials (USDA NAIP) MAY be used later for the drone minigame, kept out of the public repo. (Built; the drone flies over the game's own map, NAIP is an idea)
