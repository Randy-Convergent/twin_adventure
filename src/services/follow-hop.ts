import type { Pt, Trail } from '../objects/trail';
import { Jump } from './jump';

/** Take off this many trail points before the fence, so the middle of the hop is over it. */
export const LOOK_AHEAD = 9;
/** Once the leader has stood still this long (ms), whoever is over a fence moves clear of it... */
export const STILL_MS = 100;
/** ...but no closer to the leader than this many trail points. */
const CLOSEST = 5;

/** Where a follower stands now: its feet on the ground, how high its picture is, and which way it is going. */
export interface Step extends Pt {
  h: number;
  dx: number;
  dy: number;
}

/**
 * How a follower (the other twin, or the pet on its way home) keeps up with the leader's trail, and
 * hops over whatever the leader jumped. The trail goes straight over a fence only where the leader
 * jumped it, so the follower needs no message about the jump: it looks a little way ahead along the
 * trail and takes off when a fence, hedge or bush is coming up. Plain TypeScript with no Phaser in
 * it, so it is tested in tests/unit/follow-hop.test.ts.
 */
export class FollowHop {
  private readonly jump = new Jump();
  private h = 0;
  private head?: Pt;
  private still = 0;
  private rest?: Pt;

  get height(): number {
    return this.h;
  }

  get airborne(): boolean {
    return this.jump.airborne;
  }

  /** Back on the ground at once (before a swap or a teleport). */
  land(): void {
    this.jump.land();
    this.h = 0;
    this.still = 0;
    this.head = this.rest = undefined;
  }

  /** One frame: from `at`, toward the spot `gap` trail points behind the leader. `over` says whether feet at a point are on something low. */
  step(trail: Trail, gap: number, at: Pt, over: (p: Pt) => boolean, dtMs: number): Step {
    const to = this.target(trail, gap, over, dtMs);
    const dx = to.x - at.x;
    const dy = to.y - at.y;
    // ease toward the trail point so a swap or reset does not jump
    const k = Math.min(1, dtMs / 60);
    const now = { x: at.x + dx * k, y: at.y + dy * k };
    if (!this.jump.airborne && Math.hypot(dx, dy) > 1 && this.comingUp(trail, gap, at, to, over)) this.jump.start();
    this.h = this.jump.update(dtMs, this.jump.airborne && over(now));
    return { ...now, h: this.h, dx, dy };
  }

  /** The spot on the trail to go to: never a place to stand on top of a fence once the leader has stopped. */
  private target(trail: Trail, gap: number, over: (p: Pt) => boolean, dtMs: number): Pt {
    const head = trail.at(0);
    this.still = this.head && this.head.x === head.x && this.head.y === head.y ? this.still + dtMs : 0;
    this.head = head;
    const p = trail.at(gap);
    if (!over(p)) {
      this.rest = undefined;
      return p;
    }
    if (this.rest) return this.rest; // already waiting just past it: stay until the trail catches up
    if (this.still < STILL_MS) return p;
    for (let back = gap - 1; back >= CLOSEST; back--) {
      if (!over(trail.at(back))) return (this.rest = trail.at(back));
    }
    // no room between the fence and the leader: wait on the near side
    for (let back = gap + 1; back < trail.length; back++) if (!over(trail.at(back))) return trail.at(back);
    return p;
  }

  /** Is something low on the way there, or just ahead on the trail? */
  private comingUp(trail: Trail, gap: number, at: Pt, to: Pt, over: (p: Pt) => boolean): boolean {
    // (past the fence and settling into its place, only the way there counts)
    if (!this.rest) for (let ahead = 0; ahead <= Math.min(LOOK_AHEAD, gap); ahead++) if (over(trail.at(gap - ahead))) return true;
    const steps = Math.min(32, Math.ceil(Math.hypot(to.x - at.x, to.y - at.y) / 8));
    for (let i = 0; i < steps; i++) if (over({ x: at.x + ((to.x - at.x) * i) / steps, y: at.y + ((to.y - at.y) * i) / steps })) return true;
    return false;
  }
}
