import * as Phaser from 'phaser';
import { paintedGround } from '../services/painted-ground';
import { GroundStreamer } from '../objects/ground-streamer';
import { FOLLOW_GAP, REACH, TILE, UI_ZOOM, WALK_SPEED } from '../config';
import { CAT, Character, DOG, PERSON } from '../objects/character';
import { Trail } from '../objects/trail';
import { Herd } from '../objects/herd';
import { Neighbors } from '../objects/neighbors';
import { Cars, streetMap } from '../objects/cars';
import { TRAFFIC_KEY } from '../services/traffic';
import { OutdoorSounds } from '../objects/outdoor-sounds';
import { startTiles, type PathMap } from '../services/strollers';
import { bus } from '../services/event-bus';
import { family, nameVars } from '../services/family';
import { leash, playerCount, type PlayerCount, type PlayerInput } from '../services/players';
import { Controls } from '../objects/controls';
import { CLUE_SLOTS, INTRO_QUEST, Quest, STAGES, isRoute, type ClueSlot, type Stage } from '../services/quest';
import {
  HOME_PET, KEY_QUEST, SIDE_QUESTS, SNOW_QUEST, allQuests, cubbyKnot, giverNames, isUnlocked, loadUnlockAll, parent2InviteKnot, parentGolfKnot, questItems, questKnot, setUnlockAll, sideQuest, snowTalkDue, stickerBookOpen, stormyKnot, unlockAllOn, unlockName, type Minigame,
} from '../services/quests';
import { HintClock, hintTopic } from '../services/hints';
import type { QuestChange } from '../services/quest-log';
import type { QuestLine } from '../services/menu';
import { itemKey, makeQuestItemTextures } from '../objects/quest-items';
import { clearSave, takeResume, writeSave, type SaveData } from '../services/save';
import { settings } from '../services/settings';
import { STICKERS, gameSticker, loadStickers, stickerBook, stickersForQuests, stickersForTalk } from '../services/stickers';
import { lookOn, setAllLooks } from '../services/looks';
import { SNOWY_TILES, Snowfall, grassPatch, snowyTiles } from '../objects/snow';
import { HolidayLights } from '../objects/holiday-lights';
import { isNight, passTime, setClock } from '../services/daylight';
import { flashlightOn, resetFlashlights, switchFlashlight } from '../services/flashlight';
import { YARD_TREE, makeYardTree } from '../objects/cat-tree-pictures';
import { SmallTalk, smallTalkFits, speakerOf, worldVars, type Chat } from '../services/small-talk';
import { Night } from '../objects/night';
import { storage } from '../services/storage';
import { BIRD_SPOT, HOME_SPOTS, PETS, PET_IDS, goalFor, propTiles, scenario, spotTile, type PetId, type Scenario, type Spot, type TilePos } from '../services/scenarios';
import { corners, findPath, nearestSpot, reachable, type Grid } from '../services/grid';
import { FollowHop } from '../services/follow-hop';
import { JUMP_HEIGHT, Jump, LOW_TILES } from '../services/jump';
import { canClose, gateInReach, groupGates, shouldClose, type Gate, type GateCell } from '../services/gates';
import tileNames from '../../tools/art/tile_names.json';
import { nearestOpenTile } from '../services/teleport';
import { fitMap } from '../services/map-view';
import { overheadDepths } from '../services/depth';
import { courtArea, onCourt, type CourtArea } from '../services/hoops';
import { RINGS, TARGET_REACH, atTarget } from '../services/archery';
import { HORSE_REACH, inPasture } from '../services/horse-ride';
import { isChaseRole } from '../services/bird-chase';
import { FISHING_REACH, FISHING_SPOT } from '../services/fishing';
import { FISHING_SIGN, SIGN_H, SIGN_W, fishKey, makeFishTextures } from '../objects/silly-fish';
import { inPlayground } from '../services/lava';
import { FORT_REACH, FORT_SPOT } from '../services/snowball';
import { FORT_FOOT, FORT_H, FORT_W, SNOW_FORT, makeSnowTextures } from '../objects/snow-fort';
import { DECK_REACH, DECK_SPOT, findSubjects, type FlightMap, type Subject } from '../services/drone';
import { DECK, DRONE, makeDroneTextures } from '../objects/drone';
import { PARTY_REACH, PARTY_REST_MS, partyOpen, preview, questsToSave, type PartyDef } from '../services/party';
import { PARTIES, setParty } from '../services/parties';
import { partyPiece } from '../objects/party-piece';
import { BIRD_SIT, makeBluebirdTextures } from '../objects/bluebird';
import { BOUNCE_HEIGHTS, Bounce, MAX_LEVEL, matAt, onMat, type Mat } from '../services/trampoline';
import { fenceDepth, fenceShape, isFaceOn, isThin, LIBRARY_BOX, LIBRARY_POST, mergeBoxes, overlaps, type Box } from '../services/fences';
import { PARENT_BIKE_COLORS, PARENT_RIDE_SPEED, PARENT_SCENES, RideLeader, canInvite, findRoundabouts, rideAbandoned, rideRoute } from '../services/family-ride';
import { BIKE_COLORS, BIKE_REACH, Bikes, RIDE_LIFT, bikeKey, bikeView, parkingTiles, speedFor } from '../services/bikes';
import { BIKE_H, makeBikeTextures } from '../objects/bike';

/** How far ahead of the twins the guiding pet may get before it stops and waits (pixels). */
const GUIDE_WAIT = 260;
/** The guiding pet's walking speed (pixels per second), a little slower than the twins. */
const GUIDE_SPEED = 230;
/** How close (px, from a twin's feet) to the foot of the library box to open it. */
const LIBRARY_REACH = REACH + 16;
/** How often the game autosaves while playing (it also saves at every story step, the menu and app switches). */
const AUTOSAVE_MS = 10_000;

/** How long a twin walks against the front door before it opens, so brushing past it doesn't take her in. */
const DOOR_PUSH_MS = 180;

/** The minigame each "open" event starts. */
const GAME_OF = {
  'hoops-open': 'hoops', 'archery-open': 'archery', 'horse-ride-open': 'horses', 'golf-open': 'golf', 'bird-chase-open': 'bird',
  'fishing-open': 'fishing', 'lava-open': 'lava', 'drone-open': 'drone', 'pancakes-open': 'pancakes', 'snowball-open': 'snowball', 'garden-open': 'garden', 'cat-tree-open': 'cattree',
  'topgolf-open': 'topgolf',
} as const satisfies Record<string, Minigame>;

type LayerOf = Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer;

interface Npc {
  id: 'parent' | 'parent2' | 'friend1' | 'friend2' | 'friend3';
  ch: Character;
  bubble: Phaser.GameObjects.Text;
}

/**
 * The neighborhood: tilemap, the twins, parents, friends, clues and the three pets. Which pet is
 * lost, where the clues lie and who leads the way come from the scenario (services/scenarios.ts).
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
  /** Quest items lying in the world (a lost basketball, the arrows...), by item id, with their quest. */
  /** The old key the lost pet brings home, and the "!" over the pet. */
  private keySprite?: Phaser.GameObjects.Image;
  private keyHint?: Phaser.GameObjects.Text;
  private keyPatch?: Phaser.GameObjects.Image;
  private questItemSprites = new Map<string, { quest: string; sprite: Phaser.GameObjects.Image }>();
  /** The person being talked to, so a side quest's "talk to" step knows who it was. */
  private talkingTo?: string;
  /** The saved game this run picked up, if any (read once, in create). */
  private resume: SaveData | null = null;
  private twins: Character[] = [];
  private leader = 0;
  private trail = new Trail(200);
  private scenario!: Scenario;
  private pets = {} as Record<PetId, Character>;
  /** The lost pet follows the twins home once found. */
  private petFollowing = false;
  /** Corners of the guiding pet's walk to the hiding place, and the next one it heads for. */
  private guidePath: Phaser.Math.Vector2[] = [];
  private guideStep = 0;
  private npcs: Npc[] = [];
  /** While Mom and Dad stand next to the twins to start the snowball fight: each with their place at home. */
  private visiting?: { n: Npc; home: { x: number; y: number } }[];
  private clues = new Map<ClueSlot, Phaser.GameObjects.Sprite>();
  private markers = new Map<string, Phaser.Math.Vector2>();
  /** The scenario's places in world pixels: clue1-3, hide, guide_from, guide_to. */
  private spots = new Map<string, Phaser.Math.Vector2>();
  private guide!: Phaser.GameObjects.Graphics;
  private groundStreamer?: GroundStreamer;
  /** The seasonal looks (services/looks.ts): what is on now, falling snow, and the lights and decorations. */
  private looks = { snow: false, lights: false };
  private tileset!: Phaser.Tilemaps.Tileset;
  private fencePictures: Phaser.GameObjects.Image[] = [];
  private snowfall?: Snowfall;
  private holiday!: HolidayLights;
  private night!: Night;
  /** Is it dark out? People talk about it, and about the snow and the lights (services/small-talk.ts). */
  private dark = false;
  private smallTalk = new SmallTalk();
  /** The bare patches in the snow under clues and lost things: each shows while what lies on it does. */
  private patches: { of: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image; patch: Phaser.GameObjects.Image }[] = [];
  private herd?: Herd;
  /** Neighbors who walk the sidewalks (a jogger, the mail carrier, a dog walker). */
  private neighbors?: Neighbors;
  /** Cars that drive by on the streets (services/traffic.ts). */
  private cars?: Cars;
  /** Footsteps and the creek (it only tells the audio director about them). */
  private outdoors?: OutdoorSounds;
  private talking = false;
  /** The twins are inside the house (scenes/house.ts), and this scene sleeps. */
  private indoors = false;
  /** The arrow over our front door while a twin could walk in, and how long she has pushed against it (ms). */
  private doorHint?: Phaser.GameObjects.Text;
  private pushing = 0;
  private dialogueEndFrame = -1;
  /** One or two players (chosen on the title screen). With two, each steers one twin. */
  private players: PlayerCount = 1;
  /** Keys, controllers and touch, as what each player does. */
  private controls!: Controls;
  /** What the HUD's flashlight button was last told (dark, on), so it hears of changes only. */
  private lightTold = '';
  /** With two players the camera follows a point halfway between the twins. */
  private camTarget?: Phaser.GameObjects.Zone;
  /** Each twin's hop: the jump, how high it is now, and its shadow on the ground. */
  private jumps = [new Jump(), new Jump()];
  /** Each twin's bouncing on the trampoline (see services/trampoline.ts). */
  private bounces = [new Bounce(), new Bounce()];
  /** The trampoline's springy mat (world pixels), if the map has one. */
  private trampoline?: Mat;
  /** Whether the trampoline's tune is on: from the first big bounce until nobody is bouncing. */
  private bouncing = false;
  private heights = [0, 0];
  /** With one player: how the twin behind follows, hopping over what the leader jumped. The pet on its way home does the same. */
  private twinHop = new FollowHop();
  private petHop = new FollowHop();
  private petShadow!: Phaser.GameObjects.Ellipse;
  private shadows: Phaser.GameObjects.Ellipse[] = [];
  /** Tile numbers (as the map stores them) a jump can clear: fences, hedges, bushes. */
  private lowTiles = new Set<number>();
  private mapCam?: Phaser.Cameras.Scene2D.Camera;
  private mapMarks!: Phaser.GameObjects.Graphics;
  /** The layers whose tiles block walking (used to land a map teleport on open ground). */
  private blockers: (Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer)[] = [];
  /** The spot picked on the map with one tap (a ring); a double tap goes there. */
  private mapPick?: Phaser.Math.Vector2;
  private teleporting = false;
  /** The foot of the little free-library box (world pixels), if the map has one, and its "!" hint. */
  private library?: Phaser.Math.Vector2;
  private libraryHint?: Phaser.GameObjects.Text;
  /** The basketball court (in tiles), if the map has one, and the "!" over its hoop. */
  private court?: CourtArea;
  private courtHint?: Phaser.GameObjects.Text;
  /** The foot of the archery target's stand in the big field (world pixels), if the map has one, and its "!". */
  private archeryTarget?: Phaser.Math.Vector2;
  private archeryHint?: Phaser.GameObjects.Text;
  /** The foot of the fishing sign by the creek (world pixels), if the map has a creek, and its "!". */
  private fishingSign?: Phaser.Math.Vector2;
  private fishingHint?: Phaser.GameObjects.Text;
  /** The "!" over a horse when a twin inside the pasture is close enough to saddle up. */
  private rideHint?: Phaser.GameObjects.Text;
  /** The little blue bird that visits Cubby at home, and the "!" over Cubby once the bird chase is open. */
  private bluebird?: Phaser.GameObjects.Image;
  private chaseHint?: Phaser.GameObjects.Text;
  /** Stormy's cat tree in the front yard, and the "!" over Stormy, once her game is open. */
  private yardTree?: Phaser.GameObjects.Image;
  private treeHint?: Phaser.GameObjects.Text;
  /** The snow fort, there only while the snow is on, and its "!". */
  private fort?: Phaser.Types.Physics.Arcade.ImageWithStaticBody;
  private fortHint?: Phaser.GameObjects.Text;
  /** The playground's box on the map, and the "!" over its slide once floor-is-lava is open. */
  private playground?: Phaser.Geom.Rectangle;
  private slide?: Phaser.Math.Vector2;
  private lavaHint?: Phaser.GameObjects.Text;
  /** The middle of the back deck (world pixels), the drone waiting on it, its "!", and what it can photograph. */
  private deck?: Phaser.Math.Vector2;
  private drone?: Phaser.GameObjects.Image;
  private droneHint?: Phaser.GameObjects.Text;
  private droneSubjects: Subject[] = [];
  /** Each party ending's place, and once it can be found, what stands there (the birthday table, the Christmas tree; its foot) and its "!". */
  private parties: { party: PartyDef; at: Phaser.Math.Vector2; piece?: Phaser.Physics.Arcade.Sprite; hint?: Phaser.GameObjects.Text; walls?: Phaser.Physics.Arcade.Collider[] }[] = [];
  /** False for a moment after the world starts, so a press left over from the end of the party doesn't start it again. */
  private partyReady = false;
  /** Yard gates: each has a sprite and a blocking body per tile while closed. */
  private gates: { gate: Gate; parts: { sprite: Phaser.GameObjects.Sprite; body: Phaser.Physics.Arcade.StaticBody }[] }[] = [];
  /** Closed gate tiles by "x,y", so a map teleport never lands in one. */
  private closedGateTiles = new Set<string>();
  /** Tile numbers of fences and gates: they block only along their foot (services/fences.ts), not the whole tile. */
  private fenceTiles = new Set<number>();
  private solidMap?: Phaser.Tilemaps.Tilemap;
  /** Who rides which bike (services/bikes.ts), each bike's sprite, and the "!" over a parked bike in reach. */
  private bikes = new Bikes();
  private bikeSprites: Phaser.GameObjects.Sprite[] = [];
  private bikeHints: Phaser.GameObjects.Text[] = [];
  /** The family bike ride while it is on: Dad leads (RideLeader), Mom rides on his trail; their bikes and where they stand at home. */
  private ride?: { dad: RideLeader; momTrail: Trail; bikes: Phaser.GameObjects.Sprite[]; homes: Phaser.Math.Vector2[] };
  /** Whether the twins already asked Mom and Dad for a ride since they last got on their bikes. */
  private askedForRide = false;
  /** The twins just brought Mom everything for pancakes, so her next talk is that game, before she offers another quest. */
  private pancakesNext = false;
  /** Notices when the twins are stuck (services/hints.ts). */
  private hintClock = new HintClock();

  constructor() {
    super('world');
  }

  create(): void {
    bus.emit('update-safe', false); // see services/update-gate.ts
    this.resume = takeResume();
    if (!this.resume) {
      // a new adventure (started over, or another pet picked on the title screen) opens in the afternoon, without
      // the snow and the lights: they are the surprise after the Christmas party
      setAllLooks(storage(), false);
      setClock();
      resetFlashlights();
    }
    this.scenario = scenario();
    const route = this.resume?.quests[INTRO_QUEST]?.route;
    this.quest = new Quest(this.resume?.quests ?? {}, [...allQuests(this.scenario, isRoute(route) ? route : undefined), ...PARTIES.filter(partyOpen).map((p) => p.quest)]);
    this.quest.log.follow(this.resume?.tracked);
    loadStickers(storage()).earn(this.questStickers());
    setUnlockAll(loadUnlockAll(storage()));
    this.questItemSprites.clear();
    this.talkingTo = undefined;
    this.hintClock = new HintClock();
    this.talking = false;
    this.indoors = false;
    this.pushing = 0;
    this.petFollowing = false;
    this.guidePath = [];
    this.guideStep = 0;
    this.spots.clear();
    this.npcs = [];
    this.visiting = undefined;
    this.clues.clear();
    this.markers.clear();
    this.leader = 0;
    this.players = playerCount();
    this.lightTold = '';
    this.jumps = [new Jump(), new Jump()];
    this.bounces = [new Bounce(), new Bounce()];
    this.trampoline = undefined;
    this.bouncing = false;
    this.heights = [0, 0];
    this.twinHop = new FollowHop();
    this.petHop = new FollowHop();
    this.camTarget = undefined;
    this.mapCam = undefined;
    this.library = undefined;
    this.libraryHint = undefined;
    this.court = undefined;
    this.courtHint = undefined;
    this.archeryTarget = undefined;
    this.archeryHint = undefined;
    this.fishingSign = undefined;
    this.fishingHint = undefined;
    this.fort = undefined;
    this.fortHint = undefined;
    this.bikes = new Bikes();
    this.ride = undefined;
    this.askedForRide = false;
    this.bikeSprites = [];
    this.bikeHints = [];
    this.looks = { snow: false, lights: false };
    this.smallTalk = new SmallTalk();
    this.fencePictures = [];
    this.snowfall = undefined;
    this.patches = [];

    // ---- map
    const map = this.make.tilemap({ key: 'map' });
    const tiles = map.addTilesetImage('neighborhood', 'tiles')!;
    this.tileset = tiles;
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
    this.outdoors = new OutdoorSounds(ground, firstGid);
    this.lowTiles = new Set(tileNames.flatMap((name, i) => (LOW_TILES.has(name) ? [i + firstGid] : [])));
    this.mapPick = undefined;
    this.teleporting = false;
    this.herd = undefined;
    this.playground = undefined;
    this.slide = undefined;
    this.lavaHint = undefined;
    this.deck = undefined;
    this.drone = undefined;
    this.droneHint = undefined;
    this.droneSubjects = [];
    this.parties = [];
    this.partyReady = false;
    this.time.delayedCall(PARTY_REST_MS, () => (this.partyReady = true));
    this.neighbors = undefined;
    this.cars = undefined;
    for (const o of map.getObjectLayer('markers')?.objects ?? []) {
      this.markers.set(o.name, new Phaser.Math.Vector2(o.x ?? 0, o.y ?? 0));
      if (o.type === 'area' && o.name === 'playground') this.playground = new Phaser.Geom.Rectangle(o.x, o.y, o.width, o.height);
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
    // fences don't block as whole tiles: buildFences gives them thin bodies along their foot
    const blocks: Phaser.Types.Physics.Arcade.ArcadePhysicsCallback = (_s, tile) => {
      const index = (tile as Phaser.Tilemaps.Tile).index;
      return !this.fenceTiles.has(index) && !(this.airborne(_s) && this.lowTiles.has(index));
    };
    for (const t of this.twins) {
      this.physics.add.collider(t.sprite, ground, undefined, blocks);
      this.physics.add.collider(t.sprite, solid, undefined, blocks);
    }
    this.buildFences(map, tiles, solid, above);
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

    // ---- the scenario's places, moved onto open ground the twins can walk to
    const place = this.placeSpots(map, [ground, solid, above], spawn);
    const sc = this.scenario;
    sc.clues.forEach((c, i) => this.spots.set(CLUE_SLOTS[i]!, place(c.spot, true)));
    this.spots.set('hide', place(sc.hide, false));
    if (sc.guide) {
      this.spots.set('guide_from', place(sc.guide.from, false));
      this.spots.set('guide_to', place(sc.guide.to, false));
    }

    // a "!" over the library box when a twin is close enough to open it
    if (this.library) {
      const { x, y } = this.library;
      this.libraryHint = this.add.text(x, y - 150, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);
      this.tweens.add({ targets: this.libraryHint, y: y - 162, duration: 400, yoyo: true, repeat: -1 });
    }
    // and a "!" over the basketball hoop when a twin is on the court
    const court = this.court as CourtArea | undefined; // set by placeSpots (TypeScript can't see that)
    if (court) {
      const x = court.hoop.x * TILE;
      const y = court.hoop.y * TILE;
      this.courtHint = this.add.text(x, y - 20, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);
      this.tweens.add({ targets: this.courtHint, y: y - 32, duration: 400, yoyo: true, repeat: -1 });
    }

    // and one over the playground's slide
    const slide = this.slide as Phaser.Math.Vector2 | undefined;
    if (slide) {
      this.lavaHint = this.add.text(slide.x, slide.y - 180, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);
      this.tweens.add({ targets: this.lavaHint, y: slide.y - 192, duration: 400, yoyo: true, repeat: -1 });
    }

    const front = this.markers.get('home_door');
    this.doorHint = front && this.add.text(front.x, front.y - 116, '▲', { fontFamily: 'sans-serif', fontSize: '28px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);
    if (front) this.tweens.add({ targets: this.doorHint, y: front.y - 126, duration: 400, yoyo: true, repeat: -1 });

    this.addNeighbors(map, ground, spawn);
    this.buildArcheryTarget(depth.bubble);
    this.addCars(depth.bubble);
    if (this.markers.has(FISHING_SPOT.marker!)) this.buildFishingSign(place(FISHING_SPOT, true), ground, depth.bubble);
    if (this.markers.has(FORT_SPOT.marker!)) this.buildSnowFort(place(FORT_SPOT, true), depth.bubble);
    if (this.markers.has(DECK_SPOT.marker!)) this.buildDeck(place(DECK_SPOT, false), depth.bubble);
    for (const party of PARTIES) if (this.markers.has(party.spot.marker!)) this.parties.push({ party, at: place(party.spot, true) });
    this.buildBikes(depth.bubble);
    this.rideHint = this.herd
      ? this.add.text(0, 0, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble)
      : undefined;
    this.buildTrampoline();

    // ---- clues: shown (sparkling) only when it is their turn
    sc.clues.forEach((c, i) => {
      const key = CLUE_SLOTS[i]!;
      const p = this.spots.get(key)!;
      const s = this.add.sprite(p.x, p.y, 'items', c.icon).setVisible(false);
      this.tweens.add({ targets: s, scale: 1.15, duration: 500, yoyo: true, repeat: -1 });
      this.clues.set(key, s);
      this.patches.push({ of: s, patch: grassPatch(this, p.x, p.y + 14) });
    });

    // ---- side quest items: each shows (bobbing) only while its quest wants it found
    makeQuestItemTextures(this, questItems().map((q) => q.item.id));
    for (const { quest, item } of questItems()) {
      const p = place(item.spot, true);
      const sprite = this.add.image(p.x, p.y + 8, itemKey(item.id)).setOrigin(0.5, 1).setDepth(p.y).setVisible(false);
      this.tweens.add({ targets: sprite, y: p.y, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.questItemSprites.set(item.id, { quest, sprite });
      this.patches.push({ of: sprite, patch: grassPatch(this, p.x, p.y) });
    }

    // ---- pets: the lost one is hidden until the last stage; the others wait at home
    for (const id of PET_IDS) {
      const look = PETS[id];
      // once the story is done (a saved game after the intro), the found pet is back home with the others
      const lost = id === sc.pet && this.quest.stage !== 'done';
      const p = lost ? this.spots.get('hide')! : place(HOME_SPOTS[id], false);
      const sprite = this.add.sprite(p.x, p.y + 16, look.sprite, look.restFrame).setOrigin(0.5, 1).setVisible(!lost);
      this.pets[id] = new Character(sprite, look.sprite, look.kind === 'dog' ? DOG : CAT);
      sprite.setFrame(look.restFrame);
      if (!lost && look.kind === 'cat') sprite.anims.play(look.restAnim);
    }

    // quests and the goal arrow find Cubby by the map's marker, so it moves to where she really naps
    this.markers.set('cubby', place(HOME_SPOTS.cubby, false));

    // the little blue bird hops about next to Cubby's nap spot (shown by checkProximity)
    makeBluebirdTextures(this);
    const perch = place(BIRD_SPOT, false);
    this.bluebird = this.add.image(perch.x, perch.y + 16, BIRD_SIT).setOrigin(0.5, 1).setScale(0.5).setDepth(perch.y + 16).setVisible(false);
    this.tweens.add({ targets: this.bluebird, y: perch.y + 6, duration: 160, yoyo: true, repeat: -1, repeatDelay: 1400, ease: 'Quad.Out' });
    this.chaseHint = this.add.text(0, 0, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);

    // Stormy's cat tree stands behind her at home (shown by updateYardTree)
    makeYardTree(this);
    const base = place(HOME_SPOTS.stormy, false);
    this.yardTree = this.add.image(base.x, base.y + 6, YARD_TREE).setOrigin(0.5, 1).setDepth(base.y + 6).setVisible(false);
    this.treeHint = this.add.text(0, 0, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);

    // the old key the lost pet brings home (placed by showKey)
    makeQuestItemTextures(this, ['old_key']);
    this.keySprite = this.add.image(0, 0, itemKey('old_key')).setOrigin(0.5, 1).setVisible(false);
    this.keyPatch = grassPatch(this, 0, 0);
    this.patches.push({ of: this.keySprite, patch: this.keyPatch });
    this.keyHint = this.add.text(0, 0, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(depth.bubble);

    this.holiday = new HolidayLights(this, solid, above, firstGid, depth.above, depth.above + 4, this.lawnTiles(ground, solid, above));
    this.night = new Night(this, depth.above + 3, this.holiday.houses, this.holiday.pixels, [
      ...this.patches.map(({ of }) => ({ of, size: 90, strength: 0.4, up: 0 })),
    ], this.twins);
    this.applyLooks();

    this.guide = this.add.graphics().setDepth(depth.guide);
    const shadow = () => this.add.ellipse(0, 0, 40, 12, 0x000000, 0.3).setVisible(false);
    this.shadows = this.twins.map(shadow);
    this.petShadow = shadow();
    this.mapMarks = this.add.graphics().setDepth(depth.mapMarks);

    // ---- camera
    const cam = this.cameras.main;
    cam.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    if (this.players === 2) {
      // two players: follow the middle of the pair (moved every frame in update)
      this.camTarget = this.add.zone(spawn.x, spawn.y, 1, 1);
      cam.startFollow(this.camTarget, true, 0.15, 0.15);
    } else {
      cam.startFollow(this.twins[0].sprite, true, 0.15, 0.15);
    }
    cam.setRoundPixels(true);
    cam.fadeIn(400);
    cam.ignore(this.mapMarks);

    // ---- input
    // In a conversation Space and Enter move the dialogue on instead (HUD scene), and the press that
    // closes a conversation does nothing else.
    this.controls = new Controls(this, this.players, () => this.talking || this.game.loop.frame === this.dialogueEndFrame);
    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-M', () => this.toggleMap());
      kb.on('keydown-ESC', () => this.mapCam && this.toggleMap());
    }

    // ---- events
    const onEnd = (knot: string, outcome?: string) => {
      if (!this.indoors) this.afterDialogue(knot, outcome ?? '');
    };
    const onSwap = () => this.swap();
    const onMap = () => {
      if (this.indoors) return;
      this.toggleMap();
      this.controls.settle(); // (the B that closed the map isn't also a jump)
    };
    const onResize = () => this.fitMapCamera();
    const onPick = (fx: number, fy: number, go: boolean) => this.pickOnMap(fx, fy, go);
    // the pause menu (drawn by the HUD): pausing stops this scene's update, physics, tweens and timers
    const onMenu = (open: boolean) => {
      this.controls.clear();
      // the controller button that closed the menu (A on Resume, B to go back) isn't a gameplay press
      this.controls.settle();
      if (open) {
        this.save();
        if (!this.indoors) this.scene.pause();
      }
      else if (!this.indoors) this.scene.resume(); // (it sleeps while the twins are in the house)
    };
    const onLibraryClose = () => this.afterReading();
    const onHoopsClose = () => this.afterReading();
    const onArcheryClose = () => this.afterReading();
    const onRideClose = () => this.afterReading();
    const onGolfClose = () => this.afterReading();
    const onTopgolfClose = () => this.afterReading();
    const onChaseClose = () => this.afterReading();
    const onFishingClose = () => this.afterReading();
    const onPancakesClose = () => this.afterReading();
    const onSnowballClose = () => this.afterReading();
    const onGardenClose = () => this.afterReading();
    const onCatTreeClose = () => this.afterReading();
    const onLavaClose = () => this.afterReading();
    const onDroneView = (x: number, y: number, zoom: number) => void this.cameras.main.setZoom(zoom).centerOn(x, y);
    const onDroneClose = () => {
      this.landDrone();
      this.afterReading();
    };
    // starting over erases the save; a loaded save file restarts the scene from that save (services/save.ts)
    const onRestart = () => {
      clearSave(storage());
      this.scene.restart();
    };
    const onLoad = () => this.scene.restart();
    const onTitle = () => {
      this.save();
      this.scene.start('title');
    };
    const onSaveNow = () => this.save();
    const onFollowNext = () => {
      this.quest.log.followNext();
      this.sendGoal();
      this.save();
    };
    const onLook = () => {
      if (this.applyLooks()) this.refreshStage(); // the snowball quest comes and goes with the snow
    };
    bus.on('look-changed', onLook);
    const onHouseLeave = (leader: number) => this.comeOut(leader);
    bus.on('house-leave', onHouseLeave);
    bus.on('quest-follow-next', onFollowNext);
    const onHudReady = () => {
      this.lightTold = ''; // tell it on the next frame
      for (const c of this.quest.clues) bus.emit('clue-collected', c);
      bus.emit('quest-updated', this.quest.stage);
      this.sendGoal();
    };
    // the iPad can close a Home Screen app without warning once it is in the background: save on the way out
    const onHidden = () => {
      if (document.visibilityState === 'hidden') this.save();
    };
    document.addEventListener('visibilitychange', onHidden);
    bus.on('load-save', onLoad);
    bus.on('save-now', onSaveNow);
    bus.on('hud-ready', onHudReady);
    bus.on('menu-open', onMenu);
    bus.on('restart', onRestart);
    bus.on('go-title', onTitle);
    bus.on('dialogue-end', onEnd);
    bus.on('library-close', onLibraryClose);
    bus.on('hoops-close', onHoopsClose);
    bus.on('archery-close', onArcheryClose);
    bus.on('golf-close', onGolfClose);
    bus.on('topgolf-close', onTopgolfClose);
    bus.on('bird-chase-close', onChaseClose);
    bus.on('fishing-close', onFishingClose);
    bus.on('pancakes-close', onPancakesClose);
    bus.on('snowball-close', onSnowballClose);
    bus.on('garden-close', onGardenClose);
    bus.on('cat-tree-close', onCatTreeClose);
    bus.on('lava-close', onLavaClose);
    bus.on('drone-view', onDroneView);
    bus.on('drone-close', onDroneClose);
    bus.on('horse-ride-close', onRideClose);
    bus.on('swap', onSwap);
    bus.on('map-toggle', onMap);
    bus.on('map-pick', onPick);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      bus.off('dialogue-end', onEnd);
      bus.off('library-close', onLibraryClose);
      bus.off('hoops-close', onHoopsClose);
      bus.off('archery-close', onArcheryClose);
      bus.off('golf-close', onGolfClose);
      bus.off('topgolf-close', onTopgolfClose);
      bus.off('bird-chase-close', onChaseClose);
      bus.off('fishing-close', onFishingClose);
      bus.off('pancakes-close', onPancakesClose);
      bus.off('snowball-close', onSnowballClose);
      bus.off('garden-close', onGardenClose);
      bus.off('cat-tree-close', onCatTreeClose);
      bus.off('lava-close', onLavaClose);
      bus.off('drone-view', onDroneView);
      bus.off('drone-close', onDroneClose);
      bus.off('horse-ride-close', onRideClose);
      bus.off('swap', onSwap);
      bus.off('map-toggle', onMap);
      bus.off('map-pick', onPick);
      bus.off('menu-open', onMenu);
      bus.off('restart', onRestart);
      bus.off('go-title', onTitle);
      bus.off('load-save', onLoad);
      bus.off('save-now', onSaveNow);
      bus.off('quest-follow-next', onFollowNext);
      bus.off('look-changed', onLook);
      bus.off('house-leave', onHouseLeave);
      bus.off('hud-ready', onHudReady);
      document.removeEventListener('visibilitychange', onHidden);
      this.scale.off('resize', onResize);
      this.scene.stop('hud');
      this.scene.stop('house');
    });

    this.restoreSaved();
    this.scene.launch('hud');
    this.refreshStage();
    // autosave every few seconds too, so where the twins stand is never far behind
    this.time.addEvent({ delay: AUTOSAVE_MS, loop: true, callback: () => {
      onLook(); // the season may have begun or ended too
      // a party's day may have come, or its last one gone by, while the game was open (an iPad app can stay open for days)
      const over = this.talking ? undefined : PARTIES.find((p) => !partyOpen(p) && this.quest.log.def(p.id));
      if (over) this.putAwayParty(over);
      const begun = PARTIES.find((p) => partyOpen(p) && !this.quest.log.def(p.id));
      if (begun) this.questChanged(this.quest.log.add(begun.quest));
      else this.save();
    } });
    // the story starts with the parent calling the twins (a saved game past that just carries on)
    if (this.quest.stage === 'intro') this.time.delayedCall(600, () => this.talk('intro', this.npcs[0]));
    else if (snowTalkDue(this.quest.log, this.looks.snow)) this.parentsVisit();
  }

  // ------------------------------------------------------------------ saving
  /** Write the autosave: the scenario, the story's stage and where the leader stands (services/save.ts). */
  private save(): void {
    const s = this.twins[this.leader]?.sprite;
    writeSave(storage(), {
      scenario: this.scenario.id,
      quests: questsToSave(this.quest.log.toSave(), PARTIES.filter(preview).map((p) => p.id)),
      position: s && { x: Math.round(s.x), y: Math.round(s.y + this.heights[this.leader]!) },
      ...(this.quest.log.followed ? { tracked: this.quest.log.followed } : {}),
    });
  }

  /**
   * Pick up a saved game: put the twins where they were (on the nearest open tile, in case the map
   * changed since), and if the lost pet was already found, it follows them again.
   */
  private restoreSaved(): void {
    const p = this.resume?.position;
    if (p) {
      const open = nearestOpenTile(Math.floor(p.x / TILE), Math.floor((p.y - 1) / TILE), (x, y) => this.blockedTile(x, y));
      if (open) {
        // keep the exact spot if its tile is open, else the middle of the nearest open tile
        const same = open.x === Math.floor(p.x / TILE) && open.y === Math.floor((p.y - 1) / TILE);
        const at = same ? p : { x: open.x * TILE + TILE / 2, y: open.y * TILE + TILE - 4 };
        const lead = this.twins[this.leader].sprite;
        (lead.body as Phaser.Physics.Arcade.Body).reset(at.x, at.y);
        this.trail.reset({ x: at.x, y: at.y });
        const other = this.twins[1 - this.leader]!.sprite;
        // with two players the second twin stands beside the first, if that spot is open ground too
        const side = this.players === 2 && !this.blockedTile(Math.floor((at.x - 48) / TILE), Math.floor((at.y - 1) / TILE)) ? 48 : 0;
        (other.body as Phaser.Physics.Arcade.Body).reset(at.x - side, at.y);
        this.cameras.main.centerOn(at.x, at.y);
        this.camTarget?.setPosition(at.x, at.y);
      }
    }
    if (this.quest.stage === 'go_home') {
      const lead = this.twins[this.leader].sprite;
      const pet = this.pets[this.scenario.pet].sprite;
      pet.setPosition(lead.x - 44, lead.y + 4).setVisible(true);
      pet.anims.play(PETS[this.scenario.pet].restAnim);
      this.petFollowing = true;
      this.trail.reset({ x: lead.x, y: lead.y }, { x: pet.x, y: pet.y });
    }
  }

  // ------------------------------------------------------------------ loop
  update(t: number, dtMs: number): void {
    this.groundStreamer?.update(t);
    this.snowfall?.update(t);
    this.passTime(t, dtMs);
    for (const { of, patch } of this.patches) patch.setVisible(this.looks.snow && of.visible);
    const inputs = this.controls.read(!!this.mapCam || this.talking);
    if (this.mapCam) this.drawMapMarks();
    if (inputs.some((p) => p.map) && !this.talking) this.toggleMap();
    inputs.forEach((p, i) => {
      if (p.light && this.night.dark > 0) switchFlashlight(this.players === 1 ? this.leader : i, this.players);
    });
    this.tellLights();

    if (this.players === 1) {
      // one player: steer the leader; the other twin follows the leader's trail. A swap happens
      // first, so a jump pressed in the same frame goes to the twin who is now in front.
      if (inputs[0]!.swap) this.swap();
      const groundY = this.drive(this.leader, inputs[0]!, dtMs);
      this.trail.push({ x: this.twins[this.leader].sprite.x, y: groundY }, this.trailStep(this.leader));
      this.followTwin(dtMs);
    } else {
      // two players: each steers one twin; a found pet follows Amelia's trail
      const g0 = this.drive(0, inputs[0]!, dtMs);
      this.drive(1, inputs[1]!, dtMs);
      this.trail.push({ x: this.twins[0].sprite.x, y: g0 }, this.trailStep(0));
      const [a, b] = this.twins;
      this.camTarget?.setPosition((a!.sprite.x + b!.sprite.x) / 2, (a!.sprite.y + this.heights[0]! + b!.sprite.y + this.heights[1]!) / 2 - 48);
    }
    if (this.petFollowing) this.follow(this.pets[this.scenario.pet], FOLLOW_GAP * 2, dtMs, this.petHop, this.petShadow);

    this.tellBouncing();
    this.updateBikes();
    if (!this.talking) this.updateFamilyRide(dtMs);
    for (const n of this.npcs) n.ch.sprite.setDepth(n.ch.sprite.y);
    // (the lost pet may be in the air on its way home: what counts is the ground under it)
    for (const id of PET_IDS) this.pets[id].sprite.setDepth(this.pets[id].sprite.y + (id === this.scenario.pet ? this.petHop.height : 0));
    this.herd?.update(dtMs);
    this.neighbors?.update(dtMs, this.takenTiles());
    const { x, y, width: w, height: h } = this.cameras.main.worldView;
    if (w) this.cars?.update(dtMs, { x, y, w, h }, this.everyone(), this.talking || !!this.mapCam, !this.ride);
    // the twins being steered make footsteps; one player's follower walks quietly behind
    this.outdoors?.update(dtMs, this.twins.map(({ sprite }, i) => ({
      x: sprite.x,
      y: sprite.y + this.heights[i]!,
      walking: (this.players === 2 || i === this.leader) && !this.heights[i] && !this.bikes.riding(i),
    })));

    this.closeGatesBehind();
    if (!this.talking) this.checkProximity();
    this.checkFrontDoor(inputs, dtMs);
    if (this.quest.stage === 'find_pet') this.leadTheWay(dtMs);
    this.watchForStuck(dtMs);
    this.drawGuide();
  }

  /**
   * No progress for a while? Ask the HUD to show a hint. Time spent talking, playing a minigame,
   * looking at the map, bouncing or on the family bike ride doesn't count: that isn't being stuck.
   */
  private watchForStuck(dtMs: number): void {
    if (this.talking || this.mapCam || this.teleporting || this.ride || this.bounces.some((b) => b.airborne)) return;
    const topic = hintTopic(this.quest.log);
    const goal = this.targetPoint();
    const s = this.twins[this.leader].sprite;
    const n = this.hintClock.update(dtMs, topic, goal && Phaser.Math.Distance.Between(s.x, s.y, goal.x, goal.y));
    if (topic && n) bus.emit('hint', topic.knot, { ...nameVars(this.leader), stage: this.quest.stage, ...topic.vars, hint: n === 1 ? '1' : '2' });
  }

  /** Moves twin i for one frame from a player's input. Returns where its feet touch the ground. */
  private drive(i: number, input: PlayerInput, dtMs: number): number {
    const twin = this.twins[i]!;
    const body = twin.sprite.body as Phaser.Physics.Arcade.Body;
    let vx = input.x;
    let vy = input.y;
    const len = Math.hypot(vx, vy);
    if (len > 1) {
      vx /= len;
      vy /= len;
    }
    if (input.action) this.tryInteract(i);
    if (input.jump) this.pressJump(i);
    if (this.jumps[i]!.carrying && !this.mapCam && !this.talking) {
      // coming down on a fence: glide on the way the twin faces until clear of it
      [vx, vy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[twin.dir];
    }
    if (this.players === 2) {
      // both twins stay on screen: neither can walk further from the other than the view allows
      const other = this.twins[1 - i]!.sprite;
      const v = this.cameras.main.worldView;
      ({ x: vx, y: vy } = leash(twin.sprite, other, { x: vx, y: vy }, { x: v.width - 160, y: v.height - 200 }));
    }
    const speed = speedFor(this.bikes.riding(i), WALK_SPEED);
    body.setVelocity(vx * speed, vy * speed);
    twin.animate(vx, vy);
    const groundY = this.updateJump(i, dtMs);
    twin.sprite.setDepth(groundY);
    return groundY;
  }

  /** How far apart twin i's trail points lie: 4 px walking, 7 px on a bike, so bikes keep more room between them. */
  private trailStep(i: number): number {
    return speedFor(this.bikes.riding(i), WALK_SPEED) / 60;
  }

  /** The twin behind follows the leader's trail; her body and height are kept up to date like the leader's (see updateJump). */
  private followTwin(dtMs: number): void {
    const i = 1 - this.leader;
    const twin = this.twins[i]!;
    this.follow(twin, FOLLOW_GAP, dtMs, this.twinHop, this.shadows[i]!);
    this.heights[i] = this.twinHop.height;
    const body = twin.sprite.body as Phaser.Physics.Arcade.Body;
    body.setOffset(16, this.feetOffset(i, this.heights[i]!));
    body.reset(twin.sprite.x, twin.sprite.y);
  }

  /** Moves a follower along the trail, hopping over what the leader jumped. */
  private follow(ch: Character, gap: number, dtMs: number, hop: FollowHop, shadow: Phaser.GameObjects.Ellipse): void {
    const s = ch.sprite;
    // the feet's box is the same on foot and on a bike (a rider's picture is raised, not their feet)
    const onLow = (p: { x: number; y: number }) => this.touches({ x: p.x - 16, y: p.y - 22, w: 32, h: 20 }, (t) => this.lowTiles.has(t));
    // s.y is the picture; the ground under it is lower by the height of the hop
    const now = hop.step(this.trail, gap, { x: s.x, y: s.y + hop.height }, onLow, dtMs);
    s.setPosition(now.x, now.y - now.h).setDepth(now.y - 0.5);
    ch.animate(Math.abs(now.dx) > 1 ? now.dx : 0, Math.abs(now.dy) > 1 ? now.dy : 0);
    shadow.setVisible(now.h > 0);
    if (now.h > 0) shadow.setPosition(now.x, now.y - 4).setScale(1 - (0.4 * now.h) / JUMP_HEIGHT).setDepth(now.y - 1);
  }

  /** Puts the twin behind and the pet back on the ground at once (before a swap or a teleport). */
  private landFollowers(): void {
    if (this.players === 1) {
      const i = 1 - this.leader;
      const s = this.twins[i]!.sprite;
      s.y += this.twinHop.height;
      (s.body as Phaser.Physics.Arcade.Body).setOffset(16, this.feetOffset(i, 0));
      this.heights[i] = 0;
      this.shadows[i]!.setVisible(false);
      this.twinHop.land();
    }
    if (this.petFollowing) this.pets[this.scenario.pet].sprite.y += this.petHop.height;
    this.petShadow.setVisible(false);
    this.petHop.land();
  }

  // ------------------------------------------------------------------ our front door
  /** Can the twins go in now? Not in the middle of a story scene, a ride or with a pet to bring home to Mom and Dad. */
  private canGoIn(): boolean {
    return !this.talking && !this.mapCam && !this.teleporting && !this.petFollowing && !this.ride && !this.visiting
      && this.quest.stage !== 'intro' && !this.twins.some((_, i) => this.bikes.riding(i) || this.jumps[i]!.airborne);
  }

  /** A twin who walks up against the front door for a moment goes in, and her sister with her. */
  private checkFrontDoor(inputs: PlayerInput[], dtMs: number): void {
    const door = this.markers.get('home_door');
    const open = !!door && this.canGoIn();
    const near = (i: number, dx: number, dy: number) => {
      const s = this.twins[i]!.sprite;
      return !!door && Math.abs(s.x - door.x) <= dx && Math.abs(s.y - door.y) <= dy;
    };
    const steering = this.players === 2 ? [0, 1] : [this.leader];
    this.doorHint?.setVisible(open && steering.some((i) => near(i, 72, 72)));
    // (the wall stops her feet at the top of the door step)
    const in_ = open ? steering.find((i, n) => inputs[n]!.y < -0.5 && near(i, 30, 40) && this.twins[i]!.sprite.y <= door!.y - TILE / 2 + 26) : undefined;
    this.pushing = in_ === undefined ? 0 : this.pushing + dtMs;
    if (in_ === undefined || this.pushing < DOOR_PUSH_MS) return;
    this.pushing = 0;
    this.goIn(in_);
  }

  /** Into the house: this scene goes to sleep, and wakes in comeOut just as it was. */
  private goIn(i: number): void {
    this.setLeader(i);
    this.save(); // the save keeps them at the front door, so loading it puts them right outside
    this.talking = true;
    for (const t of this.twins) {
      (t.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      t.animate(0, 0);
    }
    bus.emit('house-enter');
    const cam = this.cameras.main;
    cam.fadeOut(250);
    cam.once('camerafadeoutcomplete', () => {
      this.indoors = true;
      bus.emit('flashlights', false, false); // the lamps are on inside
      const home = this.quest.stage === 'done';
      this.scene.launch('house', { leader: this.leader, players: this.players, pets: PET_IDS.filter((id) => home || id !== this.scenario.pet) });
      this.scene.sleep();
    });
  }

  /** Out of the house again, with the twin who led inside in front. */
  private comeOut(leader: number): void {
    if (!this.indoors) return;
    this.scene.wake();
    this.indoors = false;
    this.talking = false;
    this.controls.clear();
    this.controls.settle();
    if (leader !== this.leader) {
      if (this.players === 2) this.leader = leader;
      else this.swap(false); // (the HUD heard about it when it happened)
    }
    for (const t of this.twins) t.face('down');
    this.lightTold = ''; // the HUD's flashlight button may be needed again
    this.hintClock.rest();
    this.cameras.main.fadeIn(250);
    if (this.applyLooks()) this.refreshStage();
  }

  // ------------------------------------------------------------------ interactions
  /**
   * Is a twin in reach of (x, y)? With one player only the leader counts; with two either twin
   * does, and the one in reach becomes the leader (the one who speaks first in the conversation).
   */
  private near(x: number, y: number, r = REACH): boolean {
    const order = this.players === 1 ? [this.leader] : [this.leader, 1 - this.leader];
    for (const i of order) {
      // measured from the feet on the ground, so a jump never changes what is in reach
      const s = this.twins[i]!.sprite;
      if (Phaser.Math.Distance.Between(s.x, s.y + this.heights[i]! - 16, x, y) <= r) {
        this.setLeader(i);
        return true;
      }
    }
    return false;
  }

  /** With two players, whoever acts leads the conversation (the HUD keeps showing both names). */
  private setLeader(i: number): void {
    if (this.players === 1 || i === this.leader) return;
    this.leader = i;
    bus.emit('leader-changed', i);
  }

  /** Walk-over events: clues, finding the lost pet, getting home. Also shows "!" over people in reach. */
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
    const pet = this.pets[this.scenario.pet].sprite;
    if (this.quest.stage === 'find_pet' && this.near(pet.x, pet.y - 24, REACH + 16)) {
      // the lost pet bounds out of its hiding place to the twins
      const lead = this.twins[this.leader].sprite;
      const side = pet.x <= lead.x ? -44 : 44;
      this.tweens.add({ targets: pet, x: lead.x + side, y: lead.y + 4, duration: 350, ease: 'Quad.Out' });
      this.tweens.add({ targets: pet, scaleY: 1.2, duration: 120, yoyo: true, repeat: 1 });
      pet.anims.play(PETS[this.scenario.pet].restAnim);
      this.cameras.main.shake(200, 0.004);
      this.talk('reunion');
      return;
    }
    const door = this.markers.get('home_door');
    if (this.quest.stage === 'go_home' && door && this.near(door.x, door.y, REACH)) {
      this.talk('home_end', this.npcs[0]);
      return;
    }
    // side quests: pick up a wanted item, or arrive where a step leads
    for (const [id, { quest, sprite }] of this.questItemSprites) {
      if (sprite.visible && this.near(sprite.x, sprite.y - 16, REACH - 8)) {
        sprite.setVisible(false);
        this.questEvent({ type: 'picked', item: id }, quest);
        return;
      }
    }
    for (const d of this.quest.log.quests) {
      const st = this.quest.log.step(d.id);
      const place = st?.when.type === 'reached' && typeof st.when.place === 'string' ? st.when.place : undefined;
      const party = PARTIES.find((p) => p.id === place);
      if (party && this.arrived(party.id)) {
        this.startParty(party); // the party scene finishes this quest itself
        return;
      }
      if (place && this.arrived(place)) {
        this.questEvent({ type: 'reached', place: place! }, d.id);
        return;
      }
    }
    // (Mom and Dad's "!" stays home while they are out on the bike ride or in the snow)
    for (const n of this.npcs) n.bubble.setVisible(!((this.ride || this.visiting) && (n.id === 'parent' || n.id === 'parent2')) && (this.near(n.ch.sprite.x, n.ch.sprite.y - 40, REACH + 24) || this.isTarget(n.id)));
    // a minigame's "!" shows only once its quest has opened it
    if (this.library && this.libraryHint) this.libraryHint.setVisible(this.open('library') && this.near(this.library.x, this.library.y, LIBRARY_REACH));
    if (this.courtHint) this.courtHint.setVisible(this.open('hoops') && this.twins.some((_, i) => this.onCourt(i)));
    if (this.archeryHint) this.archeryHint.setVisible(this.open('archery') && this.twins.some((_, i) => this.atArchery(i)));
    if (this.fishingHint) this.fishingHint.setVisible(this.open('fishing') && this.twins.some((_, i) => this.atFishing(i)));
    this.fortHint?.setVisible(this.open('snowball') && this.twins.some((_, i) => this.atFort(i)));
    if (this.lavaHint) this.lavaHint.setVisible(this.open('lava') && this.twins.some((_, i) => this.atPlayground(i)));
    if (this.droneHint) this.droneHint.setVisible(!this.talking && this.open('drone') && this.twins.some((_, i) => this.atDeck(i)));
    for (const p of this.parties) p.hint?.setVisible(this.twins.some((_, i) => this.partyNear(i) === p.party));
    this.showBikeHints();
    if (this.rideHint) {
      // the "!" bobs over the horse a twin could saddle up
      const horse = this.open('horses') ? this.twins.map((_, i) => this.horseNear(i)).find((h) => h) : undefined;
      this.rideHint.setVisible(!!horse);
      if (horse) this.rideHint.setPosition(horse.x, horse.y - 116 - 6 * Math.abs(Math.sin(this.time.now / 250)));
    }
    this.updateBluebird();
    this.updateYardTree();
    this.showKey();
  }

  /** Is Cubby at her nap spot by the front door (not lost, and not on her way home)? */
  private cubbyHome(): boolean {
    return this.pets.cubby.sprite.visible && !(this.scenario.pet === 'cubby' && this.quest.stage !== 'done');
  }

  /** Is Stormy at home (not lost, and not on her way home)? */
  private stormyHome(): boolean {
    return this.pets.stormy.sprite.visible && !(this.scenario.pet === 'stormy' && this.quest.stage !== 'done');
  }

  /** Stormy's lines, or her cat tree once it is open. */
  private talkToStormy(): void {
    this.earnStickers(['stormy']);
    this.talk(stormyKnot(this.quest.stage, this.open('cattree'), this.quest.log.state('cattree'), this.scenario.pet === 'stormy'));
  }

  /** The cat tree stands in the yard once its game is open, with a "!" over Stormy for a twin close by. */
  private updateYardTree(): void {
    const { x, y } = this.pets.stormy.sprite;
    const open = this.open('cattree');
    this.yardTree?.setVisible(open);
    this.treeHint?.setVisible(open && this.stormyHome() && !(this.scenario.pet === 'stormy' && this.petHasKey()) && this.near(x, y - 16, REACH + 16))
      .setPosition(x, y - 76 - 6 * Math.abs(Math.sin(this.time.now / 250)));
  }

  /** Is the pet that came home still waiting to show the twins the old key it found? */
  private petHasKey(): boolean {
    return this.quest.log.step(KEY_QUEST.id)?.id === 'look';
  }

  /** The key lies in front of the pet that found it, with a "!" over the pet. */
  private showKey(): void {
    const pet = this.pets[this.scenario.pet].sprite;
    const show = this.petHasKey();
    this.keySprite?.setVisible(show).setPosition(pet.x - 40, pet.y + 6).setDepth(pet.y + 6);
    this.keyPatch?.setPosition(pet.x - 40, pet.y - 2);
    this.keyHint?.setVisible(show).setPosition(pet.x, pet.y - 76 - 6 * Math.abs(Math.sin(this.time.now / 250)));
  }

  /** Cubby's lines, or her bird chase once it is open. */
  private talkToCubby(): void {
    this.earnStickers(['cubby']);
    this.talk(cubbyKnot(this.quest.stage, this.open('bird'), this.scenario.pet === 'cubby'));
  }

  /** The blue bird visits once its quest is on offer (or the chase is open) and Cubby is home; the "!" is over Cubby. */
  private updateBluebird(): void {
    const cubby = this.pets.cubby.sprite;
    const home = this.cubbyHome();
    const open = this.open('bird');
    this.bluebird?.setVisible(home && (open || this.quest.stage === 'done'));
    this.chaseHint?.setVisible(home && open && this.near(cubby.x, cubby.y - 16, REACH + 16))
      .setPosition(cubby.x, cubby.y - 76 - 6 * Math.abs(Math.sin(this.time.now / 250)));
  }

  /** Does this person get a "!": the story's next stop, the next stop of a side quest, or someone with a quest to offer. */
  private isTarget(id: string): boolean {
    if (this.quest.stage !== 'done') {
      const target = this.quest.info.target;
      return target === id || (target === 'parent' && id === 'parent2');
    }
    return this.questTarget() === id || !!this.quest.log.offeredBy(id);
  }

  /** Is this minigame open (its quest done, or "Unlock all games" on in the pause menu)? */
  private open(game: Minigame): boolean {
    return isUnlocked(game, (q) => this.quest.log.state(q), unlockAllOn(), (look) => this.looks[look]);
  }

  /** What a person says when talked to: a side quest step that needs them, a quest they offer, or their own lines. */
  private knotFor(id: string): string {
    for (const d of this.quest.log.quests) {
      const st = this.quest.log.step(d.id);
      if (sideQuest(d.id) && st?.when.type === 'talked' && st.when.who === id) return questKnot(d.id, st.id);
    }
    const offer = this.quest.stage === 'done' ? this.quest.log.offeredBy(id) : undefined;
    // while there is a party to get to, Mom and Dad only have eyes for that (and for snow, which doesn't last)
    const party = PARTIES.find((p) => this.quest.log.state(p.id) === 'active');
    if (party && (id === 'parent' || id === 'parent2') && offer?.id !== SNOW_QUEST) return questKnot(party.id, id);
    if (id === 'parent2' && this.pancakesNext) {
      this.pancakesNext = false;
      return questKnot('pancakes', 'invite');
    }
    if (offer) return questKnot(offer.id, 'offer');
    // Dad takes the twins golfing once golf is open; while they look for his golf balls he reminds them
    if (id === 'parent') {
      const golf = parentGolfKnot(this.quest.stage, this.open('golf'), this.quest.log.state('golf'));
      if (golf) return golf;
    }
    // and Mom asks who wants to stack pancakes or play tag once those are open; before that she reminds them what she needs
    if (id === 'parent2') {
      const invite = parent2InviteKnot(this.quest.stage, (game) => this.open(game), (q) => this.quest.log.state(q));
      if (invite) return invite;
    }
    return id;
  }

  /** Hand a side quest event to the quest log; if it finished a step of `quest`, say that step's lines. */
  private questEvent(e: { type: string; [k: string]: string }, quest: string): void {
    const before = this.quest.log.step(quest)?.id;
    const changes = this.quest.log.handle(e);
    this.questChanged(changes);
    if (before && changes.some((c) => c.quest === quest && (c.kind === 'step' || c.kind === 'done'))) this.talk(questKnot(quest, before));
  }

  /** After the quest log changed: show what is wanted now, cheer for finished quests, save. */
  private questChanged(changes: QuestChange[]): void {
    for (const c of changes) {
      const opened = unlockName(c.quest);
      if (c.kind === 'done' && c.quest === 'pancakes') this.pancakesNext = true;
      if (c.kind === 'done' && opened) bus.emit('quest-done', this.quest.log.def(c.quest)!.title, opened);
    }
    this.refreshStage();
  }

  /** Where a side quest's arrow points: the tracked quest's step target, once the story is done. */
  private questTarget(): string | undefined {
    if (this.quest.stage !== 'done') return undefined;
    const t = this.quest.log.tracked();
    return t ? this.quest.log.step(t.id)?.target : undefined;
  }

  /** Is a twin at a place a quest step leads to? The pasture counts anywhere along its fence. */
  private arrived(place: string): boolean {
    const h = this.herd?.area;
    if (place === 'pasture' && h) {
      const m = TILE * 1.5;
      const order = this.players === 1 ? [this.leader] : [0, 1];
      return order.some((i) => {
        const s = this.twins[i]!.sprite;
        return s.x > h.x - m && s.x < h.x + h.width + m && s.y > h.y - m && s.y < h.y + h.height + m;
      });
    }
    if (place === 'playground') return this.twins.some((_, i) => this.atPlayground(i));
    if (place === 'snowfort') return this.twins.some((_, i) => this.atFort(i));
    if (place === 'deck') return this.twins.some((_, i) => this.atDeck(i));
    const at = this.placePoint(place);
    return !!at && this.near(at.x, at.y, REACH + 24);
  }

  /** A place a quest names, in world pixels: a minigame spot, a quest item, a person, or a marker. */
  private placePoint(name: string): Phaser.Math.Vector2 | undefined {
    const party = this.parties.find((p) => p.party.id === name);
    if (party) return party.at.clone();
    const v = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
    switch (name) {
      case 'library': return this.library?.clone();
      case 'court': return this.court ? v(this.court.hoop.x * TILE, (this.court.hoop.y + 2) * TILE) : undefined;
      case 'archery': return this.archeryTarget?.clone();
      case 'snowfort': return this.fort && v(this.fort.x, this.fort.y);
      case 'fishing':
      case 'fish_sign': return this.fishingSign?.clone();
      case HOME_PET: {
        const p = this.pets[this.scenario.pet].sprite;
        return v(p.x, p.y - 16);
      }
      case 'deck': return this.deck?.clone();
      case 'cat_tree': {
        const p = this.pets.stormy.sprite;
        return v(p.x, p.y - 16);
      }
      case 'trampoline': return this.trampoline ? v(this.trampoline.x, this.trampoline.y) : undefined;
      case 'bikes': {
        const b = this.bikeSprites[0];
        return b ? v(b.x, b.y) : undefined;
      }
      case 'playground': // the bark chips in front of the slide (the marker is the area's corner)
        return this.slide ? v(this.slide.x, this.slide.y + TILE) : this.markers.get('playground');
      case 'pasture': {
        const h = this.herd?.area;
        return h ? v(h.x + h.width / 2, h.y + h.height / 2) : this.markers.get('pasture');
      }
    }
    const item = this.questItemSprites.get(name)?.sprite;
    if (item) return v(item.x, item.y - 16);
    const npc = this.npcs.find((n) => n.id === name);
    if (npc) return v(npc.ch.sprite.x, npc.ch.sprite.y - 40);
    return this.spots.get(name) ?? this.markers.get(name);
  }

  /** The Action button for twin i: talk to whoever is near, else open or close a gate, else talk to a pet or a pasture animal. */
  private tryInteract(i: number = this.leader): void {
    this.setLeader(i);
    let best: Npc | undefined;
    let bestD = Infinity;
    const s = this.twins[i]!.sprite;
    const h = this.heights[i]!;
    for (const n of this.npcs) {
      const d = Phaser.Math.Distance.Between(s.x, s.y + h, n.ch.sprite.x, n.ch.sprite.y);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    // on a bike next to Mom or Dad, Action asks them along for a family bike ride (once each time
    // on the bike); otherwise on a bike, Action hops off (with one player, both twins get off)
    if (this.bikes.riding(i)) {
      if (best && bestD <= REACH + 24 && (best.id === 'parent' || best.id === 'parent2') && canInvite(true, !!this.ride, this.askedForRide)) {
        this.askedForRide = true;
        this.talk('bike_ride', best);
        return;
      }
      this.pressBike(i);
      return;
    }
    // the pet that came home with something shiny, when it is closer than a parent
    if (this.petHasKey()) {
      const p = this.pets[this.scenario.pet].sprite;
      const d = Phaser.Math.Distance.Between(s.x, s.y + h, p.x, p.y);
      if (d <= REACH + 16 && d < bestD) {
        this.talk(questKnot(KEY_QUEST.id, 'look'), undefined, HOME_PET);
        return;
      }
    }
    // Cubby at home, when she is the closest: her nap spot is right by the front door,
    // so without this a parent would always answer instead
    const cat = this.pets.cubby.sprite;
    const catD = this.cubbyHome() ? Phaser.Math.Distance.Between(s.x, s.y + h, cat.x, cat.y) : Infinity;
    const box = this.library ? Phaser.Math.Distance.Between(s.x, s.y + h, this.library.x, this.library.y) : Infinity;
    if (catD <= REACH + 16 && catD < bestD && catD < box) {
      this.talkToCubby();
      return;
    }
    // and Stormy, who sits beside the house in front of her cat tree, near a gate. Like Cubby she sits
    // out of reach of the library box (tests/unit/scenarios.test.ts), and has to be clearly the closest
    const st = this.pets.stormy.sprite;
    const stD = this.stormyHome() ? Phaser.Math.Distance.Between(s.x, s.y + h, st.x, st.y) : Infinity;
    const gate = gateInReach(this.gates.map((e) => e.gate), s.x, s.y + h);
    const gateD = gate ? Phaser.Math.Distance.Between(s.x, s.y + h, gate.cx, gate.cy) : Infinity;
    if (stD <= REACH + 16 && stD < bestD && stD + 24 < box && stD < gateD) {
      this.talkToStormy();
      return;
    }
    // the little free library (pick a book and read it), unless someone is standing closer
    const lib = this.library;
    const libD = lib ? Phaser.Math.Distance.Between(s.x, s.y + h - 16, lib.x, lib.y) : Infinity;
    if (libD <= LIBRARY_REACH && libD < bestD) {
      if (this.open('library')) this.startReading();
      else this.talk(questKnot('library', 'locked'));
      return;
    }
    if (best && bestD <= REACH + 24) {
      this.talk(this.knotFor(best.id), best);
      return;
    }
    // a neighbor out for a walk stops for a chat (knots jogger, mail_carrier, dog_walker)
    const neighbor = this.neighbors?.nearest(s.x, s.y + h, REACH + 24);
    if (neighbor) {
      this.neighbors!.greet(neighbor.index, s.x, s.y + h);
      this.twins[i]!.faceToward(neighbor.x, neighbor.y);
      this.talk(neighbor.knot);
      return;
    }
    // at the birthday table or the Christmas tree: have the party again
    const party = this.partyNear(i);
    if (party) {
      if (this.partyReady) this.startParty(party);
      return;
    }
    // on the basketball court: shoot some hoops
    if (this.onCourt(i)) {
      if (this.open('hoops')) this.startMinigame('hoops-open', i);
      else this.talk(questKnot('hoops', 'locked'));
      return;
    }
    // at the archery target in the field: shoot some arrows
    if (this.atArchery(i)) {
      if (this.open('archery')) this.startMinigame('archery-open', i);
      else this.talk(questKnot('archery', 'locked'));
      return;
    }
    // at the fishing sign by the creek: drop a cracker in
    if (this.atFishing(i)) {
      if (this.open('fishing')) this.startMinigame('fishing-open', i);
      else this.talk(questKnot('fishing', 'locked'));
      return;
    }
    // at the snow fort (only there while the snow is on): a snowball fight
    if (this.atFort(i)) {
      if (this.open('snowball')) this.startMinigame('snowball-open', i);
      else this.talk(questKnot('snowball', 'locked'));
      return;
    }
    // on the back deck: send the drone up
    if (this.atDeck(i)) {
      if (this.open('drone')) this.flyDrone(i);
      else this.talk(questKnot('drone', 'locked'));
      return;
    }
    const g = gateInReach(this.gates.map((e) => e.gate), s.x, s.y + h);
    if (g) {
      this.moveGate(g, !g.open);
      return;
    }
    // inside the pasture, next to a horse: saddle up and go for a ride
    const horse = this.horseNear(i);
    if (horse) {
      this.herd!.greet(horse.index, s.x);
      if (this.open('horses')) this.startMinigame('horse-ride-open', i, horse.key);
      else this.talk(questKnot('horses', 'locked'));
      return;
    }
    // every pet has a few lines (a knot named after the pet); the lost one only once it is found
    const found = this.quest.stage === 'go_home' || this.quest.stage === 'done';
    for (const id of PET_IDS) {
      const p = this.pets[id].sprite;
      if ((id !== this.scenario.pet || found) && p.visible && this.near(p.x, p.y - 16, REACH + 16)) {
        if (id === 'cubby') this.talkToCubby();
        else if (id === 'stormy') this.talkToStormy();
        else this.talk(id);
        return;
      }
    }
    // the goats and horses can be talked to over the pasture fence (knots goat and horse)
    const animal = this.herd?.nearest(s.x, s.y + h, REACH + 48);
    if (animal) {
      this.herd!.greet(animal.index, s.x);
      this.talk(animal.kind);
      return;
    }
    // a parked bike in reach: hop on. It comes last, after everything above, because a bike gets
    // parked wherever its rider hopped off, often right beside someone or something to talk to.
    if (this.bikes.parkedNear({ x: s.x, y: s.y + h }, this.bikePositions(), BIKE_REACH, i) !== undefined) {
      if (this.open('bikes')) this.pressBike(i);
      else this.talk(questKnot('bikes', 'locked'));
      return;
    }
    // at the playground: the floor is lava! (after the bikes, so a bike parked here can be ridden again)
    if (this.atPlayground(i)) {
      if (this.open('lava')) this.startMinigame('lava-open', i);
      else this.talk(questKnot('lava', 'locked'));
      return;
    }
    // on the trampoline before it is open: a hint (Jump there is only a small hop until then)
    if (!this.open('trampoline') && this.trampoline && onMat(this.trampoline, s.x, s.y + h - 10)) this.talk(questKnot('trampoline', 'locked'));
  }

  /**
   * The neighbors who walk around: one on each of the stretches of sidewalk nearest home. The
   * sidewalk is the ground layer's sidewalk tiles that nothing blocks.
   */
  private addNeighbors(map: Phaser.Tilemaps.Tilemap, ground: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer, spawn: Phaser.Math.Vector2): void {
    const firstGid = map.tilesets[0]?.firstgid ?? 1;
    const sidewalk = tileNames.indexOf('sidewalk') + firstGid;
    const walk = this.walkGrid();
    const path: PathMap = {
      width: walk.width,
      height: walk.height,
      onPath: (x, y) => ground.getTileAt(x, y)?.index === sidewalk && walk.open(x, y),
    };
    const home = { x: Math.floor(spawn.x / TILE), y: Math.floor(spawn.y / TILE) };
    this.neighbors = new Neighbors(this, path, startTiles(path, home, 3));
  }

  /** Cars that drive by now and then, on the ground layer's road tiles that nothing stands on. */
  private addCars(bubbleDepth: number): void {
    // the e2e tests keep the streets empty where a passing car could get in the way
    if (storage()?.getItem(TRAFFIC_KEY) === 'off') return;
    const walk = this.walkGrid();
    this.cars = new Cars(this, streetMap(walk.width, walk.height, (tx, ty) => this.isRoad(tx, ty), (tx, ty) => !walk.open(tx, ty)), this.twins.map((t) => t.sprite), bubbleDepth);
  }

  /** Is this tile street? */
  private isRoad(tx: number, ty: number): boolean {
    const name = tileNames[(this.blockers[0]?.getTileAt(tx, ty)?.index ?? 0) - this.firstGid];
    return name === 'road' || name === 'road_line';
  }

  /** Where everyone stands (their feet), and the parked bikes: cars stop for all of them. */
  private everyone(): { x: number; y: number }[] {
    const pets = PET_IDS.map((id) => this.pets[id].sprite).filter((p) => p.visible);
    return [
      ...this.twins.map((t, i) => ({ x: t.sprite.x, y: t.sprite.y + this.heights[i]! })),
      ...[...this.npcs.map((n) => n.ch.sprite), ...pets].map((s) => ({ x: s.x, y: s.y })),
      ...(this.neighbors?.tiles() ?? []).map((t) => ({ x: (t.x + 0.5) * TILE, y: (t.y + 1) * TILE - 8 })),
      ...this.bikePositions().filter((_, b) => this.bikes.riders[b] === undefined),
    ];
  }

  /** Tiles where a twin, a parent or a friend stands, which the walking neighbors keep off. */
  private takenTiles(): (x: number, y: number) => boolean {
    const taken = new Set<string>();
    const mark = (px: number, py: number) => taken.add(`${Math.floor(px / TILE)},${Math.floor(py / TILE)}`);
    this.twins.forEach((t, i) => mark(t.sprite.x, t.sprite.y - 8 + (this.heights[i] ?? 0)));
    for (const n of this.npcs) mark(n.ch.sprite.x, n.ch.sprite.y - 8);
    return (x, y) => taken.has(`${x},${y}`);
  }

  /** Does this person talk about the night, the snow or the lights now? Not while the story is waiting for them. */
  private chat(who: string, knot: string): Chat | undefined {
    const { stage, info } = this.quest;
    if (!smallTalkFits(who, knot, stage === 'done') || stage === 'intro' || stage === 'go_home' || (stage !== 'done' && info.target === who)) return undefined;
    return this.smallTalk.next(who, { night: this.dark, ...this.looks }, knot === who);
  }

  /** Start a conversation, with a person or (`who`) someone else a quest step waits for. */
  private talk(knot: string, npc?: Npc, who: string | undefined = npc?.id): void {
    if (this.talking) return;
    this.earnStickers(stickersForTalk(npc?.id ?? knot));
    this.talking = true;
    this.talkingTo = who;
    if (this.mapCam) this.toggleMap(); // a conversation always closes the map
    // a story scene where Mom or Dad speak (like bringing the pet home) needs them at home
    if (this.ride && PARENT_SCENES.has(knot)) this.endFamilyRide();
    const lead = this.twins[this.leader];
    if (npc) {
      npc.ch.faceToward(lead.sprite.x, lead.sprite.y);
      lead.faceToward(npc.ch.sprite.x, npc.ch.sprite.y);
    }
    for (const t of this.players === 2 ? this.twins : [lead]) {
      (t.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      t.animate(0, 0);
    }
    const chat = this.chat(npc?.id ?? speakerOf(knot), knot);
    const vars = { ...nameVars(this.leader), ...worldVars({ night: this.dark, ...this.looks }), stage: this.quest.stage, route: this.quest.route, topgolf: this.open('topgolf') ? 'yes' : 'no' };
    if (chat?.alone) bus.emit('dialogue-start', chat.knot, vars);
    else bus.emit('dialogue-start', knot, vars, chat?.knot);
  }

  /** Stop the twins and ask the HUD to open the library's shelf. Like a conversation, it holds the game still. */
  private startReading(): void {
    if (this.talking) return;
    this.talking = true;
    this.hintClock.rest();
    this.earnStickers([gameSticker('library')]);
    if (this.mapCam) this.toggleMap();
    for (const t of this.players === 2 ? this.twins : [this.twins[this.leader]]) {
      (t.sprite.body as Phaser.Physics.Arcade.Body).setVelocity(0, 0);
      t.animate(0, 0);
    }
    bus.emit('library-open');
  }

  /** Whether twin i is standing on the court (where Action starts the basketball game). */
  private onCourt(i: number): boolean {
    const s = this.twins[i]?.sprite;
    if (!this.court || !s) return false;
    if (this.players === 1 && i !== this.leader) return false; // the follower isn't steering
    return onCourt(this.court, s.x, s.y + this.heights[i]!, TILE);
  }

  /** Whether twin i is close to the archery target (where Action starts the archery game). */
  private atArchery(i: number): boolean {
    const s = this.twins[i]?.sprite;
    const t = this.archeryTarget;
    if (!t || !s) return false;
    if (this.players === 1 && i !== this.leader) return false; // the follower isn't steering
    return atTarget(t.x, t.y, s.x, s.y + this.heights[i]!, TARGET_REACH);
  }

  /** Whether twin i is close to the fishing sign (where Action starts the fishing game). */
  private atFishing(i: number): boolean {
    const s = this.twins[i]?.sprite;
    const t = this.fishingSign;
    if (!t || !s) return false;
    if (this.players === 1 && i !== this.leader) return false; // the follower isn't steering
    return atTarget(t.x, t.y, s.x, s.y + this.heights[i]!, FISHING_REACH);
  }

  /** Whether twin i is at the snow fort (where Action starts the snowball fight). Without snow there is no fort. */
  private atFort(i: number): boolean {
    const s = this.twins[i]?.sprite;
    if (!this.fort?.visible || !s) return false;
    if (this.players === 1 && i !== this.leader) return false; // the follower isn't steering
    return atTarget(this.fort.x, this.fort.y, s.x, s.y + this.heights[i]!, FORT_REACH);
  }

  /** Whether twin i is on (or right beside) the back deck, where Action sends the drone up. */
  private atDeck(i: number): boolean {
    const s = this.twins[i]?.sprite;
    const d = this.deck;
    if (!d || !s) return false;
    if (this.players === 1 && i !== this.leader) return false; // the follower isn't steering
    return atTarget(d.x, d.y, s.x, s.y + this.heights[i]!, DECK_REACH);
  }

  /** The party whose table or tree twin i is at, if any (Action there has it again). */
  private partyNear(i: number): PartyDef | undefined {
    const s = this.twins[i]?.sprite;
    if (!s) return undefined;
    if (this.players === 1 && i !== this.leader) return undefined; // the follower isn't steering
    return this.parties.find(({ piece }) => piece && atTarget(piece.x, piece.y, s.x, s.y + this.heights[i]!, PARTY_REACH))?.party;
  }

  /** A party's table or tree stands in its place from the moment its quest starts (services/party.ts), and stays. */
  private showParties(): void {
    for (const p of this.parties) {
      const { quest, id } = p.party;
      const state = this.quest.log.state(id);
      if (p.piece || (state !== 'active' && state !== 'done')) continue;
      const { key, width, height, foot, glow } = partyPiece(this, id, state === 'done');
      const { x } = p.at;
      const y = p.at.y + TILE / 2 - 8;
      const s = this.physics.add.staticSprite(x, y, key).setOrigin(0.5, 1).setDepth(y);
      s.refreshBody(); // before the body shrinks to the foot, as for the archery target
      (s.body as Phaser.Physics.Arcade.StaticBody).setSize(foot, 40).setOffset((width - foot) / 2, height - 44);
      p.walls = this.twins.map((t) => this.physics.add.collider(t.sprite, s));
      p.piece = s;
      if (glow) this.night.addGlow(s, glow, 1);
      p.hint = this.add.text(x, y - height - 14, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(overheadDepths(this.physics.world.bounds.height).bubble);
      this.tweens.add({ targets: p.hint, y: y - height - 26, duration: 400, yoyo: true, repeat: -1 });
      // Mom calls on the walkie-talkie
      if (state === 'active') {
        this.time.delayedCall(2500, () => {
          if (!this.talking && this.quest.log.state(id) === 'active') bus.emit('hint', questKnot(id, 'stuck'), { ...nameVars(this.leader), stage: this.quest.stage, step: quest.steps[0]!.id, hint: '1' });
        });
      }
    }
  }

  /** A party's last day is over: its quest, and what stood in its place, are gone. */
  private putAwayParty(party: PartyDef): void {
    this.quest.log.remove(party.id);
    const p = this.parties.find((x) => x.party === party);
    if (p) {
      p.walls?.forEach((w) => w.destroy());
      if (p.hint) this.tweens.killTweensOf(p.hint);
      p.hint?.destroy();
      p.piece?.destroy();
      p.walls = p.hint = p.piece = undefined;
    }
    this.refreshStage();
  }

  /** Off to the party (scenes/party.ts). It starts the world again afterwards, from the save made here. */
  private startParty(party: PartyDef): void {
    if (this.talking) return;
    this.talking = true;
    if (this.mapCam) this.toggleMap();
    for (const t of this.twins) {
      (t.sprite.body as Phaser.Physics.Arcade.Body | null)?.setVelocity(0, 0);
      t.animate(0, 0);
    }
    this.save();
    this.cameras.main.fadeOut(500);
    setParty(party);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('party'));
  }

  /** Whether twin i is at the playground (where Action starts floor-is-lava). */
  private atPlayground(i: number): boolean {
    const s = this.twins[i]?.sprite;
    if (!this.playground || !s) return false;
    if (this.players === 1 && i !== this.leader) return false; // the follower isn't steering
    return inPlayground(this.playground, s.x, s.y + this.heights[i]!);
  }

  /**
   * The horse twin i could saddle up: they are inside the pasture (through the gate) and close to
   * one. Over the fence the twins talk to the horses instead.
   */
  private horseNear(i: number): { index: number; key: string; x: number; y: number } | undefined {
    const s = this.twins[i]?.sprite;
    const herd = this.herd;
    if (!herd || !s) return undefined;
    if (this.players === 1 && i !== this.leader) return undefined; // the follower isn't steering
    const feet = s.y + this.heights[i]!;
    if (!inPasture(herd.area, s.x, feet)) return undefined;
    return herd.nearestHorse(s.x, feet, HORSE_REACH);
  }

  /**
   * Stop the twins and ask the HUD to start a minigame (hoops, archery, the horse ride, golf, the bird
   * chase, fishing, floor-is-lava, the drone, the pancake stack, the snowball fight, strawberry tag, Stormy's cat tree or Lobb Golf), with twin i going first. `extra` is the horse to ride, or
   * who to be in the chase ('cubby' or 'bird'), or the drone's map.
   */
  private startMinigame(event: keyof typeof GAME_OF, i: number, extra?: string | FlightMap): void {
    if (this.talking) return;
    this.talking = true;
    this.hintClock.rest();
    if (this.mapCam) this.toggleMap();
    for (const t of this.twins) {
      (t.sprite.body as Phaser.Physics.Arcade.Body | null)?.setVelocity(0, 0);
      t.animate(0, 0);
    }
    this.earnStickers([gameSticker(GAME_OF[event])]);
    bus.emit(event, i, extra);
  }

  /** New stickers for the book. Once the twins have the book, a little note says so. */
  private earnStickers(ids: readonly string[]): void {
    const fresh = stickerBook().earn(ids);
    if (fresh.length && stickerBookOpen((q) => this.quest.log.state(q), unlockAllOn())) bus.emit('sticker', STICKERS.filter((s) => fresh.includes(s.id)).map((s) => s.name));
  }

  /** The stickers the quests done so far have earned (services/stickers.ts). */
  private questStickers(): string[] {
    return stickersForQuests(this.quest.stage === 'done', this.scenario.pet, (q) => this.quest.log.state(q));
  }

  // ------------------------------------------------------------------ bikes
  /**
   * Two bikes parked at home just past the end of the driveway (or at a "bikes" marker, if a map
   * has one). Each is an ordinary sprite whose picture was drawn once in code (objects/bike.ts).
   * While someone rides it, the bike is moved to the rider's feet every frame and drawn just in
   * front of them, so the drawn person seems to sit on it; the rules are in services/bikes.ts.
   */
  private buildBikes(bubbleDepth: number): void {
    makeBikeTextures(this, [...BIKE_COLORS, ...PARENT_BIKE_COLORS]);
    const ground = this.blockers[0];
    const door = this.markers.get('home_door') ?? this.markers.get('spawn');
    if (!ground || !door) return;
    const driveway = tileNames.indexOf('driveway') + this.firstGid;
    const isDriveway = (x: number, y: number) => ground.getTileAt(x, y)?.index === driveway;
    const marker = this.markers.get('bikes');
    const tile = (v: Phaser.Math.Vector2) => ({ x: Math.floor(v.x / TILE), y: Math.floor(v.y / TILE) });
    const spots = marker
      ? [tile(marker), { x: tile(marker).x, y: tile(marker).y + 1 }]
      : parkingTiles(tile(door), (x, y) => !this.blockedTile(x, y) && !isDriveway(x, y), isDriveway);
    if (!spots) return;
    this.bikeSprites = spots.map((t, b) => {
      const x = t.x * TILE + TILE / 2;
      const y = t.y * TILE + TILE - 8;
      return this.add.sprite(x, y, bikeKey(b, 'side')).setOrigin(0.5, 1).setFlipX(b === 1).setDepth(y - 1);
    });
    // the "!" bobs like the others, but follows its bike (bikes get parked all over the map)
    this.bikeHints = this.bikeSprites.map(() =>
      this.add.text(0, 0, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(bubbleDepth));
  }

  /** Where each bike's wheels touch the ground (world pixels). */
  private bikePositions(): { x: number; y: number }[] {
    return this.bikeSprites.map((b) => ({ x: b.x, y: b.y }));
  }

  /** Twin i pressed Action by a bike or while riding: hop on or off (services/bikes.ts decides who). */
  private pressBike(i: number): void {
    const feet = this.twins.map((t, k) => ({ x: t.sprite.x, y: t.sprite.y + this.heights[k]! }));
    const changes = this.bikes.press(i, this.players, feet, this.bikePositions());
    for (const c of changes) {
      // A rider sits up on the seat: the picture is drawn RIDE_LIFT px higher by moving its origin
      // (the point at x, y) below the feet, and the body's offset moves down to match, so the feet
      // (the body) don't move at all.
      const s = this.twins[c.twin]!.sprite;
      s.setOrigin(0.5, 1 + (c.on ? RIDE_LIFT : 0) / s.height);
      (s.body as Phaser.Physics.Arcade.Body).setOffset(16, this.feetOffset(c.twin, this.heights[c.twin]!));
      if (c.on) continue; // updateBikes moves the bike under its rider
      // park it where the rider got off, standing on the ground (even if they hopped off mid-jump)
      // and turn it side on, the way a parked bike stands
      const p = feet[c.twin]!;
      const dir = this.twins[c.twin]!.dir;
      this.bikeSprites[c.bike]!.setTexture(bikeKey(c.bike, 'side')).setFlipX(dir === 'left').setPosition(p.x, p.y).setDepth(p.y - 1);
    }
    this.updateBikes();
    if (changes.length) bus.emit('bike', this.bikes.riding(i));
    if (this.bikes.riding(i)) this.earnStickers([gameSticker('bikes')]);
    if (!this.bikes.riding(i)) this.askedForRide = false; // off the bike: next time on, they can ask again
    // everyone off their bikes in the middle of the family ride: Mom and Dad go home instead of
    // waiting out on the street for riders who aren't coming
    if (this.ride && rideAbandoned(this.twins.map((_, k) => this.bikes.riding(k)))) this.endFamilyRide();
  }

  /** Keeps every ridden bike under its rider, turned the way they face, drawn just in front of them. */
  private updateBikes(): void {
    this.bikes.riders.forEach((rider, b) => {
      const sprite = this.bikeSprites[b];
      if (rider === undefined || !sprite) return;
      const twin = this.twins[rider]!;
      const { view, flip } = bikeView(twin.dir);
      sprite.setTexture(bikeKey(b, view)).setFlipX(flip).setPosition(twin.sprite.x, twin.sprite.y).setDepth(twin.sprite.depth + 0.1);
    });
  }

  // ------------------------------------------------------------------ family bike ride
  /**
   * Mom and Dad get their bikes out and Dad leads the way: along the streets to the nearest
   * roundabout, once around it and back home (services/family-ride.ts works out the route on the
   * road tiles). The parents are static physics bodies while they stand at home; for the ride their
   * bodies are switched off and they are moved by hand each frame, like the guiding pet.
   */
  private startFamilyRide(): void {
    const dadNpc = this.npcs.find((n) => n.id === 'parent');
    const momNpc = this.npcs.find((n) => n.id === 'parent2');
    const ground = this.blockers[0];
    if (!dadNpc || !momNpc || !ground || this.ride) return;
    const firstGid = this.firstGid;
    const roads = new Set(['road', 'road_line'].map((n) => tileNames.indexOf(n) + firstGid));
    const w = ground.layer.width;
    const h = ground.layer.height;
    const road = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && roads.has(ground.getTileAt(x, y)?.index ?? -1);
    const dad = dadNpc.ch.sprite;
    const start = nearestOpenTile(Math.floor(dad.x / TILE), Math.floor(dad.y / TILE), (x, y) => !road(x, y));
    if (!start) return;
    const tiles = rideRoute({ width: w, height: h, open: road }, findRoundabouts(w, h, road), start);
    if (!tiles.length) return;
    const homes = [dadNpc, momNpc].map((n) => new Phaser.Math.Vector2(n.ch.sprite.x, n.ch.sprite.y));
    // ride the middle of each road tile, then back to where Dad stood
    const route = [...tiles.map((t) => ({ x: t.x * TILE + TILE / 2, y: t.y * TILE + TILE - 16 })), { x: homes[0]!.x, y: homes[0]!.y }];
    const bikes = [dadNpc, momNpc].map((n, k) => {
      const s = n.ch.sprite;
      (s.body as Phaser.Physics.Arcade.StaticBody).enable = false; // the twins ride alongside, not into them
      s.setOrigin(0.5, 1 + RIDE_LIFT / s.height); // up on the seat, like the twins
      return this.add.sprite(s.x, s.y, bikeKey(BIKE_COLORS.length + k, 'side')).setOrigin(0.5, 1);
    });
    const momTrail = new Trail(200);
    momTrail.reset({ x: dad.x, y: dad.y }, { x: momNpc.ch.sprite.x, y: momNpc.ch.sprite.y });
    this.ride = { dad: new RideLeader(route, { x: dad.x, y: dad.y }), momTrail, bikes, homes };
    bus.emit('family-ride', true);
  }

  /** One frame of the ride: Dad rides on (or waits for the twins), Mom follows his trail, and once he is home she rides to her spot. */
  private updateFamilyRide(dtMs: number): void {
    const r = this.ride;
    const dadNpc = this.npcs.find((n) => n.id === 'parent');
    const momNpc = this.npcs.find((n) => n.id === 'parent2');
    if (!r || !dadNpc || !momNpc) return;
    const feet = this.twins.map((t, k) => ({ x: t.sprite.x, y: t.sprite.y + this.heights[k]! }));
    const dad = dadNpc.ch.sprite;
    const mom = momNpc.ch.sprite;
    const moved = r.dad.update(dtMs, feet);
    dad.setPosition(r.dad.pos.x, r.dad.pos.y);
    dadNpc.ch.animate(moved.x, moved.y);
    r.momTrail.push({ x: dad.x, y: dad.y }, PARENT_RIDE_SPEED / 60);
    // Mom rides a few bike lengths behind Dad; at the end she heads straight to her own spot
    const target = r.dad.done ? r.homes[1]! : r.momTrail.at(16);
    const dx = target.x - mom.x;
    const dy = target.y - mom.y;
    const len = Math.hypot(dx, dy);
    const step = Math.min(len, (PARENT_RIDE_SPEED * 1.3 * dtMs) / 1000);
    if (len > 0.5) mom.setPosition(mom.x + (dx / len) * step, mom.y + (dy / len) * step);
    momNpc.ch.animate(len > 1 ? dx : 0, len > 1 ? dy : 0);
    for (const [k, n] of [dadNpc, momNpc].entries()) {
      const { view, flip } = bikeView(n.ch.dir);
      r.bikes[k]!.setTexture(bikeKey(BIKE_COLORS.length + k, view)).setFlipX(flip).setPosition(n.ch.sprite.x, n.ch.sprite.y).setDepth(n.ch.sprite.y + 0.1);
    }
    if (r.dad.done && len <= 0.5) {
      const near = feet.some((f) => Phaser.Math.Distance.Between(f.x, f.y, dad.x, dad.y) <= 320);
      this.endFamilyRide();
      if (near) this.talk('bike_ride_end', dadNpc);
    }
  }

  /**
   * The ride is over, or cut short (the twins got off their bikes, a teleport, or a story scene where
   * the parents speak): their bikes are put away and they stand at home again.
   */
  private endFamilyRide(): void {
    const r = this.ride;
    if (!r) return;
    this.ride = undefined;
    for (const b of r.bikes) b.destroy();
    for (const [k, id] of (['parent', 'parent2'] as const).entries()) {
      const n = this.npcs.find((m) => m.id === id);
      if (n) this.standAtHome(n, r.homes[k]!);
    }
    bus.emit('family-ride', false);
  }

  /** Put Mom or Dad back in their place at home after they were out. */
  private standAtHome(n: Npc, home: { x: number; y: number }): void {
    const s = n.ch.sprite;
    s.setOrigin(0.5, 1);
    const body = s.body as Phaser.Physics.Arcade.StaticBody;
    body.enable = true;
    body.reset(home.x, home.y); // moves the picture there too, with the body at its feet
    n.ch.face('down');
    // they fade in at home rather than popping into place
    this.tweens.killTweensOf(s);
    s.setAlpha(0);
    this.tweens.add({ targets: s, alpha: 1, duration: 400 });
  }

  // ------------------------------------------------------------------ Mom and Dad start the snowball fight
  /**
   * The Christmas ending has brought the snow, and Mom and Dad are standing next to the twins with
   * an idea: a snowball fight. They start the quest themselves, wherever the twins are, so nobody
   * has to go and find them. Their bodies are off meanwhile, so they can't box a twin in.
   */
  private parentsVisit(): void {
    const lead = this.twins[this.leader].sprite;
    const taken = this.takenTiles();
    const used = new Set<string>();
    // not on the Christmas tree's foot either
    const byTree = (x: number, y: number) => this.parties.some(({ piece }) => piece && Math.hypot(piece.x - (x + 0.5) * TILE, piece.y - (y + 1) * TILE) < TILE * 1.5);
    const tx = Math.floor(lead.x / TILE);
    const ty = Math.floor((lead.y - 8) / TILE);
    const homes: NonNullable<typeof this.visiting> = [];
    for (const [k, id] of (['parent2', 'parent'] as const).entries()) {
      const n = this.npcs.find((m) => m.id === id);
      const open = nearestOpenTile(tx + 1 + k, ty, (x, y) => this.blockedTile(x, y) || taken(x, y) || used.has(`${x},${y}`) || byTree(x, y));
      if (!n || !open) continue;
      used.add(`${open.x},${open.y}`);
      const s = n.ch.sprite;
      homes.push({ n, home: { x: s.x, y: s.y } });
      (s.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      s.setPosition((open.x + 0.5) * TILE, (open.y + 1) * TILE - 8);
      n.ch.faceToward(lead.x, lead.y);
    }
    this.visiting = homes;
    const speak = () => {
      if (!this.visiting || !snowTalkDue(this.quest.log, this.looks.snow)) this.parentsGoHome();
      else if (this.talking) this.time.delayedCall(500, speak); // a twin was quicker with something else
      else this.talk(questKnot(SNOW_QUEST, 'offer'), homes[0]?.n);
    };
    this.time.delayedCall(900, speak);
  }

  /** They are back at home at once; a copy of each fades away where they stood. */
  private parentsGoHome(): void {
    for (const { n, home } of this.visiting ?? []) {
      const s = n.ch.sprite;
      const copy = this.add.sprite(s.x, s.y, s.texture.key, s.frame.name).setOrigin(0.5, 1).setDepth(s.depth);
      this.tweens.add({ targets: copy, alpha: 0, duration: 600, onComplete: () => copy.destroy() });
      this.standAtHome(n, home);
    }
    this.visiting = undefined;
  }

  /** Where Dad is on the ride: the index of the next point and how many there are (the e2e test reads it). */
  get familyRide(): { next: number; of: number } | undefined {
    return this.ride ? { next: this.ride.dad.next, of: this.ride.dad.route.length } : undefined;
  }

  /** A "!" over a parked bike when a twin who could hop on is close to it. */
  private showBikeHints(): void {
    const who = this.players === 1 ? [this.leader] : [0, 1];
    this.bikeSprites.forEach((b, k) => {
      const free = this.bikes.riders[k] === undefined;
      const close = free && this.open('bikes') && who.some((i) => {
        const s = this.twins[i]!.sprite;
        return !this.bikes.riding(i) && Phaser.Math.Distance.Between(s.x, s.y + this.heights[i]!, b.x, b.y) <= BIKE_REACH;
      });
      const bob = 6 * Math.sin((this.time.now / 400) * Math.PI);
      this.bikeHints[k]?.setPosition(b.x, b.y - BIKE_H - 30 + bob).setVisible(close);
    });
  }

  /**
   * The archery target in the big field: a round target on a wooden stand, drawn once into a
   * texture (Graphics.generateTexture) so it can be an ordinary sprite. Its foot blocks walking
   * like a person does, and a "!" bobs over it when a twin is close enough to play.
   */
  private buildArcheryTarget(bubbleDepth: number): void {
    const m = this.markers.get('archery');
    if (!m) return;
    const key = 'archery-target';
    if (!this.textures.exists(key)) {
      const g = this.make.graphics({}, false);
      g.lineStyle(6, 0x8a5a2b, 1).lineBetween(14, 94, 22, 40).lineBetween(50, 94, 42, 40);
      g.lineStyle(5, 0x6b4420, 1).lineBetween(32, 96, 32, 60);
      for (const ring of [...RINGS].reverse()) g.fillStyle(ring.color, 1).fillCircle(32, 36, 1 + ring.reach * 29);
      g.lineStyle(1.5, 0x2b2b33, 1).strokeCircle(32, 36, 30);
      g.generateTexture(key, 64, 98);
      g.destroy();
    }
    const x = m.x + TILE / 2;
    const y = m.y + TILE - 8;
    const s = this.physics.add.staticSprite(x, y, key).setOrigin(0.5, 1).setDepth(y);
    // refreshBody() fits the body to the whole picture (after the origin moved), so it comes first;
    // then the body shrinks to the stand's foot, and the twins can walk behind the target
    s.refreshBody();
    (s.body as Phaser.Physics.Arcade.StaticBody).setSize(44, 18).setOffset(10, 80);
    for (const t of this.twins) this.physics.add.collider(t.sprite, s);
    this.archeryTarget = new Phaser.Math.Vector2(x, y);
    this.archeryHint = this.add.text(x, y - 120, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(bubbleDepth);
    this.tweens.add({ targets: this.archeryHint, y: y - 132, duration: 400, yoyo: true, repeat: -1 });
  }

  /**
   * Olivia's snow fort: a picture drawn in code (objects/snow-fort.ts) whose foot blocks walking,
   * like the archery target. showSnowFort() puts it up when the snow comes and away when it goes.
   */
  private buildSnowFort(at: Phaser.Math.Vector2, bubbleDepth: number): void {
    makeSnowTextures(this);
    const { x } = at;
    const y = at.y + TILE / 2 - 8;
    const s = this.physics.add.staticImage(x, y, SNOW_FORT).setOrigin(0.5, 1).setDepth(y);
    s.refreshBody(); // before the body shrinks to the foot, as for the archery target
    s.body.setSize(FORT_W - 24, FORT_FOOT).setOffset(12, FORT_H - FORT_FOOT);
    for (const t of this.twins) this.physics.add.collider(t.sprite, s);
    this.fort = s;
    this.fortHint = this.add.text(x, y - FORT_H - 14, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(bubbleDepth);
    this.tweens.add({ targets: this.fortHint, y: y - FORT_H - 26, duration: 400, yoyo: true, repeat: -1 });
    this.showSnowFort(false);
  }

  private showSnowFort(on: boolean): void {
    const f = this.fort;
    if (!f) return;
    f.setVisible(on);
    f.body.enable = on;
    if (!on) {
      this.fortHint?.setVisible(false);
      return;
    }
    // anyone standing right where it goes up steps out in front of it
    for (const { sprite } of this.twins) {
      if (Math.abs(sprite.x - f.x) < FORT_W / 2 + 16 && sprite.y > f.y - FORT_FOOT - 8 && sprite.y < f.y + 24) {
        (sprite.body as Phaser.Physics.Arcade.Body).reset(sprite.x, f.y + 28);
      }
    }
  }

  /**
   * The fishing sign on the bank of the creek, with a bucket at its foot: a picture drawn in code
   * (objects/silly-fish.ts). Like the archery target, its foot blocks walking and a "!" bobs over
   * it. Now and then a fish jumps out of the water beside it.
   */
  private buildFishingSign(at: Phaser.Math.Vector2, ground: Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer, bubbleDepth: number): void {
    makeFishTextures(this);
    const { x } = at;
    const y = at.y + TILE / 2 - 8;
    const s = this.physics.add.staticSprite(x, y, FISHING_SIGN).setOrigin(0.5, 1).setDepth(y);
    s.refreshBody(); // before the body shrinks to the foot, as for the archery target
    (s.body as Phaser.Physics.Arcade.StaticBody).setSize(64, 16).setOffset((SIGN_W - 64) / 2, SIGN_H - 16);
    for (const t of this.twins) this.physics.add.collider(t.sprite, s);
    this.fishingSign = new Phaser.Math.Vector2(x, y);
    this.fishingHint = this.add.text(x, y - 116, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(bubbleDepth);
    this.tweens.add({ targets: this.fishingHint, y: y - 128, duration: 400, yoyo: true, repeat: -1 });

    // the jumping fish, over the first water with more water beyond it
    const water = tileNames.indexOf('water') + this.firstGid;
    const [tx, ty] = [Math.floor(at.x / TILE), Math.floor(at.y / TILE)];
    const wet = (dx: number) => ground.getTileAt(tx + dx, ty)?.index === water;
    const side = [1, 2, 3, -1, -2, -3].find((dx) => wet(dx) && wet(dx + Math.sign(dx)));
    if (side === undefined) return;
    const dir = Math.sign(side);
    const from = (tx + side) * TILE + TILE / 2;
    const jumper = this.add.image(from, at.y, fishKey('giggle')).setScale(0.4).setFlipX(dir < 0).setDepth(at.y).setVisible(false);
    this.tweens.addCounter({
      from: 0, to: 1, duration: 900, repeat: -1, repeatDelay: 4200,
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        jumper.setVisible(t > 0 && t < 1).setAngle(dir * (t * 120 - 60));
        jumper.setPosition(from + dir * TILE * t, at.y + 10 - 70 * 4 * t * (1 - t));
      },
    });
  }

  /**
   * The back deck: flat boards with a landing pad, drawn once in code (objects/drone.ts) and laid on
   * the lawn right behind the house, with the drone waiting on the pad. The twins walk over it.
   */
  private buildDeck(at: Phaser.Math.Vector2, bubbleDepth: number): void {
    makeDroneTextures(this);
    const { x } = at;
    const y = at.y - TILE / 2; // two tiles deep: `at` is the middle of the front one
    // under anyone standing on it: a twin's depth is the y of their feet, and the deck's is its back edge
    this.add.image(x, y, DECK).setDepth(y - TILE);
    this.deck = new Phaser.Math.Vector2(x, y);
    this.drone = this.add.image(x, y + 26, DRONE).setOrigin(0.5, 1).setDepth(y + 8);
    this.droneHint = this.add.text(x, y - 60, '!', { fontFamily: 'sans-serif', fontSize: '36px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000', 8).setVisible(false).setDepth(bubbleDepth);
    this.tweens.add({ targets: this.droneHint, y: y - 72, duration: 400, yoyo: true, repeat: -1 });
  }

  /**
   * Send the drone up. The HUD flies it and says where it is ('drone-view'); this scene only lets go
   * of the twins with its camera and points it there, so the view is the real neighborhood.
   */
  private flyDrone(i: number): void {
    if (this.talking || !this.deck) return;
    const b = this.physics.world.bounds;
    this.cameras.main.stopFollow();
    this.drone?.setVisible(false);
    this.droneHint?.setVisible(false);
    for (const n of this.npcs) n.bubble.setVisible(false); // no "!" in the photos
    this.startMinigame('drone-open', i, { start: { x: this.deck.x, y: this.deck.y }, width: b.width, height: b.height, subjects: this.droneSubjects });
  }

  /** The drone is back on its pad: the camera goes back to the twins. */
  private landDrone(): void {
    const target = this.camTarget ?? this.twins[this.leader].sprite;
    this.drone?.setVisible(true);
    this.cameras.main.setZoom(1).centerOn(target.x, target.y).startFollow(target, true, 0.15, 0.15);
  }

  /**
   * The trampoline in the neighbor's backyard: a round black mat in a blue safety pad on short
   * legs, drawn once into a texture like the archery target. It lies flat on the lawn, so it
   * doesn't block walking: its depth is the mat's top edge, so a twin standing on it (feet lower
   * down the screen) draws in front of it. updateJump() does the bouncing.
   */
  private buildTrampoline(): void {
    const m = this.markers.get('trampoline');
    if (!m) return;
    const mat = matAt(Math.floor(m.x / TILE), Math.floor(m.y / TILE), TILE);
    const key = 'trampoline';
    const w = Math.ceil(mat.rx * 2 + 24);
    const cx = w / 2;
    const cy = mat.ry + 12;
    const h = Math.ceil(cy + mat.ry + 34);
    if (!this.textures.exists(key)) {
      const g = this.make.graphics({}, false);
      // legs: a few W-shaped steel legs showing under the front of the frame
      g.lineStyle(4, 0x5b6170, 1);
      for (const f of [-0.75, -0.25, 0.25, 0.75]) {
        const lx = cx + f * mat.rx;
        const top = cy + mat.ry * Math.sqrt(1 - f * f);
        g.lineBetween(lx - 8, h - 2, lx, top).lineBetween(lx + 8, h - 2, lx, top);
      }
      // the frame's padding, a darker edge for its side, then the black mat with a stitched ring
      g.fillStyle(0x1f5fa8, 1).fillEllipse(cx, cy + 6, mat.rx * 2 + 22, mat.ry * 2 + 22);
      g.fillStyle(0x3a86ff, 1).fillEllipse(cx, cy, mat.rx * 2 + 22, mat.ry * 2 + 22);
      g.fillStyle(0xbfc6d4, 1).fillEllipse(cx, cy, mat.rx * 2 + 2, mat.ry * 2 + 2);
      g.fillStyle(0x1c1f27, 1).fillEllipse(cx, cy, mat.rx * 2 - 6, mat.ry * 2 - 6);
      g.lineStyle(2, 0x3a3f4c, 1).strokeEllipse(cx, cy, mat.rx * 1.4, mat.ry * 1.4);
      g.lineStyle(2, 0x9cc3ff, 0.7).strokeEllipse(cx, cy - 2, mat.rx * 2 + 16, mat.ry * 2 + 16);
      g.generateTexture(key, w, h);
      g.destroy();
    }
    this.add.image(mat.x, mat.y, key).setOrigin(cx / w, cy / h).setDepth(mat.y - mat.ry);
    this.trampoline = mat;
  }

  private afterReading(): void {
    this.talking = false;
    this.dialogueEndFrame = this.game.loop.frame; // the press that closed the book does nothing else
  }

  private afterDialogue(knot: string, outcome = ''): void {
    this.talking = false;
    this.neighbors?.release(); // a neighbor who stopped to chat walks on
    this.dialogueEndFrame = this.game.loop.frame;
    const q = this.quest;
    const who = this.talkingTo;
    this.talkingTo = undefined;
    if (knot === questKnot('golf', 'invite')) {
      // Dad's golf invite: off to the course or to Lobb Golf (or "maybe later")
      if (outcome === 'course') this.startMinigame('golf-open', this.leader);
      if (outcome === 'topgolf') this.startMinigame('topgolf-open', this.leader);
      return;
    }
    if ([questKnot('pancakes', 'invite'), questKnot('garden', 'invite'), questKnot('garden', 'locked')].includes(knot)) {
      // Mom's pancake stack or strawberry tag (or "maybe later")
      if (outcome === 'stack') this.startMinigame('pancakes-open', this.leader);
      if (outcome === 'tag') this.startMinigame('garden-open', this.leader);
      return;
    }
    if (knot === questKnot('cattree', 'invite')) {
      // Stormy's cat tree (or just pet her)
      if (outcome === 'climb') this.startMinigame('cat-tree-open', this.leader);
      return;
    }
    if (knot === questKnot('bird', 'invite')) {
      // Cubby's bird chase: play as Cubby or as the bird (or just pet her)
      if (isChaseRole(outcome)) this.startMinigame('bird-chase-open', this.leader, outcome);
      return;
    }
    if (knot.startsWith('q_')) {
      // a side quest: an offer starts it; a "talk to" step is done once the talk is over
      const offered = /^q_(.+)_offer$/.exec(knot);
      if (offered) {
        q.log.start(offered[1]!);
        if (this.visiting) {
          q.log.follow(offered[1]); // they came all this way: it is what the twins do next
          this.parentsGoHome();
        }
        this.questChanged([]);
      } else if (who) {
        // only the quest this talk was about: another one may be waiting to talk to the same person
        this.questChanged(q.log.handle({ type: 'talked', who }, /^q_([^_]+)_/.exec(knot)?.[1]));
      }
      return;
    }
    if (knot === 'intro') {
      if (isRoute(outcome)) q.choose(outcome, this.scenario.goals); // where the twins said they would look first
      q.handle({ type: 'talked', who: 'parent' });
    }
    else if (knot === 'parent2') q.handle({ type: 'talked', who: 'parent' });
    else if (knot === 'friend1' || knot === 'friend2' || knot === 'friend3' || knot === 'parent') q.handle({ type: 'talked', who: knot });
    else if (knot === 'reunion') {
      q.handle({ type: 'found_pet' });
      this.petFollowing = true;
      const pet = this.pets[this.scenario.pet].sprite;
      this.trail.reset({ x: this.twins[this.leader].sprite.x, y: this.twins[this.leader].sprite.y }, { x: pet.x, y: pet.y });
      const g = this.scenario.guide;
      if (g) this.pets[g.pet].sprite.anims.play(PETS[g.pet].restAnim);
    } else if (knot === 'bike_ride') {
      this.startFamilyRide();
    } else if (knot === 'home_end') {
      q.handle({ type: 'reached', marker: 'home_door' });
      this.save();
      this.cameras.main.fadeOut(900);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('end'));
      return;
    }
    this.refreshStage();
  }

  /** Show what the current stage needs: the sparkling clue, or the lost pet and its guide. */
  private refreshStage(): void {
    const stage: Stage = this.quest.stage;
    this.earnStickers(this.questStickers());
    for (const [key, s] of this.clues) s.setVisible(this.quest.canPick(key));
    const lost = this.pets[this.scenario.pet].sprite;
    if (stage === 'find_pet' && !lost.visible) {
      lost.setVisible(true).setFrame(PETS[this.scenario.pet].restFrame);
      this.startGuide();
    }
    for (const [id, { quest, sprite }] of this.questItemSprites) {
      const st = this.quest.log.step(quest);
      sprite.setVisible(st?.when.type === 'picked' && st.when.item === id);
    }
    this.showParties();
    bus.emit('quest-updated', stage);
    this.sendGoal();
    this.save();
  }

  /** Tell the HUD the goal line and the quest list (names still in braces; the HUD fills them in). */
  private sendGoal(): void {
    const log = this.quest.log;
    let goal: string;
    if (this.quest.stage !== 'done') goal = goalFor(this.scenario, this.quest.stage, STAGES[this.quest.stage].goal);
    else {
      const t = log.tracked();
      const st = t && log.step(t.id);
      const n = t && log.count(t.id);
      goal = st ? `${st.goal}${n && n.need > 1 ? ` (${n.have} of ${n.need})` : ''}` : log.quests.some((d) => log.state(d.id) === 'available')
        ? 'Explore! Look for a ! over someone' : 'Explore the neighborhood!';
    }
    const lines: QuestLine[] = [];
    const tracked = log.tracked()?.id;
    for (const d of log.quests) {
      const state = log.state(d.id);
      const id = d.id;
      if (state === 'active') lines.push({ id, title: d.title, state, note: log.step(d.id)?.goal ?? '', tracked: id === tracked });
      else if (state === 'done') lines.push({ id, title: d.title, state, note: '' });
      else if (state === 'available' && this.quest.stage === 'done' && d.giver) lines.push({ id, title: d.title, state, note: `talk to ${giverNames(d)}` });
    }
    bus.emit('quest-goal', goal, lines);
  }

  /**
   * The guiding pet steps out at its starting place (next to Olivia, or Lilly from home) and
   * works out its walk to the hiding place along open ground, so it goes around houses.
   */
  private startGuide(): void {
    const g = this.scenario.guide;
    const from = this.spots.get('guide_from');
    const to = this.spots.get('guide_to');
    if (!g || !from || !to) return;
    const sprite = this.pets[g.pet].sprite;
    sprite.anims.stop();
    sprite.setPosition(from.x, from.y + 16).setVisible(true);
    const tile = (v: Phaser.Math.Vector2): TilePos => ({ x: Math.floor(v.x / TILE), y: Math.floor(v.y / TILE) });
    const path = corners(findPath(this.walkGrid(), tile(from), tile(to)));
    this.guidePath = (path.length ? path : [tile(to)]).map((t) => new Phaser.Math.Vector2(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2 + 16));
    this.guideStep = 0;
  }

  /** The guiding pet walks its path, but waits whenever the twins fall behind. */
  private leadTheWay(dtMs: number): void {
    const g = this.scenario.guide;
    if (!g || this.talking) return;
    const pet = this.pets[g.pet];
    const s = pet.sprite;
    const next = this.guidePath[this.guideStep];
    const lead = this.twins[this.leader].sprite;
    const close = Phaser.Math.Distance.Between(s.x, s.y, lead.x, lead.y) < GUIDE_WAIT;
    if (next && close) {
      const step = new Phaser.Math.Vector2(next.x - s.x, next.y - s.y);
      const len = step.length();
      const move = (GUIDE_SPEED * dtMs) / 1000;
      if (len <= move) {
        s.setPosition(next.x, next.y);
        this.guideStep++;
      } else {
        step.setLength(move);
        s.x += step.x;
        s.y += step.y;
      }
      pet.animate(step.x, step.y);
    } else if (s.anims.currentAnim?.key !== PETS[g.pet].restAnim || !s.anims.isPlaying) {
      s.anims.play(PETS[g.pet].restAnim);
    }
  }

  /** True once the guiding pet has walked its whole path (or there is no guide). */
  private guideArrived(): boolean {
    return !this.scenario.guide || this.guideStep >= this.guidePath.length;
  }

  // ------------------------------------------------------------------ places
  private walkGridCache?: Grid;

  /** Open tiles (nothing that blocks walking). Gates count as open: they can be opened. */
  private walkGrid(): Grid {
    if (this.walkGridCache) return this.walkGridCache;
    const layer = this.blockers[0]!;
    this.walkGridCache = {
      width: layer.layer.width,
      height: layer.layer.height,
      open: (x, y) => !this.blockers.some((l) => l.getTileAt(x, y)?.collides ?? false),
    };
    return this.walkGridCache;
  }

  /**
   * Returns a function that turns a scenario Spot into a world position on open ground that the
   * twins can walk to from the front door. Clues also keep clear of fences, gates and walls.
   */
  private placeSpots(
    map: Phaser.Tilemaps.Tilemap,
    layers: (Phaser.Tilemaps.TilemapLayer | Phaser.Tilemaps.TilemapGPULayer)[],
    spawn: Phaser.Math.Vector2,
  ): (spot: Spot, clear: boolean) => Phaser.Math.Vector2 {
    this.walkGridCache = undefined;
    const walk = this.walkGrid();
    const toTile = (v: Phaser.Math.Vector2): TilePos => ({ x: Math.floor(v.x / TILE), y: Math.floor(v.y / TILE) });
    const markers = new Map<string, TilePos>([...this.markers].map(([k, v]) => [k, toTile(v)]));
    const firstGid = map.tilesets[0]?.firstgid ?? 1;
    const cells: { name: string; x: number; y: number }[] = [];
    for (const l of layers) {
      l.forEachTile((t) => {
        const name = t.index >= firstGid ? tileNames[t.index - firstGid] : undefined;
        if (name) cells.push({ name, x: t.x, y: t.y });
      });
    }
    const props = propTiles(cells);
    this.droneSubjects = findSubjects(cells, this.markers, new Map([...(this.herd ? [['pasture', this.herd.area] as const] : [])]));
    // the little free library: remember the foot of the box (the middle of its bottom edge)
    const lib = spotTile({ prop: 'library' }, markers, props);
    this.library = lib && new Phaser.Math.Vector2(lib.x * TILE + TILE / 2, lib.y * TILE);
    // the basketball court: its picture tiles are court_<row>_<col>
    this.court = courtArea(props.get('court'));
    // the playground's slide: the middle of the playset's foot
    const slide = spotTile({ prop: 'playset' }, markers, props);
    this.slide = slide && new Phaser.Math.Vector2(slide.x * TILE + TILE / 2, slide.y * TILE);
    // clues stay off gate tiles too (they are walkable, but a gate swings there)
    const clearGrid: Grid = { ...walk, open: (x, y) => walk.open(x, y) && !this.closedGateTiles.has(`${x},${y}`) };
    const ok = reachable(walk, toTile(spawn));
    const fallback = toTile(spawn);
    return (spot, clear) => {
      const want = spotTile(spot, markers, props) ?? fallback;
      const t = nearestSpot(clear ? clearGrid : walk, want, ok, clear) ?? want;
      return new Phaser.Math.Vector2(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2);
    };
  }

  // ------------------------------------------------------------------ jump
  /** Raises twin i's picture by its jump height and returns where its feet touch the ground. */
  private updateJump(i: number, dtMs: number): number {
    const s = this.twins[i]!.sprite;
    const jump = this.jumps[i]!;
    const before = this.heights[i]!;
    const groundY = s.y + before;
    const bounce = this.bounces[i]!;
    if (this.talking && (jump.airborne || bounce.airborne)) this.landNow(i);
    let h: number;
    if (jump.airborne || !this.trampoline) {
      const wasUp = jump.airborne;
      h = jump.update(dtMs, this.underFeet(i, (t) => this.lowTiles.has(t)));
      if (wasUp && !jump.airborne) this.landNow(i); // touched down: back on the ground, and out of any fence
    } else {
      // on the trampoline (or still in the air from it): bounce instead of walking flat
      const r = bounce.update(dtMs, !this.talking && this.onTrampoline(i));
      if (r.takeOff) bus.emit('bounced', r.takeOff);
      h = r.height;
    }
    const now = this.heights[i]!;
    if (h !== now) {
      // lift the picture and push the body's offset down by the same amount: the body (the
      // feet, which is what collides) stays exactly where it was
      s.y -= h - now;
      (s.body as Phaser.Physics.Arcade.Body).setOffset(16, this.feetOffset(i, h));
      if (this.players === 1) this.cameras.main.setFollowOffset(0, -h);
      this.heights[i] = h;
    }
    const shadow = this.shadows[i]!;
    shadow.setVisible(h > 0);
    if (h > 0) {
      const k = jump.airborne ? 1 - (0.4 * h) / jump.peak : 1 - (0.5 * h) / BOUNCE_HEIGHTS[MAX_LEVEL];
      shadow.setPosition(s.x, groundY - 4).setScale(k).setDepth(groundY - 1);
    }
    return groundY;
  }

  /**
   * Where the physics body (the feet) sits in twin i's picture, with the picture raised `h` px by a
   * jump and by RIDE_LIFT on a bike: raising the picture pushes the body down by the same amount.
   */
  private feetOffset(i: number, h: number): number {
    return 74 + h + (this.bikes.riding(i) ? RIDE_LIFT : 0);
  }

  /**
   * Jump pressed for twin i. On the trampoline it asks for a big bounce (or a higher one, pressed
   * just before landing); anywhere else it is an ordinary hop.
   */
  private pressJump(i: number): void {
    const bounce = this.bounces[i]!;
    if (bounce.airborne || this.onTrampoline(i)) {
      const level = bounce.press(this.onTrampoline(i));
      if (level) {
        bus.emit('bounced', level);
        this.earnStickers([gameSticker('trampoline')]);
      }
      return;
    }
    if (this.jumps[i]!.start()) bus.emit('jumped');
  }

  /** Whether twin i's feet (its physics body, which a jump or a bounce never moves) are on the trampoline's mat. */
  private onTrampoline(i: number): boolean {
    const b = this.twins[i]?.sprite.body as Phaser.Physics.Arcade.Body | undefined;
    return !!this.trampoline && !!b && this.open('trampoline') && onMat(this.trampoline, b.center.x, b.center.y);
  }

  /** Tells the audio director when the big bounces begin and when the twins are off the mat again. The little hops of just walking across don't count. */
  private tellBouncing(): void {
    const on = this.bounces.some((b) => (this.bouncing ? b.airborne : b.level > 0));
    if (on === this.bouncing) return;
    this.bouncing = on;
    bus.emit('trampoline', on);
  }

  /** The leader's bounce level on the trampoline, 0 to MAX_LEVEL (the e2e test reads it). */
  get bounceLevel(): number {
    return this.bounces[this.leader]!.level;
  }

  /** The leader's jump height (the e2e test reads it). */
  get jumpHeight(): number {
    return this.heights[this.leader]!;
  }

  /** Is any tile under twin i's feet (the physics body, shrunk by a pixel) one that collides and passes the test? */
  private underFeet(i: number, test: (index: number) => boolean): boolean {
    const b = this.twins[i]!.sprite.body as Phaser.Physics.Arcade.Body;
    return this.touches({ x: b.x, y: b.y, w: b.width, h: b.height }, test);
  }

  /** The same for a pair of feet anywhere (a box in world pixels). */
  private touches(box: Box, test: (index: number) => boolean): boolean {
    const feet: Box = { x: box.x + 1, y: box.y + 1, w: box.w - 2, h: box.h - 2 };
    const x0 = Math.floor(feet.x / TILE), x1 = Math.floor((feet.x + feet.w) / TILE);
    const y0 = Math.floor(feet.y / TILE), y1 = Math.floor((feet.y + feet.h) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        for (const l of this.blockers) {
          const t = l.getTileAt(tx, ty);
          if (!t?.collides || !test(t.index)) continue;
          // a fence only counts where its thin blocking strip is, not anywhere in its tile
          const shape = this.fenceTiles.has(t.index) ? fenceShape(tileNames[t.index - this.firstGid] ?? '', TILE) : undefined;
          if (!shape || shape.some((p) => overlaps(feet, { ...p, x: p.x + tx * TILE, y: p.y + ty * TILE }))) return true;
        }
      }
    }
    return false;
  }

  /**
   * A jump that comes down inside a fence (it ran out of glide against a wall, or a conversation
   * or a swap cut it short) puts the twin on the nearest open spot instead.
   */
  private unstick(i: number): void {
    if (!this.underFeet(i, () => true)) return;
    const b = this.twins[i]!.sprite.body as Phaser.Physics.Arcade.Body;
    const open = nearestOpenTile(Math.floor(b.center.x / TILE), Math.floor(b.center.y / TILE), (x, y) => this.blockedTile(x, y));
    if (!open) return;
    b.reset(open.x * TILE + TILE / 2, open.y * TILE + TILE - 4);
  }

  /** Puts twin i (the leader if not given) back on the ground at once (before a swap or a teleport). */
  private landNow(i: number = this.leader): void {
    const jump = this.jumps[i]!;
    const h = this.heights[i]!;
    const wasUp = jump.airborne || h > 0;
    jump.land();
    this.bounces[i]!.land();
    const s = this.twins[i]!.sprite;
    if (h) {
      s.y += h;
      (s.body as Phaser.Physics.Arcade.Body).setOffset(16, this.feetOffset(i, 0));
    }
    this.heights[i] = 0;
    if (this.players === 1) this.cameras.main.setFollowOffset(0, 0);
    this.shadows[i]!.setVisible(false);
    if (wasUp) this.unstick(i);
  }

  // ------------------------------------------------------------------ seasonal looks
  /**
   * Put the snow and the Christmas lights on or take them off (services/looks.ts says which are
   * on). It works while the menu has this scene paused, so the change shows behind the menu. The snow fort and the quests that need a look come and go with it.
   * Returns true when something changed.
   */
  private applyLooks(): boolean {
    const { snow, lights } = { snow: lookOn('snow'), lights: lookOn('lights') };
    if (snow !== this.looks.snow) {
      const plain = this.textures.get('tiles');
      const picture = snow ? snowyTiles(this) : plain;
      this.tileset.setImage(picture);
      for (const f of this.fencePictures) {
        const { name, cutX, cutY, cutWidth, cutHeight } = f.frame;
        if (!picture.has(name)) picture.add(name, 0, cutX, cutY, cutWidth, cutHeight);
        f.setTexture(snow ? SNOWY_TILES : 'tiles', name);
      }
      this.groundStreamer?.setSnow(snow);
      this.snowfall?.destroy();
      this.snowfall = snow ? new Snowfall(this, overheadDepths(this.physics.world.bounds.height).above + 2) : undefined;
      this.snowfall?.update(this.time.now);
      if (this.snowfall) this.mapCam?.ignore(this.snowfall.picture);
    }
    if (snow !== this.looks.snow || lights !== this.looks.lights) this.holiday.show(lights, snow);
    const changed = snow !== this.looks.snow || lights !== this.looks.lights;
    if (snow !== this.looks.snow) this.showSnowFort(snow);
    this.looks = { snow, lights };
    this.restQuests();
    this.passTime(this.time.now, 0);
    return changed;
  }

  /** A quest that needs a seasonal look rests while that look is off, and keeps its place. */
  private restQuests(): void {
    for (const q of SIDE_QUESTS) if (q.look) this.quest.log.rest(q.id, !this.looks[q.look]);
  }

  /** The sun goes on its way, and what glows after dark with it. */
  private passTime(time: number, dtMs: number): void {
    const sky = passTime(dtMs);
    this.dark = isNight(sky);
    this.night.update(sky);
    this.holiday.update(time, sky.dark);
  }

  /** Tells the HUD when it gets dark or light, and when the flashlight its button is for goes on or off. */
  private tellLights(): void {
    const dark = this.night.dark > 0;
    const on = flashlightOn(this.players === 1 ? this.leader : this.controls.toucher);
    if (this.lightTold === `${dark} ${on}`) return;
    this.lightTold = `${dark} ${on}`;
    bus.emit('flashlights', dark, on);
  }

  /** Where a reindeer or a snowman may stand: grass with nothing on it, a little away from anyone and anything to find. */
  private lawnTiles(ground: LayerOf, solid: LayerOf, above: LayerOf): (x: number, y: number) => boolean {
    const grass = new Set(['grass', 'grass_flowers'].map((n) => tileNames.indexOf(n) + this.firstGid));
    const keep = [
      ...this.spots.values(), ...this.markers.values(), ...this.npcs.map((n) => n.ch.sprite), ...PET_IDS.map((id) => this.pets[id].sprite),
      ...[...this.questItemSprites.values()].map((q) => q.sprite), ...this.parties.map((p) => p.at), ...this.bikeSprites,
      ...(this.fishingSign ? [this.fishingSign] : []), ...(this.fort ? [this.fort] : []), ...(this.deck ? [this.deck] : []), ...(this.library ? [this.library] : []),
    ].map(({ x, y }) => ({ x, y }));
    return (x, y) => {
      const none = (l: LayerOf) => !l.getTileAt(x, y);
      if (!grass.has(ground.getTileAt(x, y)?.index ?? -1) || !none(solid) || !none(above)) return false;
      // a gate in a fence is open ground with a gate standing on it
      if (this.closedGateTiles.has(`${x},${y}`)) return false;
      return keep.every((k) => Math.hypot(k.x - (x + 0.5) * TILE, k.y - (y + 0.5) * TILE) > TILE * 1.6);
    };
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
    if (this.talking) return;
    const cam = this.cameras.add(0, 0, 1, 1).setBackgroundColor('#1d1b2e').setRoundPixels(true);
    cam.ignore([this.guide, ...this.holiday.hidden, ...this.night.hidden, ...(this.snowfall ? [this.snowfall.picture] : []), ...this.npcs.map((n) => n.bubble), ...(this.doorHint ? [this.doorHint] : []), ...(this.libraryHint ? [this.libraryHint] : []), ...(this.courtHint ? [this.courtHint] : []), ...(this.archeryHint ? [this.archeryHint] : []), ...(this.rideHint ? [this.rideHint] : []), ...(this.chaseHint ? [this.chaseHint] : []), ...(this.treeHint ? [this.treeHint] : []), ...(this.keyHint ? [this.keyHint] : []), ...(this.fishingHint ? [this.fishingHint] : []), ...(this.lavaHint ? [this.lavaHint] : []), ...(this.fortHint ? [this.fortHint] : []), ...(this.droneHint ? [this.droneHint] : []), ...this.parties.flatMap((p) => (p.hint ? [p.hint] : []))]);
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
    if (target) {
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

  // ------------------------------------------------------------------ fences
  /** Is the twin with this sprite in the air? */
  private airborne(sprite: unknown): boolean {
    const i = this.twins.findIndex((t) => t.sprite === sprite);
    if (this.players === 1 && i === 1 - this.leader) return this.twinHop.airborne;
    return this.jumps[i]?.airborne ?? false;
  }

  /** The tileset's first tile number (the map stores a tile's place in the tile list plus this). */
  private get firstGid(): number {
    return this.solidMap?.tilesets[0]?.firstgid ?? 1;
  }

  /**
   * Fences block only a thin strip along their foot (see services/fences.ts), so the twins can walk
   * right up to one and along behind it. Each run of fence becomes one static physics body (a
   * "zone": an invisible rectangle). Face-on fence tiles also come off the tile layer and become
   * images whose depth is the line where the boards meet the ground: the scene draws objects in
   * depth order, and the twins' depth is the y of their feet, so a twin behind a fence is drawn
   * under it (the boards hide their legs) and a twin in front is drawn over it. The little library
   * works the same way: its post is a thin tile, and the box on top (from the layer that draws
   * over everyone) is sorted with the post.
   */
  private buildFences(map: Phaser.Tilemaps.Tilemap, tiles: Phaser.Tilemaps.Tileset, solid: LayerOf, above: LayerOf): void {
    this.solidMap = map;
    const firstGid = this.firstGid;
    this.fenceTiles = new Set(tileNames.flatMap((name, i) => (isThin(name) ? [i + firstGid] : [])));
    const texture = this.textures.get('tiles');
    // takes a tile off its layer and draws it as a picture sorted by `depth`
    const stand = (t: Phaser.Tilemaps.Tile, depth: number) => {
      const frame = `tile${t.index}`;
      if (!texture.has(frame)) {
        const at = tiles.getTileTextureCoordinates(t.index) as { x: number; y: number } | null;
        if (!at) return;
        texture.add(frame, 0, at.x, at.y, TILE, TILE);
      }
      this.fencePictures.push(this.add.image(t.x * TILE, t.y * TILE, 'tiles', frame).setOrigin(0, 0).setDepth(depth));
      t.setVisible(false);
    };
    const low: Box[] = [];
    const high: Box[] = [];
    solid.forEachTile((t) => {
      if (!this.fenceTiles.has(t.index)) return;
      const name = tileNames[t.index - firstGid]!;
      // Phaser only checks the "faces" of a colliding tile that border open ground; the side
      // shared with this fence was left off because the fence counted as solid. The fence is
      // now mostly walkable, so turn those faces of solid neighbors (a house, a hedge) back on.
      const n = (dx: number, dy: number) => {
        const o = solid.getTileAt(t.x + dx, t.y + dy);
        return o?.collides && !this.fenceTiles.has(o.index) ? o : undefined;
      };
      const [l, r, u, d] = [n(-1, 0), n(1, 0), n(0, -1), n(0, 1)];
      if (l) l.faceRight = true;
      if (r) r.faceLeft = true;
      if (u) u.faceBottom = true;
      if (d) d.faceTop = true;
      const list = this.lowTiles.has(t.index) ? low : high;
      for (const p of fenceShape(name, TILE) ?? []) list.push({ ...p, x: p.x + t.x * TILE, y: p.y + t.y * TILE });
      const foot = fenceDepth(t.y * TILE, TILE);
      if (name === LIBRARY_POST) {
        const box = above.getTileAt(t.x, t.y - 1);
        if (box && tileNames[box.index - firstGid] === LIBRARY_BOX) stand(box, foot);
      } else if (!isFaceOn(name)) return; // an edge-on run is a strip on the ground: it stays under everyone
      stand(t, foot);
    });
    for (const [boxes, jumpable] of [[low, true], [high, false]] as const) {
      const group = this.physics.add.staticGroup();
      for (const b of mergeBoxes(boxes)) {
        const zone = this.add.zone(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h);
        group.add(zone);
      }
      // in the air, a twin clears a low fence
      for (const t of this.twins) this.physics.add.collider(t.sprite, group, undefined, (s) => !(jumpable && this.airborne(s)));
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
        // a gate across the screen sorts with the twins like the fence around it
        if (!c.side) sprite.setDepth(fenceDepth(c.y * TILE, TILE));
        // a double gate opens from both outer posts: the right-hand half is the left one mirrored
        if (!c.side && gate.cells.length > 1 && k === gate.cells.length - 1) sprite.setFlipX(true);
        // a closed gate blocks the same thin strip as the fence it stands in
        const box = fenceShape(c.side ? 'gate_v' : 'gate', TILE)![0]!;
        const zone = this.add.zone(c.x * TILE + box.x + box.w / 2, c.y * TILE + box.y + box.h / 2, box.w, box.h);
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
    const twins = this.twins.map((t) => ({ x: t.sprite.x, y: t.sprite.y + this.heights[this.twins.indexOf(t)]! }));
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
    const twins = this.twins.map((t) => ({ x: t.sprite.x, y: t.sprite.y + this.heights[this.twins.indexOf(t)]! }));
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
        if (this.players === 2) this.landNow(1 - this.leader);
        this.landFollowers();
        const s = this.twins[this.leader].sprite;
        (s.body as Phaser.Physics.Arcade.Body).reset(p.x, p.y);
        this.trail.reset({ x: p.x, y: p.y });
        // followers arrive too, while the screen is black, instead of walking over from where they were
        const other = this.twins[1 - this.leader].sprite;
        const tp = this.trail.at(FOLLOW_GAP);
        if (other.body) (other.body as Phaser.Physics.Arcade.Body).reset(tp.x, tp.y);
        else other.setPosition(tp.x, tp.y);
        if (this.petFollowing) {
          const lp = this.trail.at(FOLLOW_GAP * 2);
          this.pets[this.scenario.pet].sprite.setPosition(lp.x, lp.y);
        }
        cam.centerOn(p.x, p.y);
        cam.fadeIn(250);
        this.teleporting = false;
        this.endFamilyRide(); // a teleport leaves Mom and Dad behind: they ride home and put their bikes away
        bus.emit('teleported');
      });
    });
  }

  private swap(tell = true): void {
    if (this.talking || this.players === 2) return; // with two players each twin has their own player
    this.landNow();
    this.landFollowers();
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
    if (!tell) return;
    bus.emit('quest-updated', this.quest.stage);
    bus.emit('leader-changed', this.leader);
  }

  /** A little arrow next to the leader that points at the next goal (hint for young players). */
  private drawGuide(): void {
    const g = this.guide;
    g.clear();
    if (this.talking || !settings().guideArrow) return; // the Settings page can turn it off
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
    if (this.quest.stage === 'done') {
      const t = this.questTarget();
      return t ? this.placePoint(t) : undefined;
    }
    const target = this.quest.info.target;
    if (target === 'pet') {
      // follow the guiding pet until it gets there, then the arrow points at the lost pet
      const g = this.scenario.guide;
      const s = (g && !this.guideArrived() ? this.pets[g.pet] : this.pets[this.scenario.pet]).sprite;
      return new Phaser.Math.Vector2(s.x, s.y - 24);
    }
    return this.spots.get(target) ?? this.markers.get(target);
  }

  /** Used by the Playwright smoke test: jump the leader to a marker or a scenario place (clue1, hide). */
  debugWarp(marker: string): void {
    const p = this.spots.get(marker) ?? this.markers.get(marker) ?? this.placePoint(marker);
    if (!p) return;
    const s = this.twins[this.leader].sprite;
    (s.body as Phaser.Physics.Arcade.Body).reset(p.x, p.y + 40);
    this.trail.reset({ x: p.x, y: p.y + 40 });
    if (this.players === 2) (this.twins[1 - this.leader]!.sprite.body as Phaser.Physics.Arcade.Body).reset(p.x - 48, p.y + 40);
  }

  /** Used by the e2e test: the quest log (states and steps). */
  get quests(): Quest['log'] {
    return this.quest.log;
  }

  /** Used by the e2e test: one or two players in this run. */
  get playerCount(): PlayerCount {
    return this.players;
  }

  get stage(): Stage {
    return this.quest.stage;
  }
}
