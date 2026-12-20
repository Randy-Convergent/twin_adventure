/**
 * Decides when a newly deployed version of the game may take over.
 *
 * The service worker downloads a new version in the background, where it waits. Two steps
 * follow, and both wait until the players are somewhere safe (the title screen or the ending),
 * because reloading would throw away an adventure in progress (there are no saves yet):
 *  1. activate: tell the waiting version to take over.
 *  2. reload: once the new version is in charge, reload the page to run it.
 * Every open copy of the game (two tabs, say) has its own gate. One copy on the title screen
 * can activate the new version, but a copy in the middle of an adventure still only reloads
 * once its own players are safe.
 */
export interface UpdateGate {
  /** A new version is installed and waiting to take over. */
  newVersionReady(): void;
  /** A new version has taken over (activated by this copy of the game or another one). */
  versionSwitched(): void;
  /** True on the title screen and the ending; false while an adventure is under way. */
  setSafe(safe: boolean): void;
}

export interface UpdateActions {
  activate(): void;
  reload(): void;
}

export function createUpdateGate(actions: UpdateActions): UpdateGate {
  let waiting = false;
  let switched = false;
  let safe = true; // the game opens on the boot and title screens
  let activated = false;
  let reloaded = false;
  const check = (): void => {
    if (!safe) return;
    if (switched) {
      if (!reloaded) {
        reloaded = true;
        actions.reload();
      }
    } else if (waiting && !activated) {
      activated = true;
      actions.activate();
    }
  };
  return {
    newVersionReady() {
      waiting = true;
      check();
    },
    versionSwitched() {
      switched = true;
      check();
    },
    setSafe(value) {
      safe = value;
      check();
    },
  };
}
