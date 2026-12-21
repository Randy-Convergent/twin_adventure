import * as Phaser from 'phaser';
import { paintedGround } from '../services/painted-ground';
import { GroundStreamer } from '../objects/ground-streamer';
import { FOLLOW_GAP, REACH, TILE, UI_ZOOM, WALK_SPEED } from '../config';
import { CAT, Character, DOG, PERSON } from '../objects/character';
import { Trail } from '../objects/trail';
import { Herd } from '../objects/herd';
import { bus } from '../services/event-bus';
import { family, nameVars } from '../services/family';
import { consume, inputState } from '../services/input-state';
import { CLUE_STAGE, Quest, type Stage } from '../services/quest';
import { Jump, LOW_TILES } from '../services/jump';
import { canClose, gateInReach, groupGates, shouldClose, type Gate, type GateCell } from '../services/gates';
import tileNames from '../../tools/art/tile_names.json';
import { nearestOpenTile } from '../services/teleport';
import { fitMap } from '../services/map-view';
import { overheadDepths } from '../services/depth';

type ClueKey = keyof typeof CLUE_STAGE;
const CLUE_FRAME: Record<ClueKey, number> = { clue_tag: 0, clue_prints: 1, clue_ball: 2 };

interface Npc {
  id: 'parent' | 'parent2' | 'friend1' | 'friend2' | 'friend3';
  ch: Character;
  bubble: Phaser.GameObjects.Text;
}

/**
 * The neighborhood: tilemap, the twins, parents, friends, clues, Stormy, Cubby and Lilly.
 *
 * Phaser ideas used here (for anyone new to Phaser):
 *  - A Scene is one screen of the game with its own create() and update() loop.
 *  - The Tiled map has tile layers (drawn) and an object layer of named "markers" (where things go).
 *  - Arcade physics gives the leader a small body at the feet that collides with solid tiles.
 *  - The camera follows the leader and stops at the map edges.
 *  - Jumping moves only the picture, not the physics body: the sprite goes up by the jump
 *    height and the body's offset goes down by the same amount, so the feet (the body) stay on
 *    the ground and a jump never lets anyone through a wall.
 *  - The map popout is a second camera on the same scene, zoomed out to show the whole map.
 *    Cameras can ignore objects: the main view ignores the map's markers, the map ignores the
 *    guide arrow.
 */
export class WorldScene extends Phaser.Scene {
  private quest!: Quest;
  private twins: Character[] = [];
  private leader = 0;
  private trail = new Trail(200);
  private lilly!: Character;
  private lillyFollowing = false;
  private stormy!: Character;
  private cubby!: Character;
  private npcs: Npc[] = [];
  private clues = new Map<ClueKey, Phaser.GameObjects.Sprite>();
  private markers = new Map<string, Phaser.Math.Vector2>();
  private guide!: Phaser.GameObjects.Graphics;
  private groundStreamer?: GroundStreamer;
  private herd?: Herd;
  private talking = false;
  private dialogueEndFrame = -1;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private jump = new Jump();
  private jumpHeight = 0;
  private shadow!: Phaser.GameObjects.Ellipse;
  /** Tile numbers (as the map stores them) a jump can clear: fences, hedges, bushes. */
  private lowTiles = new Set<number>();
  private mapCam?: Phaser.Cameras.Scene2D.Camera;
  private mapMarks!: Phaser.GameObjects.Graphics;
  /** The layers whose tiles block walking (used to land a map teleport on open ground). */
  private blockers: (Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer)[] = [];
  /** The spot picked on the map with one tap (a ring); a double tap goes there. */
  private mapPick?: Phaser.Math.Vector2;
  private teleporting = false;
  /** Yard gates: each has a sprite and a blocking body per tile while closed. */
  private gates: { gate: Gate; parts: { sprite: Phaser.GameObjects.Sprite; body: Phaser.Physics.Arcade.StaticBody }[] }[] = [];
  /** Closed gate tiles by "x,y", so a map teleport never lands in one. */
  private closedGateTiles = new Set<string>();

  constructor() {
    super('world');
  }

  create(): void {
    bus.emit('update-safe', false); // see services/update-gate.ts
    this.quest = new Quest();
    this.talking = false;
    this.lillyFollowing = false;
    this.npcs = [];
    this.clues.clear();
    this.markers.clear();
    this.leader = 0;
    this.jump = new Jump();
    this.jumpHeight = 0;
    this.mapCam = undefined;

    // ---- map
    const map = this.make.tilemap({ key: 'map' });
    const tiles = map.addTilesetImage('neighborhood', 'tiles')!;
    // the blocky ground layer decides where you can walk; smooth painted pictures stream in on top
    // of it around the camera (see GroundStreamer), and the decor layer (door steps, gates) above
    const ground = map.createLayer('ground', tiles, 0, 0)!.setVisible(true).setDepth(-3);
    const painted = paintedGround(map.properties);
    this.groundStreamer = painted ? new GroundStreamer(this, painted, 'assets/maps/', -2) : undefined;
    if (map.getLayer('decor')) map.createLayer('decor', tiles, 0, 0)!.setDepth(-1);
    const solid = map.createLayer('solid', tiles, 0, 0)!;
    const above = map.createLayer('above', tiles, 0, 0)!;
    const depth = overheadDepths(map.heightInPixels);
    above.setDepth(depth.above);
    ground.setCollisionByProperty({ collides: true });
    solid.setCollisionByProperty({ collides: true });
    this.blockers = [ground, solid];
    // a tile's number in the map is its place in the tile list plus the tileset's first id
    const firstGid = map.tilesets[0]?.firstgid ?? 1;
    this.lowTiles = new Set(tileNames.flatMap((name, i) => (LOW_TILES.has(name) ? [i + firstGid] : [])));
    this.mapPick = undefined;
    this.teleporting = false;
    this.herd = undefined;
    for (const o of map.getObjectLayer('markers')?.objects ?? []) {
      this.markers.set(o.name, new Phaser.Math.Vector2(o.x ?? 0, o.y ?? 0));
      if (o.type === 'area' && o.name === 'pasture') {
        // goats and horses graze in the fenced pasture by the dead end
        const count = (k: string): number => Number((o.properties as { name: string; value: unknown }[] | undefined)?.find((p) => p.name === k)?.value ?? 0);
        this.herd = new Herd(this, { x: o.x ?? 0, y: o.y ?? 0, width: o.width ?? 0, height: o.height ?? 0 }, count('goat'), count('horse'));
      }
    }
    const at = (name: string) => this.markers.get(name) ?? new Phaser.Math.Vector2(map.widthInPixels / 2, map.heightInPixels / 2);
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    // ---- twins: the leader has a physics body; the other twin follows the trail
    const spawn = at('spawn');
    this.twins = family.twins.map((t, i) => {
      const s = this.physics.add.sprite(spawn.x + (i ? -40 : 0), spawn.y + 16, t.sprite, 0).setOrigin(0.5, 1);
      const body = s.body as Phaser.Physics.Arcade.Body;
      body.setSize(32, 20).setOffset(16, 74).setCollideWorldBounds(true);
      return new Character(s, t.sprite, PERSON);
    });
    // the process callback lets a collision happen or not: in the air, low tiles don't block
    const blocks: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (_s, tile) =>
      !(this.jump.airborne && this.lowTiles.has((tile as Phaser.Tilemaps.Tile).index));
    for (const t of this.twins) {
      this.physics.add.collider(t.sprite, ground, undefined, blocks);
      this.physics.add.collider(t.sprite, solid, undefined, blocks);
    }
    this.trail.reset({ x: spawn.x, y: spawn.y + 16 }, { x: spawn.x, y: spawn.y - 60 });

    this.buildGates(map, ground);

    // ---- people
    for (const id of ['parent', 'parent2', 'friend1', 'friend2', 'friend3'] as const) {
      // older maps have no parent2 marker: stand Mom next to Dad
      const p = id === 'parent2' && !this.markers.has('parent2') ? at('parent').clone().add({ x: -56, y: 0 }) : at(id);
      const s = this.physics.add.staticSprite(p.x, p.y + 24, family[id].sprite, 0).setOrigin(0.5, 1);
      (s.body as Phaser.Physics.Arcade.StaticBody).setSize(40, 24).setOffset(12, 72);
      s.refreshBody();
      const bubble = this.add.text(p.x, p.y - 80, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);
      this.tweens.add({ targets: bubble, y: p.y - 92, duration: 400, yoyo: true, repeat: -1 });
      for (const t of this.twins) this.physics.add.collider(t.sprite, s);
      this.npcs.push({ id, ch: new Character(s, family[id].sprite, PERSON), bubble });
    }

    // ---- clues: shown (sparkling) only when it is their turn
    for (const key of Object.keys(CLUE_FRAME) as ClueKey[]) {
      const p = at(key);
      const s = this.add.sprite(p.x, p.y, 'items', CLUE_FRAME[key]).setVisible(false);
      this.tweens.add({ targets: s, scale: 1.15, duration: 500, yoyo: true, repeat: -1 });
      this.clues.set(key, s);
    }

    // ---- Lilly hides at her spot; Stormy waits nearby until the ball is found
    const ls = at('lilly_spot');
    this.lilly = new Character(this.add.sprite(ls.x, ls.y + 16, 'lilly', 12).setOrigin(0.5, 1).setVisible(false), 'lilly', DOG);
    const st = at('stormy');
    this.stormy = new Character(this.add.sprite(st.x, st.y + 16, 'stormy', 0).setOrigin(0.5, 1).setVisible(false), 'stormy', CAT);
    // Cubby, the other cat, naps near the front door the whole time (older maps: beside the door)
    const cb = this.markers.get('cubby') ?? at('home_door').clone().add({ x: 128, y: 64 });
    this.cubby = new Character(this.add.sprite(cb.x, cb.y + 16, 'cubby', 0).setOrigin(0.5, 1), 'cubby', CAT);
    this.cubby.sprite.anims.play('cubby-sit');

    this.guide = this.add.graphics().setDepth(depth.guide);
    this.shadow = this.add.ellipse(0, 0, 40, 12, 0x000000, 0.3).setVisible(false);
    this.mapMarks = this.add.graphics().setDepth(depth.mapMarks);

    // ---- camera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    cam.startFollow(this.twins[0].sprite, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    cam.fadeIn(400);
    cam.ignore(this.mapMarks);

    // ---- input
    const kb = this.input.keyboard;
    if (kb) {
      this.cursors = kb.createCursorKeys();
      this.keys = kb.addKeys('W,A,S,D') as Record<string, Phaser.Input.Keyboard.Key>;
      kb.addCapture('TAB,SPACE');
      // button-style keys use events, so a quick tap is never missed between frames
      const talk = () => {
        // the key press that closed a conversation must not open a new one
        if (!this.talking && this.game.loop.frame !== this.dialogueEndFrame) inputState.action = true;
      };
      for (const k of ['E', 'ENTER']) kb.on(`keydown-${k}`, talk);
      for (const k of ['Q', 'TAB']) kb.on(`keydown-${k}`, () => (inputState.swap = true));
      // Space (or J) jumps. In a conversation Space moves the dialogue on instead (HUD scene),
      // and the press that closes a conversation doesn't also jump.
      const jump = () => {
        if (!this.talking && this.game.loop.frame !== this.dialogueEndFrame) inputState.jump = true;
      };
      for (const k of ['SPACE', 'J']) kb.on(`keydown-${k}`, jump);
      kb.on('keydown-M', () => this.toggleMap());
      kb.on('keydown-ESC', () => this.mapCam && this.toggleMap());
    }

    // ---- events
    const onEnd = (knot: string) => this.afterDialogue(knot);
    const onSwap = () => this.swap();
    const onMap = () => this.toggleMap();
    const onResize = () => this.fitMapCamera();
    const onPick = (fx: number, fy: number, go: boolean) => this.pickOnMap(fx, fy, go);
    // the pause menu (drawn by the HUD): pausing stops this scene's update, physics, tweens and timers
    const onMenu = (open: boolean) => (open ? this.scene.pause() : this.scene.resume());
    const onRestart = () => this.scene.restart();
    const onTitle = () => this.scene.start('title');
    bus.on('menu-open', onMenu);
    bus.on('restart', onRestart);
    bus.on('go-title', onTitle);
    bus.on('dialogue-end', onEnd);
    bus.on('swap', onSwap);
    bus.on('map-toggle', onMap);
    bus.on('map-pick', onPick);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      bus.off('dialogue-end', onEnd);
      bus.off('swap', onSwap);
      bus.off('map-toggle', onMap);
      bus.off('map-pick', onPick);
      bus.off('menu-open', onMenu);
      bus.off('restart', onRestart);
      bus.off('go-title', onTitle);
      this.scale.off('resize', onResize);
      this.scene.stop('hud');
    });

    this.scene.launch('hud');
    this.refreshStage();
    // the story starts with the parent calling the twins
    this.time.delayedCall(600, () => this.talk('intro', this.npcs[0]));
  }

  // ------------------------------------------------------------------ loop
  update(t: number, dtMs: number): void {
    this.groundStreamer?.update(t);
    const lead = this.twins[this.leader];
    const body = lead.sprite.body as Phaser.Physics.Arcade.Body;

    let vx = 0;
    let vy = 0;
    if (this.mapCam) {
      // the map is open: everyone stands still until it closes
      consume('swap');
      consume('action');
      consume('jump');
      this.drawMapMarks();
    } else if (!this.talking) {
      const k = this.keys;
      const c = this.cursors;
      if (c?.left.isDown || k?.A.isDown) vx -= 1;
      if (c?.right.isDown || k?.D.isDown) vx += 1;
      if (c?.up.isDown || k?.W.isDown) vy -= 1;
      if (c?.down.isDown || k?.S.isDown) vy += 1;
      if (!vx && !vy) {
        vx = inputState.stickX;
        vy = inputState.stickY;
      }
      const len = Math.hypot(vx, vy);
      if (len > 1) {
        vx /= len;
        vy /= len;
      }
      if (consume('swap')) this.swap();
      if (consume('action')) this.tryInteract();
      if (consume('jump') && this.jump.start()) bus.emit('jumped');
    } else {
      consume('swap');
      consume('action');
      consume('jump');
    }
    if (this.jump.carrying && !this.mapCam && !this.talking) {
      // coming down on a fence: glide on the way the twin faces until clear of it
      const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[lead.dir];
      [vx, vy] = d;
    }
    body.setVelocity(vx * WALK_SPEED, vy * WALK_SPEED);
    lead.animate(vx, vy);
    const groundY = this.updateJump(dtMs);
    lead.sprite.setDepth(groundY);

    // followers walk the leader's trail (on the ground, so they don't copy the hop)
    this.trail.push({ x: lead.sprite.x, y: groundY }, 4);
    this.follow(this.twins[1 - this.leader], FOLLOW_GAP, dtMs);
    if (this.lillyFollowing) this.follow(this.lilly, FOLLOW_GAP * 2, dtMs);

    for (const n of this.npcs) n.ch.sprite.setDepth(n.ch.sprite.y);
    this.stormy.sprite.setDepth(this.stormy.sprite.y);
    this.cubby.sprite.setDepth(this.cubby.sprite.y);
    this.lilly.sprite.setDepth(this.lilly.sprite.y);
    this.herd?.update(dtMs);

    this.closeGatesBehind();
    if (!this.talking) this.checkProximity();
    if (this.quest.stage === 'find_lilly') this.leadStormy(dtMs);
    this.drawGuide();
  }

  private follow(ch: Character, gap: number, dtMs: number): void {
    const p = this.trail.at(gap);
    const s = ch.sprite;
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    // ease toward the trail point so a swap or reset does not jump
    const k = Math.min(1, dtMs / 60);
    s.x += dx * k;
    s.y += dy * k;
    if (s.body) (s.body as Phaser.Physics.Arcade.Body).reset(s.x, s.y);
    ch.animate(Math.abs(dx) > 1 ? dx : 0, Math.abs(dy) > 1 ? dy : 0);
    s.setDepth(s.y - 0.5);
  }

  // ------------------------------------------------------------------ interactions
  private near(x: number, y: number, r = REACH): boolean {
    // measured from the feet on the ground, so a jump never changes what is in reach
    const s = this.twins[this.leader].sprite;
    return Phaser.Math.Distance.Between(s.x, s.y + this.jumpHeight - 16, x, y) <= r;
  }

  /** Walk-over events: clues, finding Lilly, getting home. Also shows "!" over people in reach. */
  private checkProximity(): void {
    for (const [key, s] of this.clues) {
      if (s.visible && this.near(s.x, s.y, REACH - 16)) {
        s.setVisible(false);
        this.quest.handle({ type: 'picked', item: key });
        bus.emit('clue-collected', key);
        this.talk(key);
        return;
      }
    }
    if (this.quest.stage === 'find_lilly' && this.near(this.lilly.sprite.x, this.lilly.sprite.y - 24, REACH + 16)) {
      // Lilly bounds out of the bushes to the twins
      const lead = this.twins[this.leader].sprite;
      const l = this.lilly.sprite;
      const side = l.x <= lead.x ? -44 : 44;
      this.tweens.add({ targets: l, x: lead.x + side, y: lead.y + 4, duration: 350, ease: 'Quad.Out' });
      this.tweens.add({ targets: l, scaleY: 1.2, duration: 120, yoyo: true, repeat: 1 });
      l.anims.play('lilly-wag');
      this.cameras.main.shake(200, 0.004);
      this.talk('reunion');
      return;
    }
    const door = this.markers.get('home_door');
    if (this.quest.stage === 'go_home' && door && this.near(door.x, door.y, REACH)) {
      this.talk('home_end', this.npcs[0]);
      return;
    }
    for (const n of this.npcs) n.bubble.setVisible(this.near(n.ch.sprite.x, n.ch.sprite.y - 40, REACH + 24) || this.isTarget(n.id));
  }

  private isTarget(id: string): boolean {
    const target = this.quest.info.target;
    return (target === id || (target === 'parent' && id === 'parent2')) && this.quest.stage !== 'done';
  }

  private tryInteract(): void {
    let best: Npc | undefined;
    let bestD = Infinity;
    const s = this.twins[this.leader].sprite;
    for (const n of this.npcs) {
      const d = Phaser.Math.Distance.Between(s.x, s.y + this.jumpHeight, n.ch.sprite.x, n.ch.sprite.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best && bestD <= REACH + 24) {
      this.talk(best.id, best);
      return;
    }
    const g = gateInReach(this.gates.map((e) => e.gate), s.x, s.y + this.jumpHeight);
    if (g) {
      this.moveGate(g, !g.open);
      return;
    }
    if (this.stormy.sprite.visible && this.near(this.stormy.sprite.x, this.stormy.sprite.y - 16, REACH + 16)) this.talk('stormy');
    else if (this.near(this.cubby.sprite.x, this.cubby.sprite.y - 16, REACH + 16)) this.talk('cubby');
  }

  private talk(knot: string, npc?: Npc): void {
    if (this.talking) return;
    this.talking = true;
    if (this.mapCam) this.toggleMap(); // a conversation always closes the map
    const lead = this.twins[this.leader];
    if (npc) {
      npc.ch.faceToward(lead.sprite.x, lead.sprite.y);
      lead.faceToward(npc.ch.sprite.x, npc.ch.sprite.y);
    }
    (lead.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    lead.animate(0, 0);
    bus.emit('dialogue-start', knot, { ...nameVars(this.leader), stage: this.quest.stage });
  }

  private afterDialogue(knot: string): void {
    this.talking = false;
    this.dialogueEndFrame = this.game.loop.frame;
    const q = this.quest;
    if (knot === 'intro') q.handle({ type: 'talked', who: 'parent' });
    else if (knot === 'parent2') q.handle({ type: 'talked', who: 'parent' });
    else if (knot === 'friend1' || knot === 'friend2' || knot === 'friend3' || knot === 'parent') q.handle({ type: 'talked', who: knot });
    else if (knot === 'reunion') {
      q.handle({ type: 'found_lilly' });
      this.lillyFollowing = true;
      this.trail.reset({ x: this.twins[this.leader].sprite.x, y: this.twins[this.leader].sprite.y }, { x: this.lilly.sprite.x, y: this.lilly.sprite.y });
      this.stormy.sprite.anims.play('stormy-sit');
    } else if (knot === 'home_end') {
      q.handle({ type: 'reached', marker: 'home_door' });
      this.cameras.main.fadeOut(900);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('end'));
      return;
    }
    this.refreshStage();
  }

  /** Show what the current stage needs: sparkling clue, Stormy, Lilly. */
  private refreshStage(): void {
    const stage: Stage = this.quest.stage;
    for (const [key, s] of this.clues) s.setVisible(this.quest.canPick(key));
    if (stage === 'find_lilly' && !this.stormy.sprite.visible) {
      // Stormy pops out next to friend3 (Olivia, at the court), then leads the way to Lilly's bush (see leadStormy)
      const from = this.markers.get('friend3') ?? this.markers.get('clue_ball')!;
      this.stormy.sprite.setPosition(from.x + 56, from.y + 24).setVisible(true);
      this.lilly.sprite.setVisible(true).setFrame(12);
    }
    bus.emit('quest-updated', stage);
  }

  /** Stormy walks toward Lilly, but waits whenever the twins fall behind. */
  private leadStormy(dtMs: number): void {
    const cat = this.stormy.sprite;
    const spot = this.markers.get('stormy');
    if (!spot || this.talking) return;
    const lead = this.twins[this.leader].sprite;
    const toSpot = new Phaser.Math.Vector2(spot.x - cat.x, spot.y + 16 - cat.y);
    const close = Phaser.Math.Distance.Between(cat.x, cat.y, lead.x, lead.y) < 220;
    if (toSpot.length() > 2 && close) {
      toSpot.setLength(Math.min(toSpot.length(), (140 * dtMs) / 1000));
      cat.x += toSpot.x;
      cat.y += toSpot.y;
      this.stormy.animate(toSpot.x, 0);
    } else if (cat.anims.currentAnim?.key !== 'stormy-sit') {
      cat.anims.play('stormy-sit');
    }
  }

  // ------------------------------------------------------------------ jump
  /** Raises the leader's picture by the jump height and returns where the feet touch the ground. */
  private updateJump(dtMs: number): number {
    const s = this.twins[this.leader].sprite;
    const groundY = s.y + this.jumpHeight;
    if (this.talking && this.jump.airborne) this.landNow();
    const wasUp = this.jump.airborne;
    const h = this.jump.update(dtMs, this.underFeet((i) => this.lowTiles.has(i)));
    if (wasUp && !this.jump.airborne) this.landNow(); // touched down: back on the ground, and out of any fence
    if (h !== this.jumpHeight) {
      // lift the picture and push the body's offset down by the same amount: the body (the
      // feet, which is what collides) stays exactly where it was
      s.y -= h - this.jumpHeight;
      (s.body as Phaser.Physics.Arcade.Body).setOffset(16, 74 + h);
      this.cameras.main.setFollowOffset(0, -h);
      this.jumpHeight = h;
    }
    this.shadow.setVisible(h > 0);
    if (h > 0) {
      const k = 1 - (0.4 * h) / this.jump.peak;
      this.shadow.setPosition(s.x, groundY - 4).setScale(k).setDepth(groundY - 1);
    }
    return groundY;
  }

  /** Is any tile under the leader's feet (the physics body, shrunk by a pixel) one that collides and passes the test? */
  private underFeet(test: (index: number) => boolean): boolean {
    const b = this.twins[this.leader].sprite.body as Phaser.Physics.Arcade.Body;
    const x0 = Math.floor((b.x + 1) / TILE), x1 = Math.floor((b.right - 1) / TILE);
    const y0 = Math.floor((b.y + 1) / TILE), y1 = Math.floor((b.bottom - 1) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        for (const l of this.blockers) {
          const t = l.getTileAt(tx, ty);
          if (t?.collides && test(t.index)) return true;
        }
      }
    }
    return false;
  }

  /**
   * A jump that comes down inside a fence (it ran out of glide against a wall, or a conversation
   * or a swap cut it short) puts the twin on the nearest open spot instead.
   */
  private unstick(): void {
    if (!this.underFeet(() => true)) return;
    const s = this.twins[this.leader].sprite;
    const b = s.body as Phaser.Physics.Arcade.Body;
    const open = nearestOpenTile(Math.floor(b.center.x / TILE), Math.floor(b.center.y / TILE), (x, y) => this.blockedTile(x, y));
    if (!open) return;
    b.reset(open.x * TILE + TILE / 2, open.y * TILE + TILE - 4);
  }

  /** Puts the current leader back on the ground at once (before a swap). */
  private landNow(): void {
    const wasUp = this.jump.airborne || this.jumpHeight > 0;
    this.jump.land();
    const s = this.twins[this.leader].sprite;
    const body = s.body as Phaser.Physics.Arcade.Body;
    if (this.jumpHeight) {
      s.y += this.jumpHeight;
      body.setOffset(16, 74);
    }
    this.jumpHeight = 0;
    this.cameras.main.setFollowOffset(0, 0);
    this.shadow.setVisible(false);
    if (wasUp) this.unstick();
  }

  // ------------------------------------------------------------------ map popout
  /** Opens or closes the map. It doesn't open during a conversation. */
  private toggleMap(): void {
    if (this.mapCam) {
      this.cameras.remove(this.mapCam);
      this.mapCam = undefined;
      this.mapPick = undefined;
      this.mapMarks.clear();
      bus.emit('map-changed', false);
      return;
    }
    if (this.talking || this.quest.stage === 'done') return;
    const cam = this.cameras.add(0, 0, 1, 1).setBackgroundColor('#1d1b2e').setRoundPixels(true);
    cam.ignore([this.guide, ...this.npcs.map((n) => n.bubble)]);
    this.mapCam = cam;
    this.fitMapCamera();
    this.drawMapMarks();
  }

  private fitMapCamera(): void {
    const cam = this.mapCam;
    if (!cam) return;
    const b = this.physics.world.bounds;
    // fitMap works in the HUD's logical points; the world camera works in canvas pixels
    const v = fitMap(b.width, b.height, this.scale.width / UI_ZOOM, this.scale.height / UI_ZOOM);
    const z = UI_ZOOM;
    cam.setViewport(v.x * z, v.y * z, v.width * z, v.height * z).setZoom(v.zoom * z).centerOn(b.width / 2, b.height / 2);
    bus.emit('map-changed', true, v);
  }

  /** "You are here" and the next goal, drawn big enough to see when zoomed out. */
  private drawMapMarks(): void {
    const cam = this.mapCam;
    if (!cam) return;
    const g = this.mapMarks;
    const u = UI_ZOOM / cam.zoom; // one HUD point, in world pixels
    const pulse = 1 + 0.25 * Math.sin(this.time.now / 160);
    g.clear();
    const home = this.markers.get('home_door');
    if (home) {
      g.fillStyle(0x3f7ac8, 1).lineStyle(2 * u, 0xffffff, 1);
      g.fillRect(home.x - 6 * u, home.y - 6 * u, 12 * u, 12 * u).strokeRect(home.x - 6 * u, home.y - 6 * u, 12 * u, 12 * u);
    }
    const target = this.targetPoint();
    if (target && this.quest.stage !== 'done') {
      g.fillStyle(0xffd166, 1).lineStyle(2 * u, 0x1d1b2e, 1);
      g.fillCircle(target.x, target.y, 8 * u * pulse).strokeCircle(target.x, target.y, 8 * u * pulse);
    }
    const s = this.twins[this.leader].sprite;
    g.fillStyle(0xff6b6b, 1).lineStyle(2 * u, 0xffffff, 1);
    g.fillCircle(s.x, s.y - 16, 7 * u).strokeCircle(s.x, s.y - 16, 7 * u);
    const pick = this.mapPick;
    if (pick) {
      // the picked spot: a green ring that pulses, waiting for the second tap
      g.lineStyle(3 * u, 0x1d1b2e, 1).strokeCircle(pick.x, pick.y, 10 * u * pulse);
      g.lineStyle(2 * u, 0x7ee0a1, 1).strokeCircle(pick.x, pick.y, 10 * u * pulse);
      g.fillStyle(0x7ee0a1, 1).fillCircle(pick.x, pick.y, 2.5 * u);
    }
  }

  // ------------------------------------------------------------------ gates
  /**
   * The map stores gates as walkable ground tiles. Here each one becomes a sprite that can swing
   * open (the tile's own picture is taken off the map) and, while closed, a static physics body
   * that blocks like the fence around it.
   */
  private buildGates(map: Phaser.Tilemaps.Tilemap, ground: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer): void {
    this.gates = [];
    this.closedGateTiles.clear();
    const firstGid = map.tilesets[0]?.firstgid ?? 1;
    const gid = (name: string) => tileNames.indexOf(name) + firstGid;
    const across = gid('gate');
    const side = gid('gate_v');
    const grass = gid('grass');
    const decor = map.getLayer('decor') ? map.getLayer('decor')!.tilemapLayer : undefined;
    const cells: GateCell[] = [];
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const i = ground.getTileAt(x, y)?.index;
        if (i !== across && i !== side) continue;
        cells.push({ x, y, side: i === side });
        ground.putTileAt(grass, x, y); // the gate sprite draws it now
        decor?.removeTileAt(x, y);
      }
    }
    for (const gate of groupGates(cells, TILE)) {
      const parts = gate.cells.map((c, k) => {
        const key = c.side ? 'gate_side' : 'gate';
        const sprite = this.add.sprite(c.x * TILE + TILE / 2, (c.y + 1) * TILE, key, 0).setOrigin(0.5, 1);
        // a double gate opens from both outer posts: the right-hand half is the left one mirrored
        if (!c.side && gate.cells.length > 1 && k === gate.cells.length - 1) sprite.setFlipX(true);
        const zone = this.add.zone(c.x * TILE + TILE / 2, c.y * TILE + TILE / 2, TILE, TILE);
        this.physics.add.existing(zone, true);
        for (const t of this.twins) this.physics.add.collider(t.sprite, zone);
        this.closedGateTiles.add(`${c.x},${c.y}`);
        return { sprite, body: zone.body as Phaser.Physics.Arcade.StaticBody };
      });
      this.gates.push({ gate, parts });
    }
  }

  /** Swings a gate open or shut (with its creak) and turns its blocking bodies off or on. */
  private moveGate(gate: Gate, open: boolean): void {
    const twins = this.twins.map((t) => ({ x: t.sprite.x, y: t.sprite.y + (t === this.twins[this.leader] ? this.jumpHeight : 0) }));
    if (gate.open === open || (!open && !canClose(gate, twins, TILE))) return;
    gate.open = open;
    const entry = this.gates.find((e) => e.gate === gate)!;
    for (const [k, p] of entry.parts.entries()) {
      p.sprite.play(`${gate.cells[k]!.side ? 'gate_side' : 'gate'}-${open ? 'open' : 'close'}`);
      p.body.enable = !open;
      const key = `${gate.cells[k]!.x},${gate.cells[k]!.y}`;
      if (open) this.closedGateTiles.delete(key);
      else this.closedGateTiles.add(key);
    }
    bus.emit('gate-moved', open);
  }

  /** An open gate swings shut once both twins have walked well away from it. */
  private closeGatesBehind(): void {
    const twins = this.twins.map((t) => ({ x: t.sprite.x, y: t.sprite.y + (t === this.twins[this.leader] ? this.jumpHeight : 0) }));
    for (const { gate } of this.gates) if (shouldClose(gate, twins, TILE)) this.moveGate(gate, false);
  }

  // ------------------------------------------------------------------ map teleport
  /** Is this tile a wall, a house, water or off the map? */
  private blockedTile(tx: number, ty: number): boolean {
    const layer = this.blockers[0];
    if (!layer || tx < 0 || ty < 0 || tx >= layer.layer.width || ty >= layer.layer.height) return true;
    return this.closedGateTiles.has(`${tx},${ty}`) || this.blockers.some((l) => l.getTileAt(tx, ty)?.collides ?? false);
  }

  /**
   * One tap on the map (fx, fy: 0..1 across it) rings the nearest open spot; a double tap sends the
   * twins there with a quick fade. See src/services/teleport.ts for the double-tap rule.
   */
  private pickOnMap(fx: number, fy: number, go: boolean): void {
    if (!this.mapCam || this.teleporting) return;
    const b = this.physics.world.bounds;
    const tx = Math.floor((fx * b.width) / TILE);
    const ty = Math.floor((fy * b.height) / TILE);
    const open = nearestOpenTile(tx, ty, (x, y) => this.blockedTile(x, y));
    if (!open) return;
    // stand in the middle of the tile, feet near its bottom (the body is at the feet)
    this.mapPick = new Phaser.Math.Vector2(open.x * TILE + TILE / 2, open.y * TILE + TILE - 4);
    this.drawMapMarks();
    if (go) this.teleportTo(this.mapPick.clone());
  }

  private teleportTo(p: Phaser.Math.Vector2): void {
    this.teleporting = true;
    const cam = this.cameras.main;
    this.time.delayedCall(250, () => {
      if (this.mapCam) this.toggleMap();
      cam.fadeOut(150, 0, 0, 0);
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        this.landNow();
        const s = this.twins[this.leader].sprite;
        (s.body as Phaser.Physics.Arcade.Body).reset(p.x, p.y);
        this.trail.reset({ x: p.x, y: p.y });
        // followers arrive too, while the screen is black, instead of walking over from where they were
        const other = this.twins[1 - this.leader].sprite;
        const tp = this.trail.at(FOLLOW_GAP);
        if (other.body) (other.body as Phaser.Physics.Arcade.Body).reset(tp.x, tp.y);
        else other.setPosition(tp.x, tp.y);
        if (this.lillyFollowing) {
          const lp = this.trail.at(FOLLOW_GAP * 2);
          this.lilly.sprite.setPosition(lp.x, lp.y);
        }
        cam.centerOn(p.x, p.y);
        cam.fadeIn(250);
        this.teleporting = false;
        bus.emit('teleported');
      });
    });
  }

  private swap(): void {
    if (this.talking) return;
    this.landNow();
    const old = this.twins[this.leader];
    this.leader = 1 - this.leader;
    const now = this.twins[this.leader];
    // the new leader steps in where the old one stood, so swapping never puts anyone in a wall
    const ox = old.sprite.x;
    const oy = old.sprite.y;
    (old.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
    now.sprite.setPosition(ox, oy);
    (now.sprite.body as Phaser.Physics.Arcade.Body).reset(ox, oy);
    now.face(old.dir);
    this.cameras.main.startFollow(now.sprite, true, 0.15, 0.15);
    bus.emit('quest-updated', this.quest.stage);
    bus.emit('leader-changed', this.leader);
  }

  /** A little arrow next to the leader that points at the next goal (hint for young players). */
  private drawGuide(): void {
    const g = this.guide;
    g.clear();
    if (this.talking || this.quest.stage === 'done') return;
    const target = this.targetPoint();
    if (!target) return;
    const s = this.twins[this.leader].sprite;
    const cx = s.x;
    const cy = s.y - 48;
    const d = Phaser.Math.Distance.Between(cx, cy, target.x, target.y);
    if (d < TILE * 2.5) return;
    const a = Math.atan2(target.y - cy, target.x - cx);
    const bob = Math.sin(this.time.now / 180) * 6;
    const r = 68 + bob;
    const tip = { x: cx + Math.cos(a) * (r + 20), y: cy + Math.sin(a) * (r + 20) };
    const l = { x: cx + Math.cos(a + 0.35) * r, y: cy + Math.sin(a + 0.35) * r };
    const rr = { x: cx + Math.cos(a - 0.35) * r, y: cy + Math.sin(a - 0.35) * r };
    g.fillStyle(0x000000, 0.35).fillTriangle(tip.x + 2, tip.y + 4, l.x + 2, l.y + 4, rr.x + 2, rr.y + 4);
    g.fillStyle(0xffd166, 1).fillTriangle(tip.x, tip.y, l.x, l.y, rr.x, rr.y);
    g.lineStyle(4, 0x1d1b2e, 1).strokeTriangle(tip.x, tip.y, l.x, l.y, rr.x, rr.y);
  }

  private targetPoint(): Phaser.Math.Vector2 | undefined {
    if (this.quest.stage === 'find_lilly') return new Phaser.Math.Vector2(this.lilly.sprite.x, this.lilly.sprite.y - 24);
    return this.markers.get(this.quest.info.target);
  }

  /** Used by the Playwright smoke test: jump the leader to a marker. */
  debugWarp(marker: string): void {
    const p = this.markers.get(marker);
    if (!p) return;
    const s = this.twins[this.leader].sprite;
    (s.body as Phaser.Physics.Arcade.Body).reset(p.x, p.y + 40);
    this.trail.reset({ x: p.x, y: p.y + 40 });
  }

  get stage(): Stage {
    return this.quest.stage;
  }
}
