/**
 * A fresh start: erase everything the game keeps on this device, then load the page again, so the
 * game opens as it did on the very first visit. Plain TypeScript (tests/unit/fresh-start.test.ts);
 * main.ts connects it to the browser.
 *
 * Why load the page again? Settings, stickers and quests also live in the running game's memory. A
 * new page has none of that, so nothing old can be missed. The old page still gets a moment to run
 * while the browser leaves it, and World autosaves on the way out, so saving is switched off first
 * and the erasing is done once more as the very last thing.
 */
export interface FreshStartHooks {
  /** Erase everything kept; false if the browser refused. */
  erase(): boolean;
  /** Switch saving off in this page. */
  stopSaving(): void;
  /** Run this as the page goes away. */
  onLeave(run: () => void): void;
  /** Tell the game's other open tabs, which would save their old adventure again. */
  tellOthers(): void;
  /** Load the page again. */
  reload(): void;
}

export interface FreshStart {
  /** Erase and start again. `failed` runs instead (and the game goes on) if the browser refuses to erase. */
  begin(failed: () => void): void;
  /** Another tab made a fresh start: drop this page's old game too. */
  heard(): void;
}

export function createFreshStart(hooks: FreshStartHooks): FreshStart {
  return {
    begin(failed) {
      if (!hooks.erase()) return failed();
      hooks.stopSaving();
      hooks.onLeave(() => void hooks.erase());
      hooks.tellOthers();
      hooks.reload();
    },
    // never erases: a sleeping tab may hear this much later, when there is a new adventure to keep
    heard() {
      hooks.stopSaving();
      hooks.reload();
    },
  };
}
