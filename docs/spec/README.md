# Spec: Twin Adventure

A Kiro-style spec (requirements, design, tasks) for the game. Revision 3, December 21, 2026:
rewritten to describe the game as it is built today, with what is still planned marked as such.

- [requirements.md](requirements.md): what the game must do, as user stories with EARS
  acceptance criteria, each marked Built, Partly built, Planned or Dropped.
- [design.md](design.md): how it is built: platform, scenes, services, data, pipelines, testing,
  hosting.
- [tasks.md](tasks.md): what has been done (by pull request), the open bugs, and the next tasks.
- [../backlog.md](../backlog.md): every parked idea and reported bug, with its status.

Revision 1 and 2 (December 20) were the planning drafts written before any code. The biggest
changes since then: 64 px tiles and 64 x 96 characters on a 1280 x 720 canvas (not 32 px at
640 x 360); characters drawn with an image model instead of paper-doll parts; an open world with
side quests and minigames instead of chapters with turn-based "challenges"; same-screen two-player
built early; and one autosave plus a save file instead of three slots.

Private material (photos, the map extract, the hand-placed map extras, the drawn character
sources) is never in this repo. See the privacy rules in [CLAUDE.md](../../CLAUDE.md).
