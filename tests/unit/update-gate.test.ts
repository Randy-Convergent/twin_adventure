import { describe, expect, it, vi } from 'vitest';
import { createUpdateGate } from '../../src/services/update-gate';

describe('update gate', () => {
  it('switches to a new version right away on the title screen', () => {
    const apply = vi.fn();
    createUpdateGate(apply).newVersionReady();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('waits for the adventure to end before switching', () => {
    const apply = vi.fn();
    const gate = createUpdateGate(apply);
    gate.setSafe(false);
    gate.newVersionReady();
    expect(apply).not.toHaveBeenCalled();
    gate.setSafe(true);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('does nothing until a new version is ready, and switches only once', () => {
    const apply = vi.fn();
    const gate = createUpdateGate(apply);
    gate.setSafe(false);
    gate.setSafe(true);
    expect(apply).not.toHaveBeenCalled();
    gate.newVersionReady();
    gate.newVersionReady();
    gate.setSafe(true);
    expect(apply).toHaveBeenCalledTimes(1);
  });
});
