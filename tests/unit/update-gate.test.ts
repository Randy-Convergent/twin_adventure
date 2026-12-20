import { describe, expect, it, vi } from 'vitest';
import { createUpdateGate } from '../../src/services/update-gate';

const setup = () => {
  const actions = { activate: vi.fn(), reload: vi.fn() };
  return { actions, gate: createUpdateGate(actions) };
};

describe('update gate', () => {
  it('switches to a new version right away on the title screen', () => {
    const { actions, gate } = setup();
    gate.newVersionReady();
    expect(actions.activate).toHaveBeenCalledTimes(1);
    expect(actions.reload).not.toHaveBeenCalled();
    gate.versionSwitched();
    expect(actions.reload).toHaveBeenCalledTimes(1);
  });

  it('waits for the adventure to end before switching', () => {
    const { actions, gate } = setup();
    gate.setSafe(false);
    gate.newVersionReady();
    expect(actions.activate).not.toHaveBeenCalled();
    gate.setSafe(true);
    expect(actions.activate).toHaveBeenCalledTimes(1);
  });

  it('does not reload mid-adventure when another open copy switched versions', () => {
    const { actions, gate } = setup();
    gate.setSafe(false);
    gate.newVersionReady();
    gate.versionSwitched(); // another tab on its title screen activated the new version
    expect(actions.reload).not.toHaveBeenCalled();
    gate.setSafe(true);
    expect(actions.reload).toHaveBeenCalledTimes(1);
    expect(actions.activate).not.toHaveBeenCalled(); // already active, nothing left to activate
  });

  it('does nothing until a new version is ready, and acts only once', () => {
    const { actions, gate } = setup();
    gate.setSafe(false);
    gate.setSafe(true);
    expect(actions.activate).not.toHaveBeenCalled();
    gate.newVersionReady();
    gate.newVersionReady();
    gate.setSafe(true);
    expect(actions.activate).toHaveBeenCalledTimes(1);
    gate.versionSwitched();
    gate.versionSwitched();
    expect(actions.reload).toHaveBeenCalledTimes(1);
  });
});
