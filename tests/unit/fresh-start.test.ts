import { describe, expect, it } from 'vitest';
import { createFreshStart } from '../../src/services/fresh-start';

function setup(erases = true) {
  const did: string[] = [];
  const fresh = createFreshStart({
    erase: () => {
      did.push('erase');
      return erases;
    },
    stopSaving: () => void did.push('stop saving'),
    tellOthers: () => void did.push('tell others'),
    reload: () => void did.push('reload'),
  });
  return { did, fresh };
}

describe('fresh start', () => {
  it('erases, stops saving, tells other tabs and loads the page again', () => {
    const { did, fresh } = setup();
    fresh.begin(() => did.push('failed'));
    expect(did).toEqual(['erase', 'stop saving', 'tell others', 'reload']);
  });

  it('leaves the game running if the browser refuses to erase', () => {
    const { did, fresh } = setup(false);
    fresh.begin(() => did.push('failed'));
    expect(did).toEqual(['erase', 'failed']);
  });

  it('another tab stops saving and reloads, but never erases (a new adventure may have begun by then)', () => {
    const { did, fresh } = setup();
    fresh.heard();
    expect(did).toEqual(['stop saving', 'reload']);
  });
});
