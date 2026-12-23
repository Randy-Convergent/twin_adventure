# Tasks: Twin Adventure

> Kiro-style spec, revision 3 (December 21, 2026). Done work is listed by pull request; open
> work references requirements (R<number>.<criterion> in [requirements.md](requirements.md)) and
> the [backlog](../backlog.md). Revision 2's week-by-week sprint plan was overtaken by events:
> agents built the demo and most of the birthday scope in two days, so the plan below is a
> priority order, not a calendar.

## Done

### Foundations and hosting

- [x] Playable "Find Lilly" demo: Phaser, TypeScript, Vite, Ink, Tiled map, touch controls (#1) — _R1, R19_
- [x] Cloudflare Pages hosting with Access sign-in (#2) — _R5.6, R15_
- [x] Updates without a manual refresh, taking over only on the title or ending (#9) — _R15.3_
- [x] Handoff docs: README and CLAUDE.md (#26, #35); this spec and the backlog in the repo — _R16_

### The map

- [x] Real house and backyard, detailed houses, shared fences, painted ground (#4, #5, #7) — _R3.1, R4_
- [x] The whole street, the woods and the side loop (#8); the dead end with barricade, pasture, barn and cars (#10, #16) — _R3.2_
- [x] Trees and creek water (#11); the little playground (#12); the church (#18), roundabout (#24) and cemetery (#25) — _R3.2_
- [x] Parked cars (#20, #36, #61, #66) — _R20.2_
- [x] Cedar fences and gates (#22, #30, #31, #32, #34); fences block only at their foot (#41); side yards (#45) — _R3.3, R3.4_
- [x] Jump (#6), jump over fences and hedges (#29); map popout (#6) and double-tap teleport (#21) — _R3.5, R3.6_

### Characters and story

- [x] Photo portraits and detailed sprites (#4), then image-model drawn art (#27, #28); Dad's beard (#23) — _R4.2_
- [x] Title cast with names (#13, #15); Cubby (#14); Olivia's drawing (#17) — _R14.1_
- [x] Clues kept out of fences; nobody calls the twins detectives (#33) — _R7.6_
- [x] Three lost-pet scenarios with their own music (#37, #38); cats walk the right way (#62) — _R19_
- [x] Talk to every animal (#42) — _R7.1_
- [x] Same-screen two players (#39) — _R2_
- [x] Walking neighbors (#56); horses redrawn (#57) — _R17.2, R20_

### Quests, saves and minigames

- [x] Saved games: autosave, Continue, save file (#58) — _R11_
- [x] Fresh start: erase everything on the device — _R11.6_
- [x] Quest system: the intro quest, the open world after it (#65) — _R6.1 to R6.3_
- [x] Minigame unlock quests, HUD quest tracker, Quests page, "Unlock all games" (#68) — _R6.4 to R6.6, R8.2, R8.3_
- [x] Mom and Dad say new things once the pet is home (#70) — _R7.5_
- [x] Little library: books, reading level, shelves, pictures, a standalone page, bookcase, reading prize (#40, #43, #44, #46, #47, #49, #50, #52) — _R10.1_
- [x] Basketball (#48), archery (#51), trampoline (#53) — _R8.4_
- [x] Bikes (#54) and the family bike ride (#59, #63) — _R8.4_
- [x] Horse ride (#55, #60) — _R8.4_
- [x] Golf: rules (#64), screen (#67), unlock quest and Dad's invite (#69), a view that follows the ball and a power mark (#84), nine holes with a scorecard and carrying on later (#89), the Wildwood name and logo — _R8.4_
- [x] Original music, effects, mute (#3); volume steps in the pause menu (#19) — _R13_
- [x] A tune for each minigame — _R13.5_

## Open bugs (do these first)

- [x] B1. Front-facing cars: the roof's perspective, redrawn at the same tilt as the side-facing
  cars (#72). — _R20.2_
- [ ] B2. Recheck on the iPad that Dad no longer talks about the lost pet once games are unlocked
  (fixed in #69 and #70; rechecked in a desktop browser on December 22). Close in the backlog if it holds. — _R7.5, R8.3_
- [x] B3. The buttons at the end of a minigame can be picked with the direction keys and
  controllers, by either player (#94). — _R8.1_
- [ ] B4. The twins don't start at the house: not reproduced for a new adventure (tests in #103).
  Waiting on the parent to say whether it was "Tap to continue". — _R11.2_

## Next (birthday scope)

Rough priority order. Each new minigame follows the minigame rule (design section 4): rules file
with tests first, a screen, an unlock quest in `SIDE_QUESTS`, knots in `quests.ink`, a gate in
World.

- [x] 1. Cubby and the bird: tap-to-flap side-scroller, play as Cubby or the bird, the bird always
  gets away; unlock quest (#76). — _R8.4_
- [x] 2. Drone from the back deck: photo hunt from high over the game's own map; unlock quest
  (Dad's photo list) (#81). — _R8.4_
- [x] 3. Fishing at the creek, catch-and-release; unlock quest (#78). — _R8.4_
- [ ] 4. Inside the family's house (first interior), with a surprise visitor. On hold until the
  parent's reference pictures arrive. — _R3.7_
- [x] 5. A hint from a friendly character when the twins are stuck. — _R6.7_
- [x] 6. More sound effects: footsteps, doors, the dog, ambience. — _R13.4_
- [x] 7. Floor-is-lava at the playground; unlock quest (#77). — _R8.4_
- [x] 8. Moving cars on the streets. — _R20.3_
- [x] 9. The birthday ending and credits (kept a surprise). Still to write: the letter and what each
  twin added, in `content/birthday.json`. — _R14.4, R18.2_
- [x] 9a. The Christmas ending, on the same scene. Its words are in
  `content/christmas.json`. — _R14.5_
- [x] 10. Settings: text speed, hint arrow on or off. — _R12.6_
- [ ] 11. iPad soak test (two hours of play, background and resume, controllers) and a privacy
  audit of `dist/` before the birthday release. — _R5, R15_
- [x] 12. Mom's pancake stack; unlock quest (#86). — _R8.4_
- [x] 13. The Christmas look: snow, and lights with decorations, each with a switch (#95). — _R20.5, R20.6_
- [x] 14. Day and night (#100). — _R20.7_
- [x] 15. Snowball fight, there only while the snow is on; unlock quest that rests without snow
  (#101). — _R8.4_
- [x] 16. Music for each minigame (#91). — _R13.1_
- [x] 17. Strawberry tag with Mom, a maze chase where each player picks who to be; unlock quest (#115). — _R8.4_
- [x] 18. Stormy's cat tree, a climbing game with its own trees; unlock quest (#122). — _R8.4_
- [x] 19. Easy, medium or hard for each minigame but golf: a card before the game, and "Level" after a round. — _R8.7_
- [x] 20. Lobb Golf with Dad, in place of the driving range; unlock quest (#129). — _R8.4_

## Later (after the birthday)

- [ ] Cloud saves and two-device play with Cloudflare Durable Objects (needs the parent's okay:
  it adds a network call). — _R2.6, R11.5_
- [ ] Friends who join the group; friends' houses. — _R17.3, R17.5_
- [ ] The grocery store with money and an inventory; the school by bus. — _R3.8, R9.2_
- [ ] A Halloween look, other dogs, walking Lilly on a leash. — _R20.4_
- [ ] Stormy's cat tree climbing game, with its unlock quest. — _R8.4_
- [ ] Creek swimming and inner tubing, right after the cat tree, with an unlock quest. — _R8.4, R8.6_
- [ ] Street crossing, laser tag, play-fighting. — _R8.6_
- [ ] A feedback and bug report option in the menu, sent to the parent. Low priority, on hold until
  the parent asks. — _R12.4, R5.5_
- [ ] Parent mode; voice lines; the twins' drawings as art. — _R16.3, R7.7, R18_
