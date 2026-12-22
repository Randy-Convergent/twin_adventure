import { describe, expect, it } from 'vitest';
import {
  BUMP_MS, ChaseGame, FLIGHT_LENGTH, FLYERS, GAP_HALF, GAP_HIGH, GAP_LOW, MAX_LEAD, MIN_LEAD, SKY_HEIGHT, START_HEIGHT, chaseKey, getawayWords,
  isChaseRole, makeSky, otherRole, pathAt, roundMessage, type ChaseEvent, type ChaseRole,
} from '../../src/services/bird-chase';

const ROLES: ChaseRole[] = ['cubby', 'bird'];

/** Fly one turn at 60 frames a second, flapping whenever `flap` says so. */
function fly(g: ChaseGame, flap: (g: ChaseGame) => boolean, each: (g: ChaseGame) => void = () => {}): ChaseEvent[] {
  const events: ChaseEvent[] = [];
  for (let i = 0; i < 60 * 90 && g.phase === 'flying'; i++) {
    if (flap(g)) g.flap();
    events.push(...g.step(1000 / 60));
    each(g);
  }
  return events;
}

/** A careful player: flaps when falling below the way through, just ahead. */
const careful = (g: ChaseGame) => g.vy < 0 && g.y < pathAt(g.sky.gates, g.x + 30) - 14;
const never = () => false;
const always = () => true;

describe('the sky', () => {
  it('is the same for the same seed, with every opening inside the sky', () => {
    expect(makeSky(7)).toEqual(makeSky(7));
    expect(makeSky(7)).not.toEqual(makeSky(8));
    for (let seed = 0; seed < 50; seed++) {
      const { gates, stars } = makeSky(seed);
      expect(gates.length).toBeGreaterThanOrEqual(8);
      expect(stars).toHaveLength(gates.length * 3);
      for (const g of gates) {
        expect(g.gap).toBeGreaterThanOrEqual(GAP_LOW);
        expect(g.gap).toBeLessThanOrEqual(GAP_HIGH);
        expect(g.gap - GAP_HALF).toBeGreaterThan(0);
        expect(g.gap + GAP_HALF).toBeLessThan(SKY_HEIGHT);
        expect(g.x).toBeLessThan(FLIGHT_LENGTH);
      }
    }
  });

  it('has a way through that starts at the start and passes through every opening', () => {
    const { gates } = makeSky(3);
    expect(pathAt(gates, 0)).toBe(START_HEIGHT);
    for (const g of gates) expect(pathAt(gates, g.x)).toBe(g.gap);
    expect(pathAt(gates, FLIGHT_LENGTH)).toBe(gates.at(-1)!.gap);
  });
});

describe('flying', () => {
  it('goes up on a flap and comes down without one', () => {
    for (const role of ROLES) {
      const g = new ChaseGame([0], role);
      g.step(600);
      const y = g.y;
      expect(g.flap()).toBe(true);
      g.step(150);
      expect(g.y, role).toBeGreaterThan(y);
      g.step(900);
      expect(g.y, role).toBeLessThan(y);
    }
  });

  it('lands softly on the grass and can take off again', () => {
    const g = new ChaseGame([0], 'cubby');
    g.step(2000);
    expect(g.grounded).toBe(true);
    expect(g.y).toBe(FLYERS.cubby.half);
    expect(g.phase).toBe('flying');
    g.flap();
    g.step(100);
    expect(g.grounded).toBe(false);
  });

  it('can be flown without a bump, collecting nearly every star, as either one', () => {
    for (const role of ROLES) {
      for (let seed = 0; seed < 40; seed++) {
        const g = new ChaseGame([0], role, seed);
        fly(g, careful);
        expect(g.bumps, `${role} ${seed}`).toBe(0);
        expect(g.scores[0]!, `${role} ${seed}`).toBeGreaterThan(g.sky.stars.length * 0.8);
      }
    }
  });

  it('always reaches the end, even for someone who never flaps or never stops', () => {
    for (const role of ROLES) {
      for (const how of [never, always]) {
        for (let seed = 0; seed < 10; seed++) {
          const g = new ChaseGame([0], role, seed);
          const events = fly(g, how);
          expect(g.phase).toBe('finished');
          expect(events.at(-1)).toEqual({ kind: 'finish' });
          // each stack bumps once at most, so nobody gets stuck
          expect(g.bumps).toBeLessThanOrEqual(g.sky.gates.length);
          expect(g.y).toBeLessThanOrEqual(SKY_HEIGHT);
        }
      }
    }
  });

  it('a bump stops the flyer for a moment, lifts it to the opening, and lets it through', () => {
    const g = new ChaseGame([0], 'cubby', 5);
    // stay on the grass until a pillow stack is in the way
    let bump: ChaseEvent | undefined;
    for (let i = 0; i < 3000 && !bump; i++) bump = g.step(16).find((e) => e.kind === 'bump');
    const gate = g.sky.gates[(bump as { item: number }).item]!;
    const x = g.x;
    expect(g.flap()).toBe(false); // resting on the pillow
    g.step(BUMP_MS / 2);
    expect(g.x).toBe(x);
    while (g.bumpMs > 0) g.step(16);
    expect(Math.abs(g.y - gate.gap)).toBeLessThan(1);
    expect(g.bumps).toBe(1);
    g.step(600);
    expect(g.x).toBeGreaterThan(x);
    expect(g.bumps).toBe(1);
  });

  it('plays the same on a slow browser as on a fast one', () => {
    const a = new ChaseGame([0], 'bird', 2);
    const b = new ChaseGame([0], 'bird', 2);
    for (let i = 0; i < 100; i++) a.step(10);
    b.step(1000);
    expect(b.x).toBeCloseTo(a.x, 3);
    expect(b.y).toBeCloseTo(a.y, 3);
  });
});

describe('the bird always gets away', () => {
  it('stays ahead of Cubby however anyone plays', () => {
    for (const role of ROLES) {
      for (const how of [careful, never, always]) {
        const g = new ChaseGame([0], role, 4);
        fly(g, how, (now) => {
          expect(now.lead).toBeGreaterThanOrEqual(MIN_LEAD);
          expect(now.lead).toBeLessThanOrEqual(MAX_LEAD);
        });
      }
    }
  });

  it('stars help whoever is playing: Cubby gets closer, the bird gets farther ahead', () => {
    const cubby = new ChaseGame([0], 'cubby', 4);
    const bird = new ChaseGame([0], 'bird', 4);
    const start = cubby.lead;
    expect(bird.lead).toBe(start);
    fly(cubby, careful);
    fly(bird, careful);
    expect(cubby.lead).toBeLessThan(start);
    expect(bird.lead).toBeGreaterThan(start);
  });

  it('says so at the end, for both', () => {
    expect(getawayWords('cubby', 'Cubby')).toContain('got away');
    expect(getawayWords('bird', 'Cubby')).toBe('You got away! Cubby waves bye!');
  });
});

describe('rounds', () => {
  it('gives both twins a turn in the same sky, then the most stars wins', () => {
    const g = new ChaseGame([1, 0], 'bird', 9);
    const sky = g.sky;
    expect(g.player).toBe(1);
    fly(g, careful);
    g.next();
    expect(g.phase).toBe('flying');
    expect(g.player).toBe(0);
    expect(g.sky).toBe(sky);
    expect(g.x).toBe(0);
    expect(g.lead).toBe(new ChaseGame([0], 'bird').lead); // a fresh start for the second twin
    fly(g, never);
    g.next();
    expect(g.phase).toBe('over');
    expect(g.scores[0]!).toBeGreaterThan(g.scores[1]!);
    expect(roundMessage(g, ['Madison', 'Amelia'])).toBe('Madison wins this round! Great flying!');
    g.scores = [3, 3];
    expect(roundMessage(g, ['Madison', 'Amelia'])).toContain('tie');
  });

  it('plays again in a new sky, as the same one or the other one', () => {
    const g = new ChaseGame([0], 'cubby', 1);
    fly(g, never);
    g.next();
    const old = g.sky;
    g.again();
    expect(g).toMatchObject({ phase: 'flying', role: 'cubby', x: 0, scores: [0] });
    expect(g.sky).not.toEqual(old);
    g.again(5, otherRole(g.role));
    expect(g.role).toBe('bird');
    expect(otherRole('bird')).toBe('cubby');
  });

  it('has kind words for every score', () => {
    const g = new ChaseGame([0], 'cubby', 1);
    expect(roundMessage(g, ['Amelia'])).toContain('Nice flying, Amelia');
    g.scores = [1];
    expect(roundMessage(g, ['Amelia'])).toBe('Amelia found 1 star!');
    g.scores = [g.sky.stars.length];
    expect(roundMessage(g, ['Amelia'])).toContain('Every star');
  });
});

describe('controls', () => {
  it('flaps with the Action keys or up, switches with left and right, and leaves with Escape', () => {
    for (const k of [' ', 'Enter', 'e', 'ArrowUp', 'w']) expect(chaseKey(k), k).toBe('shoot');
    for (const k of ['ArrowLeft', 'ArrowRight']) expect(chaseKey(k), k).toBe('switch');
    expect(chaseKey('Escape')).toBe('quit');
    expect(chaseKey('x')).toBeUndefined();
  });

  it('knows the two roles', () => {
    expect(isChaseRole('cubby')).toBe(true);
    expect(isChaseRole('bird')).toBe(true);
    expect(isChaseRole('')).toBe(false);
    expect(isChaseRole(undefined)).toBe(false);
  });
});
