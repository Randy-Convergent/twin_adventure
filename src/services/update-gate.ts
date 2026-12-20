/**
 * Decides when a newly deployed version of the game may take over.
 *
 * The service worker downloads a new version in the background. Switching to it reloads the
 * page, which would throw away an adventure in progress (there are no saves yet). So the new
 * version waits until the players are somewhere safe: the title screen or the ending.
 */
export interface UpdateGate {
  /** The service worker has a new version installed and waiting. */
  newVersionReady(): void;
  /** True on the title screen and the ending; false while an adventure is under way. */
  setSafe(safe: boolean): void;
}

export function createUpdateGate(apply: () => void): UpdateGate {
  let ready = false;
  let safe = true; // the game opens on the boot and title screens
  let applied = false;
  const check = (): void => {
    if (ready && safe && !applied) {
      applied = true;
      apply();
    }
  };
  return {
    newVersionReady() {
      ready = true;
      check();
    },
    setSafe(value) {
      safe = value;
      check();
    },
  };
}
