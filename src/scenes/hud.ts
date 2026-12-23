import * as Phaser from 'phaser';
import { COLORS, FONT } from '../config';
import { DialogueService, type Step } from '../dialogue/dialogue-service';
import { bus } from '../services/event-bus';
import { FIELD_ANIMALS, faceFor, family, nameVars } from '../services/family';
import { inputState } from '../services/input-state';
import { choiceKey, choicePush } from '../services/choice';
import { PAD, PadReader, playerCount } from '../services/players';
import { padSeats, readPads } from '../services/pads';
import { CLUE_SLOTS, STAGES, fillNames, type ClueSlot, type Stage } from '../services/quest';
import { PETS, goalFor, scenario, scenarioById, setScenario, type PetId } from '../services/scenarios';
import { exportFile, exportFileName, importFile, setResume } from '../services/save';
import { asksLevel, isLeveled, loadDifficulties, setDifficulty, type LeveledGame } from '../services/difficulty';
import { loadLooks, setLook } from '../services/looks';
import { loadTimeOfDay, setTimeOfDay } from '../services/daylight';
import { TEXT_SPEEDS, loadSettings, setGuideArrow, setTextSpeed, settings } from '../services/settings';
import { storage } from '../services/storage';
import { downloadText, pickTextFile } from '../ui/save-file';
import { addMuteButton } from '../audio/mute-button';
import { addMapButton } from '../ui/map-button';
import { addMenuButton } from '../ui/menu-button';
import { addStickerButton } from '../ui/sticker-button';
import { StickerBookView } from '../ui/sticker-book';
import { PauseMenu } from '../ui/pause-menu';
import { LevelCard } from '../ui/level-card';
import { HintCard } from '../ui/hint-card';
import { LibraryShelf } from '../ui/library-shelf';
import { HoopsCourt } from '../ui/hoops-court';
import { ArcheryRange } from '../ui/archery-range';
import { RidingTrail } from '../ui/riding-trail';
import { GolfCourse } from '../ui/golf-course';
import { BirdChase } from '../ui/bird-chase';
import { FishingCreek } from '../ui/fishing-creek';
import { LavaHop } from '../ui/lava-hop';
import { PancakeStack } from '../ui/pancake-stack';
import { SnowballFight } from '../ui/snowball-fight';
import { GardenMaze } from '../ui/garden-maze';
import { CatTree } from '../ui/cat-tree';
import { TopgolfBay } from '../ui/topgolf-bay';
import { DroneFlight } from '../ui/drone-flight';
import type { FlightMap } from '../services/drone';
import { isChaseRole, type ChaseRole } from '../services/bird-chase';
import { isHorse, type HorseKey } from '../services/horse-ride';
import { shootingOrder } from '../services/hoops';
import { MENU_KEYS, type QuestLine } from '../services/menu';
import { saveUnlockAll, setUnlockAll, stickerBookOpen, unlockAllOn } from '../services/quests';
import type { MapView } from '../services/map-view';
import { DoubleTap, popoutFraction } from '../services/teleport';
import { useUiCamera, viewSize } from '../ui/view';

/** The arrow key each push of a controller stands for in the pause menu. */
const PUSH_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' } as const;

/**
 * Runs on top of the World scene: goal line, clue slots, touch controls and the dialogue box.
 * It talks to World only through the event bus and the shared input state.
 */
/** The flashlight button while the light is on, and while it is off. */
const LIGHT_ON = 0xb07d1a;
const LIGHT_OFF = 0x5b5f73;
/** A minigame the HUD can open: basketball, archery, the horse ride, golf, the bird chase, fishing, floor-is-lava, the drone, the pancake stack, the snowball fight, strawberry tag, Stormy's cat tree or Lobb Golf. */
type Minigame = HoopsCourt | ArcheryRange | RidingTrail | GolfCourse | BirdChase | FishingCreek | LavaHop | DroneFlight | PancakeStack | SnowballFight | GardenMaze | CatTree | TopgolfBay;

export class HudScene extends Phaser.Scene {
  private dialogue = new DialogueService();
  private goal!: Phaser.GameObjects.Text;
  private slots: Phaser.GameObjects.Image[] = [];
  private leaderName!: Phaser.GameObjects.Text;
  private box!: Phaser.GameObjects.Container;
  private boxBg!: Phaser.GameObjects.Rectangle;
  private speaker!: Phaser.GameObjects.Text;
  private body!: Phaser.GameObjects.Text;
  private more!: Phaser.GameObjects.Text;
  private faceFrame!: Phaser.GameObjects.Rectangle;
  private face!: Phaser.GameObjects.Image;
  private hasFace = false;
  /** A picture a friend holds up during a line (their drawing), above the dialogue box. */
  private picture?: Phaser.GameObjects.Container;
  private boxWidth = 600;
  private choiceButtons: Phaser.GameObjects.Container[] = [];
  private selected = 0;
  private knot = '';
  private fullText = '';
  private typing?: Phaser.Time.TimerEvent;
  private touchUi: Phaser.GameObjects.GameObject[] = [];
  /** The flashlight button (its circle and word), there only after dark. */
  private lightUi: Phaser.GameObjects.GameObject[] = [];
  private touchShown = true;
  private dark = false;
  private mute!: Phaser.GameObjects.Container;
  private mapButton!: Phaser.GameObjects.Container;
  private menuButton!: Phaser.GameObjects.Container;
  private menu!: PauseMenu;
  /** The sticker book, and the button that opens it once the lost pet is home. */
  private stickers!: StickerBookView;
  private stickerButton!: Phaser.GameObjects.Container;
  /** The little free library's shelf and book reader. */
  private library!: LibraryShelf;
  /** The frame the library opened in: the press that opened it (Action) does nothing in it. */
  private libraryOpenedFrame = -1;
  /** The minigames: basketball at the court, archery in the field and the horse ride in the pasture, and the frame one opened in (that Action press doesn't also shoot). */
  private hoops!: HoopsCourt;
  private archery!: ArcheryRange;
  private ride!: RidingTrail;
  private golf!: GolfCourse;
  private chase!: BirdChase;
  private fishing!: FishingCreek;
  private lava!: LavaHop;
  private drone!: DroneFlight;
  private pancakes!: PancakeStack;
  private snowball!: SnowballFight;
  private garden!: GardenMaze;
  private catTree!: CatTree;
  private topgolf!: TopgolfBay;
  /** "Easy, Medium or Hard?", before a minigame starts or from its end panel. */
  private levels!: LevelCard;
  private gameOpenedFrame = -1;
  /** Frame, title and dimmed edges around the map popout (the World scene draws the map). */
  private mapOverlay!: Phaser.GameObjects.Container;
  private mapOpen = false;
  private mapClosedFrame = -1;
  /** Where the map popout is on screen, and the tap counter that tells a pick from a double-tap. */
  private mapView?: MapView;
  private mapTaps = new DoubleTap();
  private mapHint?: Phaser.GameObjects.Text;
  private stick?: { base: Phaser.GameObjects.Arc; knob: Phaser.GameObjects.Arc; id: number; x: number; y: number };
  private stage: Stage = 'intro';
  private leader = 0;
  /** The goal line World sent (names still in braces), and the quests for the menu's Quests page. */
  private goalText?: string;
  private questLines: QuestLine[] = [];
  private inDialogue = false;
  /** A hint from someone on the walkie-talkie, when the twins are stuck. */
  private hint!: HintCard;

  constructor() {
    super('hud');
  }

  create(): void {
    useUiCamera(this);
    this.dialogue = new DialogueService();
    this.slots = [];
    this.inDialogue = false;
    this.stick = undefined;

    // goal line
    this.goal = this.add.text(8, 8, '', {
      fontFamily: FONT, fontSize: '15px', color: COLORS.goal, fontStyle: 'bold', backgroundColor: '#1d1b2ecc', padding: { x: 8, y: 4 },
    });
    this.leaderName = this.add.text(8, 36, '', {
      fontFamily: FONT, fontSize: '12px', color: '#ffd166', fontStyle: 'bold', backgroundColor: '#1d1b2ecc', padding: { x: 6, y: 2 },
    });
    // clue slots
    for (let i = 0; i < 3; i++) {
      this.add.rectangle(0, 0, 30, 30, 0x1d1b2e, 0.8).setStrokeStyle(2, 0xf4e9c8).setName(`slotbg${i}`);
      this.slots.push(this.add.image(0, 0, 'items', scenario().clues[i]!.icon).setScale(0.4).setAlpha(0.15).setTint(0x000000));
    }

    this.stage = 'intro';
    this.leader = 0;
    this.updateGoal();
    this.mute = addMuteButton(this, 0, 0);
    this.mapButton = addMapButton(this, 0, 0);
    this.menu = new PauseMenu(this, {
      act: (action) => {
        this.closeMenu();
        if (action === 'map') {
          if (!this.mapOpen) bus.emit('map-toggle'); // show the map; one already open stays open
        }
        else if (action === 'restart') bus.emit('restart');
        else if (action === 'title') bus.emit('go-title');
      },
      toggleMute: () => bus.emit('mute-toggle'),
      setVolume: (v) => bus.emit('volume-set', v),
      setTextSpeed: (speed) => setTextSpeed(storage(), speed),
      setGuideArrow: (on) => setGuideArrow(storage(), on), // World reads it on its next frame
      setLook: (id, on) => {
        setLook(storage(), id, on);
        bus.emit('look-changed'); // World changes at once, behind the menu
      },
      setTime: (time) => {
        setTimeOfDay(storage(), time);
        bus.emit('look-changed');
      },
      quests: () => this.questLines.map((q) => ({ ...q, title: fillNames(q.title, nameVars(this.leader)), note: fillNames(q.note, nameVars(this.leader)) })),
      unlockAll: () => unlockAllOn(),
      followNext: () => bus.emit('quest-follow-next'), // World switches and sends the new goal and list at once
      setUnlockAll: (on) => {
        setUnlockAll(on);
        saveUnlockAll(storage(), on);
        this.showStickerButton();
        bus.emit('unlock-all', on);
      },
      exportSave: () => {
        bus.emit('save-now'); // World writes the latest save first
        downloadText(exportFileName(), exportFile(storage()));
      },
      freshStart: (failed) => bus.emit('fresh-start', failed), // main.ts erases and loads the page again
      importSave: (failed) => pickTextFile((text) => {
        const save = importFile(storage(), text);
        if (!save) return failed();
        this.closeMenu();
        setScenario(scenarioById(save.scenario));
        setResume(save);
        loadSettings(storage());
        loadDifficulties(storage());
        loadLooks(storage());
        loadTimeOfDay(storage());
        bus.emit('settings-loaded'); // the file's sound settings take effect now
        bus.emit('load-save');
      }),
    });
    this.hint = new HintCard(this);
    this.levels = new LevelCard(this);
    this.library = new LibraryShelf(this, () => {
      this.menuClosedFrame = this.game.loop.frame; // the press that closed it does nothing else
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('library-close');
    });
    this.hoops = new HoopsCourt(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('hoops-close');
    }, () => this.changeLevel());
    this.archery = new ArcheryRange(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('archery-close');
    }, () => this.changeLevel());
    this.ride = new RidingTrail(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('horse-ride-close');
    }, () => this.changeLevel());
    this.golf = new GolfCourse(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('golf-close');
    });
    this.chase = new BirdChase(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('bird-chase-close');
    }, () => this.changeLevel());
    this.fishing = new FishingCreek(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('fishing-close');
    }, () => this.changeLevel());
    this.lava = new LavaHop(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('lava-close');
    }, () => this.changeLevel());
    this.drone = new DroneFlight(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('drone-close');
    }, () => this.changeLevel());
    this.pancakes = new PancakeStack(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('pancakes-close');
    }, () => this.changeLevel());
    this.snowball = new SnowballFight(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('snowball-close');
    }, () => this.changeLevel());
    this.garden = new GardenMaze(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('garden-close');
    }, () => this.changeLevel());
    this.catTree = new CatTree(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('cat-tree-close');
    }, () => this.changeLevel());
    this.topgolf = new TopgolfBay(this, () => {
      this.menuClosedFrame = this.game.loop.frame;
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit('topgolf-close');
    }, () => this.changeLevel());
    this.menuButton = addMenuButton(this, 0, 0, () => {
      if (this.library.isOpen || this.minigame || this.levels.isOpen || this.stickers.isOpen) return; // they have their own Close and Done buttons
      if (this.menu.isOpen) this.closeMenu();
      else this.openMenu();
    });
    this.stickers = new StickerBookView(this, {
      quests: () => this.questLines,
      fill: (t) => fillNames(t, nameVars(this.leader)),
      closed: () => {
        this.menuClosedFrame = this.game.loop.frame;
        this.setTouchVisible(!this.inDialogue && !this.mapOpen);
        bus.emit('menu-open', false);
      },
    });
    this.stickerButton = addStickerButton(this, () => this.openStickers()).setVisible(false);
    this.mapOverlay = this.add.container(0, 0).setDepth(150).setVisible(false);
    this.mapOpen = false;
    this.padNote = undefined;
    this.padGone = 0;
    this.buildDialogueBox();
    if (this.isTouch()) this.buildTouchControls();
    this.layout();
    this.scale.on('resize', this.layout, this);

    const onStart = (knot: string, vars: Record<string, string>, opener?: string) => this.startDialogue(knot, vars, opener);
    const onQuest = (stage: Stage) => {
      this.stage = stage;
      // once the lost pet is home, the clue slots make way for the quests
      this.slots.forEach((sl, i) => {
        sl.setVisible(stage !== 'done');
        (this.children.getByName(`slotbg${i}`) as Phaser.GameObjects.Rectangle | null)?.setVisible(stage !== 'done');
      });
      this.updateGoal();
    };
    const onGoal = (goal: string, lines: QuestLine[]) => {
      this.goalText = goal;
      this.questLines = lines;
      this.showStickerButton();
      this.updateGoal();
    };
    const onLights = (dark: boolean, on: boolean) => {
      this.dark = dark;
      // no button on a computer without a touch screen
      (this.lightUi[0] as Phaser.GameObjects.Arc | undefined)?.setFillStyle(on ? LIGHT_ON : LIGHT_OFF, 0.85);
      this.showLight();
    };
    const onSticker = (names: string[]) => this.stickerNote(names);
    const onHint = (knot: string, vars: Record<string, string>) => this.showHint(knot, vars);
    const onQuestDone = (title: string, unlocked: string) => this.questBanner(title, unlocked);
    const onClue = (key: ClueSlot) => {
      const s = this.slots[CLUE_SLOTS.indexOf(key)]!;
      s.clearTint().setAlpha(1);
      this.tweens.add({ targets: s, scale: { from: 0.8, to: 0.4 }, duration: 400, ease: 'Back.Out' });
    };
    const onLeader = (i: number) => {
      this.leader = i;
      this.updateGoal();
    };
    const onLibrary = () => this.openLibrary();
    const onHoops = (twin: number) => this.openGame(this.hoops, 'hoops-close', twin);
    const onArchery = (twin: number) => this.openGame(this.archery, 'archery-close', twin);
    const onRide = (twin: number, horse?: string) => this.openGame(this.ride, 'horse-ride-close', twin, horse && isHorse(horse) ? horse : undefined);
    bus.on('dialogue-start', onStart);
    bus.on('library-open', onLibrary);
    bus.on('hoops-open', onHoops);
    bus.on('archery-open', onArchery);
    bus.on('horse-ride-open', onRide);
    const onGolf = (twin: number) => this.openGame(this.golf, 'golf-close', twin);
    bus.on('golf-open', onGolf);
    const onChase = (twin: number, role?: string) => this.openGame(this.chase, 'bird-chase-close', twin, undefined, isChaseRole(role) ? role : undefined);
    bus.on('bird-chase-open', onChase);
    const onFishing = (twin: number) => this.openGame(this.fishing, 'fishing-close', twin);
    bus.on('fishing-open', onFishing);
    const onLava = (twin: number) => this.openGame(this.lava, 'lava-close', twin);
    bus.on('lava-open', onLava);
    const onDrone = (twin: number, map: FlightMap) => this.openGame(this.drone, 'drone-close', twin, undefined, undefined, map);
    bus.on('drone-open', onDrone);
    const onPancakes = (twin: number) => this.openGame(this.pancakes, 'pancakes-close', twin);
    bus.on('pancakes-open', onPancakes);
    const onSnowball = (twin: number) => this.openGame(this.snowball, 'snowball-close', twin);
    bus.on('snowball-open', onSnowball);
    const onGarden = (twin: number) => this.openGame(this.garden, 'garden-close', twin);
    bus.on('garden-open', onGarden);
    const onCatTree = (twin: number) => this.openGame(this.catTree, 'cat-tree-close', twin);
    bus.on('cat-tree-open', onCatTree);
    const onTopgolf = (twin: number) => this.openGame(this.topgolf, 'topgolf-close', twin);
    bus.on('topgolf-open', onTopgolf);
    bus.on('quest-updated', onQuest);
    bus.on('quest-goal', onGoal);
    bus.on('hint', onHint);
    bus.on('flashlights', onLights);
    bus.on('sticker', onSticker);
    bus.on('quest-done', onQuestDone);
    bus.on('clue-collected', onClue);
    bus.on('leader-changed', onLeader);
    const onMap = (open: boolean, view?: MapView) => this.showMapOverlay(open, view);
    bus.on('map-changed', onMap);
    this.events.once('shutdown', () => {
      bus.off('dialogue-start', onStart);
      bus.off('library-open', onLibrary);
      bus.off('hoops-open', onHoops);
      bus.off('archery-open', onArchery);
      bus.off('horse-ride-open', onRide);
      bus.off('golf-open', onGolf);
      bus.off('bird-chase-open', onChase);
      bus.off('fishing-open', onFishing);
      bus.off('lava-open', onLava);
      bus.off('drone-open', onDrone);
      bus.off('pancakes-open', onPancakes);
      bus.off('snowball-open', onSnowball);
      bus.off('garden-open', onGarden);
      bus.off('cat-tree-open', onCatTree);
      bus.off('topgolf-open', onTopgolf);
      bus.off('quest-updated', onQuest);
      bus.off('quest-goal', onGoal);
      bus.off('hint', onHint);
      bus.off('flashlights', onLights);
      bus.off('sticker', onSticker);
      bus.off('quest-done', onQuestDone);
      bus.off('clue-collected', onClue);
      bus.off('leader-changed', onLeader);
      bus.off('map-changed', onMap);
      this.scale.off('resize', this.layout, this);
      inputState.stickX = inputState.stickY = 0;
      if (this.menu.isOpen || this.stickers.isOpen) bus.emit('menu-open', false);
      this.stickers.destroy();
    });
    bus.emit('hud-ready'); // World answers with the stage and found clues (a saved game starts partway)

    // Esc or P opens and closes the pause menu (an Esc that just closed the map doesn't also open it)
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (this.levels.isOpen) {
        if (this.game.loop.frame !== this.gameOpenedFrame) this.levels.key(e);
        return;
      }
      const mini = this.minigame;
      if (mini) {
        // when a round is over, its buttons ("Play again", "Done") get the keys first
        if (this.game.loop.frame !== this.gameOpenedFrame && !mini.choices?.key(e)) mini.key(e);
        return;
      }
      if (this.library.isOpen) {
        if (this.game.loop.frame !== this.libraryOpenedFrame) this.library.key(e);
        return;
      }
      if (this.stickers.isOpen) {
        this.stickers.key(e);
        return;
      }
      if ((e.key === 'b' || e.key === 'B') && !this.menu.isOpen) {
        this.openStickers();
        return;
      }
      if (this.menuClosedFrame === this.game.loop.frame) return; // the key that just closed the library
      if (this.menu.isOpen) {
        if ((MENU_KEYS as readonly string[]).includes(e.key)) this.menu.back();
        else this.menu.key(e);
        if (!this.menu.isOpen) this.closeMenu();
        return;
      }
      if ((MENU_KEYS as readonly string[]).includes(e.key) && !this.mapOpen && this.game.loop.frame !== this.mapClosedFrame) this.openMenu();
    });

    // keyboard advances dialogue too
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (!this.inDialogue || this.menu.isOpen || this.menuClosedFrame === this.game.loop.frame) return;
      if (this.choiceButtons.length) {
        const c = e.repeat ? undefined : choiceKey(e); // (a key still held from the last line doesn't pick)
        if (c === 'ok') this.pickChoice(this.selected);
        else if (c) this.highlight(this.selected + (c === 'prev' ? -1 : 1));
      } else if ([' ', 'Enter', 'e', 'E'].includes(e.key)) this.advance();
      const n = Number(e.key);
      if (n >= 1 && n <= this.choiceButtons.length) this.pickChoice(n - 1);
    });
  }

  private menuClosedFrame = -1;

  /** Show the little library's shelf (World asked: a twin pressed Action at the library box). */
  private openLibrary(): void {
    if (this.library.isOpen || this.menu.isOpen || this.levels.isOpen) {
      if (!this.library.isOpen) bus.emit('library-close');
      return;
    }
    this.libraryOpenedFrame = this.game.loop.frame;
    this.hint.close();
    this.library.open();
    this.setTouchVisible(false);
  }

  /** The minigame that is open (basketball, archery, the horse ride, golf, the bird chase, fishing, floor-is-lava, the drone, the pancake stack, the snowball fight, strawberry tag, Stormy's cat tree or Lobb Golf), if any. */
  private get minigame(): Minigame | undefined {
    return [this.hoops, this.archery, this.ride, this.golf, this.chase, this.fishing, this.lava, this.drone, this.pancakes, this.snowball, this.garden, this.catTree, this.topgolf].find((g) => g?.isOpen);
  }

  /**
   * Start a minigame (World asked: a twin pressed Action on the court, at the archery target, at a horse and so on).
   * With two players both twins shoot, taking turns. If something else is open, World is told the
   * game closed again (`closed`), so the twins can walk.
   */
  private openGame(mini: Minigame, closed: string, twin: number, horse?: HorseKey, role?: ChaseRole, flight?: FlightMap): void {
    if (this.levels.isOpen) return;
    if (this.minigame || this.library.isOpen || this.menu.isOpen) {
      if (!mini.isOpen) bus.emit(closed);
      return;
    }
    this.gameOpenedFrame = this.game.loop.frame;
    this.hint.close();
    this.setTouchVisible(false);
    const start = () => {
      this.gameOpenedFrame = this.game.loop.frame;
      this.startGame(mini, twin, horse, role, flight);
    };
    const leveled = this.leveled(mini);
    if (!leveled || !asksLevel(storage())) return start();
    this.levels.ask(leveled, (picked) => {
      if (picked) {
        setDifficulty(storage(), leveled, picked);
        return start();
      }
      this.menuClosedFrame = this.game.loop.frame; // the press that went back does nothing else
      this.setTouchVisible(!this.inDialogue && !this.mapOpen);
      bus.emit(closed);
    });
  }

  /** Which game this is in services/difficulty.ts, if it has levels. */
  private leveled(mini: Minigame): LeveledGame | undefined {
    const games = {
      hoops: this.hoops, archery: this.archery, horses: this.ride, bird: this.chase, fishing: this.fishing, pancakes: this.pancakes,
      lava: this.lava, drone: this.drone, snowball: this.snowball, garden: this.garden, cattree: this.catTree, topgolf: this.topgolf,
    } satisfies Record<LeveledGame, Minigame>;
    return Object.keys(games).filter(isLeveled).find((g) => games[g] === mini);
  }

  /** "Level" on a minigame's end panel: ask again, and play the next round on that level. Going back leaves the panel as it was. */
  private changeLevel(): void {
    const mini = this.minigame;
    const leveled = mini && this.leveled(mini);
    if (!leveled || this.levels.isOpen) return;
    this.gameOpenedFrame = this.game.loop.frame;
    this.levels.ask(leveled, (picked) => {
      this.gameOpenedFrame = this.game.loop.frame;
      if (!picked) return;
      setDifficulty(storage(), leveled, picked);
      mini.press('shoot'); // the same as "Play again"; the game reads its level when a round starts
    });
  }

  private startGame(mini: Minigame, twin: number, horse?: HorseKey, role?: ChaseRole, flight?: FlightMap): void {
    const order = shootingOrder(twin, playerCount());
    if (mini === this.ride) this.ride.open(order, horse);
    else if (mini === this.chase) this.chase.open(order, role);
    else if (mini === this.drone) this.drone.open(order, flight!);
    // (Lilly sits by the table, unless she is the pet the twins are still looking for)
    else if (mini === this.pancakes) this.pancakes.open(order, scenario().pet !== 'lilly' || this.stage === 'done');
    else if (!(mini instanceof DroneFlight)) mini.open(order);
  }

  /** The sticker book's button shows once the twins have the book. */
  private showStickerButton(): void {
    this.stickerButton.setVisible(stickerBookOpen((id) => this.questLines.find((q) => q.id === id)?.state, unlockAllOn()));
  }

  /** Pause the game and open the sticker book (the button under the menu button, or B). */
  private openStickers(): void {
    if (!this.stickerButton.visible || this.stickers.isOpen || this.menu.isOpen || this.library.isOpen || this.minigame || this.levels.isOpen || this.inDialogue || this.mapOpen) return;
    this.hint.close();
    this.stickers.open();
    this.setTouchVisible(false);
    bus.emit('menu-open', true);
  }

  /** "New sticker: Goats!" beside the sticker button for a moment. */
  private stickerNote(names: string[]): void {
    const { x, y } = this.stickerButton;
    const t = this.add.text(x - 26, y, `New sticker: ${fillNames(names.join(' and '), nameVars(this.leader))}!`, {
      fontFamily: FONT, fontSize: '14px', color: '#ffd166', fontStyle: 'bold', backgroundColor: '#1d1b2ee6', padding: { x: 8, y: 5 },
    }).setOrigin(1, 0.5).setDepth(95).setAlpha(0);
    this.tweens.add({ targets: t, alpha: 1, x: { from: x, to: x - 26 }, duration: 250, ease: 'Back.Out' });
    this.tweens.add({ targets: t, alpha: 0, delay: 2800, duration: 400, onComplete: () => t.destroy() });
    this.tweens.add({ targets: this.stickerButton, scale: { from: 1.25, to: 1 }, duration: 400, ease: 'Back.Out' });
  }

  /** Pause the game and show the menu. World pauses itself when it hears 'menu-open'. */
  private openMenu(): void {
    if (this.menu.isOpen || this.stickers.isOpen) return;
    this.menu.open();
    this.setTouchVisible(false);
    bus.emit('menu-open', true);
  }

  private closeMenu(): void {
    this.menu.close();
    this.menuClosedFrame = this.game.loop.frame; // the key or tap that closed it does nothing else
    this.setTouchVisible(!this.inDialogue && !this.mapOpen);
    bus.emit('menu-open', false);
  }

  private pads = [new PadReader(), new PadReader()];

  /** Game controllers work the dialogue and the pause menu too: A or B moves on, the stick or d-pad picks, Start pauses. */
  update(_time: number, delta: number): void {
    if (!this.menu.isOpen && !this.stickers.isOpen) this.hint.tick(delta);
    this.hoops.tick(delta);
    this.archery.tick(delta);
    this.ride.tick(delta);
    this.golf.tick(delta);
    this.chase.tick(delta);
    this.fishing.tick(delta);
    this.lava.tick(delta);
    this.drone.tick(delta);
    this.pancakes.tick(delta);
    this.snowball.tick(delta);
    this.garden.tick(delta);
    this.catTree.tick(delta);
    this.topgolf.tick(delta);
    if (!this.levels.isOpen) this.minigame?.choices?.tick(delta);
    this.levels.tick(delta);
    const pads = readPads(playerCount()); // one player: every controller together, first
    this.watchPads(delta);
    let steer = 0;
    this.pads.forEach((r, i) => {
      const { x, y } = r.read(pads[i]);
      if (Math.abs(x) > 0.5) steer = Math.sign(x);
      const p = r.pressed;
      if (this.levels.isOpen) {
        if (this.game.loop.frame === this.gameOpenedFrame) return; // A opened it: not also a pick
        if (p.has(PAD.b) || p.has(PAD.start)) this.levels.back();
        else this.levels.pad(r.push, p.has(PAD.a));
        return;
      }
      const choices = this.minigame?.choices;
      if (choices) {
        // a round is over: either controller picks a button, and B or Start still leaves
        if (p.has(PAD.b) || p.has(PAD.start)) this.minigame!.press('quit');
        else choices.pad(r.push, p.has(PAD.a));
        return;
      }
      const both = [this.lava, this.snowball, this.garden, this.catTree].find((g) => g.isOpen);
      if (both && this.game.loop.frame !== this.gameOpenedFrame) {
        // both twins play at once in these, so each controller is one twin's
        both.pad(i, i, x, y, p.has(PAD.a));
      }
      if (this.drone.isOpen) this.drone.pad(i, x, y);
      if (!p.size && !r.push) return;
      const mini = this.minigame;
      if (mini) {
        if (this.game.loop.frame === this.gameOpenedFrame) return; // A opened it: not also a shot
        if (p.has(PAD.b) || p.has(PAD.start)) mini.press('quit');
        else if (p.has(PAD.a) && mini !== both) mini.press('shoot'); // (both.pad has it)
        return;
      }
      if (this.library.isOpen) {
        if (this.game.loop.frame === this.libraryOpenedFrame) return; // A opened it: not also a pick
        if (p.has(PAD.b) || p.has(PAD.start)) this.library.press('back');
        else if (p.has(PAD.a)) this.library.press('ok');
        else if (r.push) this.library.press(choicePush(r.push) === 'prev' ? 'prev' : 'next');
        return;
      }
      if (this.stickers.isOpen) {
        const key = [PAD.a, PAD.b, PAD.y, PAD.start, PAD.r].some((n) => p.has(n)) ? 'Escape' : r.push && PUSH_KEYS[r.push];
        if (key) this.stickers.key({ key });
        return;
      }
      if (p.has(PAD.start)) {
        if (this.menu.isOpen) this.closeMenu();
        else if (this.mapOpen) bus.emit('map-toggle');
        else this.openMenu();
        return;
      }
      if (this.mapOpen) {
        if (p.has(PAD.b)) bus.emit('map-toggle'); // (World opens and closes it with Select)
        return;
      }
      // with two players there is no swapping, so Y opens the sticker book too: half of a joined Joy-Con pair
      // has no right shoulder button on an iPad
      if ((p.has(PAD.r) || (playerCount() === 2 && p.has(PAD.y))) && !this.menu.isOpen) {
        this.openStickers();
        return;
      }
      if (this.menu.isOpen) {
        const key = r.push ? PUSH_KEYS[r.push] : p.has(PAD.a) ? 'Enter' : undefined;
        if (key) this.menu.key({ key } as KeyboardEvent);
        else if (p.has(PAD.b)) this.menu.back();
        if (!this.menu.isOpen) this.closeMenu();
        return;
      }
      if (!this.inDialogue) return;
      if (this.choiceButtons.length) {
        if (r.push) this.highlight(this.selected + (choicePush(r.push) === 'prev' ? -1 : 1));
        else if (p.has(PAD.a)) this.pickChoice(this.selected);
      } else if (p.has(PAD.a) || p.has(PAD.b)) this.advance();
    });
    // golf and Lobb Golf: a held d-pad or stick turns the aim (only while held, so the keyboard's own turning isn't cut off)
    if (steer || this.padSteer) {
      if (this.golf.isOpen) this.golf.hold(steer);
      if (this.topgolf.isOpen) this.topgolf.hold(steer);
    }
    this.padSteer = steer;
  }

  /** A note while a twin's controller is asleep or out of battery, and how long it has been gone (ms). */
  private padNote?: Phaser.GameObjects.Text;
  private padGone = 0;

  private watchPads(delta: number): void {
    const [gone] = playerCount() === 2 ? padSeats.missing : [];
    if (gone === undefined) {
      this.padGone = 0;
      this.padNote?.destroy();
      this.padNote = undefined;
      return;
    }
    this.padGone += delta;
    if (this.padNote && this.padGone > 9000) this.padNote.setVisible(false); // she may have moved on to the screen or the keys
    if (this.padNote || this.padGone < 1000 || this.padGone > 9000) return;
    this.padNote = this.add.text(viewSize(this).width / 2, 66, `${family.twins[gone]!.name}'s controller is asleep. Press a button to wake it up!`, {
      fontFamily: FONT, fontSize: '14px', color: '#ffd166', fontStyle: 'bold', backgroundColor: '#1d1b2ee6', padding: { x: 10, y: 6 },
    }).setOrigin(0.5, 0).setDepth(260);
  }

  /** The last frame's golf steering from a controller (-1, 0 or 1). */
  private padSteer = 0;

  private isTouch(): boolean {
    return this.sys.game.device.input.touch;
  }

  private updateGoal(): void {
    const names = nameVars(this.leader);
    const goal = this.goalText ?? goalFor(scenario(), this.stage, STAGES[this.stage].goal);
    this.goal.setText(`★ ${fillNames(goal, names)}`);
    this.leaderName.setText(playerCount() === 2
      ? `2 players: ${family.twins[0].name} and ${family.twins[1].name}`
      : `Playing as ${family.twins[this.leader].name}`);
  }

  /** Show a hint without stopping the game: the first line of its knot, on a card near the top. */
  private showHint(knot: string, vars: Record<string, string>): void {
    if (this.inDialogue || this.mapOpen || this.library.isOpen || this.minigame || this.levels.isOpen || !this.dialogue.hasKnot(knot)) return;
    this.dialogue.setVars(vars);
    this.dialogue.start(knot);
    const { line } = this.dialogue.next();
    if (line) this.hint.show(line.speaker, line.text);
  }

  /** "Quest complete!" across the top for a few seconds, with the minigame it opened. */
  private questBanner(title: string, unlocked: string): void {
    const { width } = viewSize(this);
    const names = nameVars(this.leader);
    const lines = [`Quest complete: ${fillNames(title, names)}`, ...(unlocked ? [`${unlocked} is open now!`] : [])];
    const t = this.add.text(width / 2, 92, lines.join('\n'), {
      fontFamily: FONT, fontSize: '18px', color: '#ffd166', fontStyle: 'bold', align: 'center',
      backgroundColor: '#1d1b2ee6', padding: { x: 12, y: 8 },
    }).setOrigin(0.5).setStroke('#000000', 4).setDepth(250).setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 300, ease: 'Back.Out' });
    this.tweens.add({ targets: t, alpha: 0, delay: 3200, duration: 500, onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ layout
  private layout(): void {
    const { width, height } = viewSize(this);
    for (let i = 0; i < 3; i++) {
      const x = width - 24 - (2 - i) * 36;
      (this.children.getByName(`slotbg${i}`) as Phaser.GameObjects.Rectangle).setPosition(x, 22);
      this.slots[i].setPosition(x, 22);
    }
    this.mute.setPosition(width - 24, 62);
    this.mapButton.setPosition(width - 24, 104);
    this.menuButton.setPosition(width - 24, 146);
    this.stickerButton.setPosition(width - 24, 188);
    this.stickers.layout();
    this.hint.layout();
    const bw = Math.min(width - 16, 620);
    this.box.setPosition(width / 2, height - 8);
    this.boxWidth = bw;
    this.boxBg.setSize(bw, 96).setOrigin(0.5, 1);
    this.more.setPosition(bw / 2 - 14, -12);
    this.layoutText();
    this.layoutTouch();
  }

  // ------------------------------------------------------------------ dialogue
  private buildDialogueBox(): void {
    this.boxBg = this.add.rectangle(0, 0, 600, 96, COLORS.panel, 0.94).setStrokeStyle(3, COLORS.panelEdge).setOrigin(0.5, 1);
    this.speaker = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '16px', color: COLORS.speaker, fontStyle: 'bold' });
    this.body = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '18px', color: COLORS.text, lineSpacing: 4, wordWrap: { width: 560 } });
    this.more = this.add.text(0, 0, '▼', { fontFamily: FONT, fontSize: '14px', color: '#ffd166' }).setOrigin(1, 1);
    this.tweens.add({ targets: this.more, alpha: 0.2, duration: 400, yoyo: true, repeat: -1 });
    // portrait of whoever is talking, standing up out of the box's left edge
    this.faceFrame = this.add.rectangle(0, 0, 108, 108, 0x3b3d63, 1).setStrokeStyle(3, COLORS.panelEdge).setOrigin(0, 1);
    this.face = this.add.image(0, 0, '__DEFAULT').setOrigin(0.5, 1);
    this.box = this.add.container(0, 0, [this.boxBg, this.faceFrame, this.face, this.speaker, this.body, this.more])
      .setDepth(100).setVisible(false);
    // tap anywhere advances; choice buttons and the box handle their own taps
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.menu.isOpen || this.stickers.isOpen) return;
      if (this.mapOpen && !over.includes(this.mapButton) && !over.includes(this.mute) && !over.includes(this.menuButton)) {
        // a tap on the map picks a spot, a quick second tap goes there; a tap outside closes it
        const f = this.mapView && popoutFraction(p.worldX, p.worldY, this.mapView);
        if (f) {
          const go = this.mapTaps.tap(p.worldX, p.worldY, this.time.now) === 'go';
          this.mapHint?.setText(go ? 'Off you go!' : 'Tap the green ring again quickly to go there');
          bus.emit('map-pick', f.fx, f.fy, go);
          return;
        }
        this.mapClosedFrame = this.game.loop.frame; // so this tap doesn't also open the joystick
        bus.emit('map-toggle');
      }
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.inDialogue && !this.menu.isOpen && this.menuClosedFrame !== this.game.loop.frame && !this.choiceButtons.length
        && this.pickedFrame !== this.game.loop.frame // the tap that picked an answer doesn't also skip the reply
        && over.every((o) => !this.touchUi.includes(o) && o !== this.mute && o !== this.mapButton && o !== this.menuButton)) {
        void p;
        this.advance();
      }
    });
  }

  private startDialogue(knot: string, vars: Record<string, string>, opener?: string): void {
    if (!this.dialogue.hasKnot(knot)) {
      bus.emit('dialogue-end', knot);
      return;
    }
    this.knot = knot;
    this.inDialogue = true;
    this.hint.close();
    this.dialogue.setVars(vars);
    this.dialogue.start(knot, opener);
    this.box.setVisible(true);
    this.setTouchVisible(false);
    this.show(this.dialogue.next());
  }

  private show(step: Step): void {
    this.clearChoices();
    this.showPicture(step.line?.show);
    if (step.done) {
      this.box.setVisible(false);
      this.inDialogue = false;
      this.setTouchVisible(true);
      bus.emit('dialogue-end', this.knot, this.dialogue.outcome());
      return;
    }
    if (step.line) {
      this.speaker.setText(step.line.speaker);
      this.showFace(step.line.speaker);
      this.fullText = step.line.text;
      this.typing?.remove();
      const { delay, letters } = TEXT_SPEEDS[settings().textSpeed];
      const instant = letters >= this.fullText.length;
      this.body.setText(instant ? this.fullText : '');
      this.more.setVisible(instant);
      if (instant) return;
      let i = 0;
      this.typing = this.time.addEvent({
        delay,
        repeat: Math.ceil(this.fullText.length / letters) - 1,
        callback: () => {
          i += letters;
          this.body.setText(this.fullText.slice(0, i));
          if (i >= this.fullText.length) this.more.setVisible(true);
        },
      });
      return;
    }
    if (step.choices) this.showChoices(step.choices);
  }

  /**
   * Hold up a picture (`picture-<key>`) above the dialogue box while its line is up, or take the
   * last one down. The picture pops in with a little bounce: a Phaser tween eases the container's
   * scale from 0 to 1 over a few frames.
   */
  private showPicture(key: string | undefined): void {
    this.picture?.destroy();
    this.picture = undefined;
    const tex = key ? `picture-${key}` : '';
    if (!key || !this.textures.exists(tex)) return;
    const { width, height } = viewSize(this);
    const img = this.add.image(0, 0, tex).setScale(0.5); // 320 x 240 px shown at 160 x 120 points: sharp under the 2x UI zoom
    const shadow = this.add.rectangle(4, 5, img.displayWidth, img.displayHeight, 0x000000, 0.3);
    const y = Math.max(img.displayHeight / 2 + 8, height - 96 - 16 - img.displayHeight / 2);
    this.picture = this.add.container(width / 2, y, [shadow, img]).setDepth(99).setAngle(-3).setScale(0);
    this.tweens.add({ targets: this.picture, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  /** Put the speaker's portrait (or, if there is none yet, their sprite) in the frame. */
  private showFace(speaker: string): void {
    const f = faceFor(speaker);
    const key = f?.portrait ? `portrait-${f.portrait}` : f?.sprite;
    this.hasFace = !!key && this.textures.exists(key);
    this.faceFrame.setVisible(this.hasFace);
    this.face.setVisible(this.hasFace);
    if (this.hasFace && key) {
      if (f?.portrait) {
        this.face.setTexture(key).setScale(0.5); // 192-px portrait shown at 96 points: full detail under the 2x UI zoom
      } else {
        const pet = PETS[key as PetId] as (typeof PETS)[PetId] | undefined;
        this.face.setTexture(key, pet ? pet.restFrame : 0);
        // pets and goats (64 px) are shown at 96 points; a horse frame (128 px) is shrunk to fit
        const animal = Object.values(FIELD_ANIMALS).includes(key);
        this.face.setScale(pet ? 1.5 : animal ? 96 / Math.max(this.face.frame.width, 1) : 1);
      }
    }
    this.layoutText();
  }

  private layoutText(): void {
    const bw = this.boxWidth;
    const left = -bw / 2 + (this.hasFace ? 128 : 14);
    this.faceFrame.setPosition(-bw / 2 + 8, -6);
    this.face.setPosition(-bw / 2 + 8 + 54, -9);
    this.speaker.setPosition(left, -90);
    this.body.setPosition(left, -68).setWordWrapWidth(bw / 2 - left - 26);
  }

  private advance(): void {
    if (!this.inDialogue || this.choiceButtons.length) return;
    if (this.typing && this.typing.getRemaining() > 0 && this.body.text.length < this.fullText.length) {
      this.typing.remove();
      this.body.setText(this.fullText);
      this.more.setVisible(true);
      return;
    }
    this.show(this.dialogue.next());
  }

  private showChoices(choices: string[]): void {
    this.speaker.setText(family.twins[this.leader].name);
    this.showFace(family.twins[this.leader].name);
    this.body.setText('');
    this.more.setVisible(false);
    const { width, height } = viewSize(this);
    choices.forEach((c, i) => {
      const bw = Math.min(260, (width - 60) / choices.length);
      const x = width / 2 + (i - (choices.length - 1) / 2) * (bw + 16);
      const y = height - 48;
      const bg = this.add.rectangle(0, 0, bw, 44, 0x3f7ac8).setStrokeStyle(3, 0xffffff);
      const t = this.add.text(0, 0, c, { fontFamily: FONT, fontSize: '15px', color: '#ffffff', fontStyle: 'bold', align: 'center', wordWrap: { width: bw - 12 } }).setOrigin(0.5);
      const btn = this.add.container(x, y, [bg, t]).setDepth(101).setSize(bw, 44).setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => this.pickChoice(i));
      this.choiceButtons.push(btn);
    });
    this.highlight(0);
  }

  private highlight(i: number): void {
    const n = this.choiceButtons.length;
    this.selected = ((i % n) + n) % n;
    this.choiceButtons.forEach((b, j) => {
      const bg = b.list[0] as Phaser.GameObjects.Rectangle;
      bg.setFillStyle(j === this.selected ? 0x3f7ac8 : 0x2a2d4a).setStrokeStyle(3, j === this.selected ? 0xffd166 : 0xffffff);
    });
  }

  /** The frame the last answer was picked in: its tap reaches the whole screen's handler next, with the buttons already gone. */
  private pickedFrame = -1;

  private pickChoice(i: number): void {
    this.pickedFrame = this.game.loop.frame;
    this.clearChoices();
    this.dialogue.choose(i);
    this.show(this.dialogue.next());
  }

  private clearChoices(): void {
    for (const b of this.choiceButtons) b.destroy();
    this.choiceButtons = [];
  }

  // ------------------------------------------------------------------ map popout
  private showMapOverlay(open: boolean, view?: MapView): void {
    if (this.mapOpen && !open) this.mapClosedFrame = this.game.loop.frame;
    if (open) this.hint.close();
    this.mapOpen = open;
    this.mapView = open ? view : undefined;
    this.mapTaps.reset();
    this.mapHint = undefined;
    this.mapOverlay.removeAll(true);
    this.mapOverlay.setVisible(open);
    this.setTouchVisible(!open && !this.inDialogue);
    if (!open || !view) return;
    const { width, height } = viewSize(this);
    const { x, y, width: w, height: h } = view;
    const dim = (rx: number, ry: number, rw: number, rh: number) => this.add.rectangle(rx, ry, rw, rh, 0x000000, 0.6).setOrigin(0, 0);
    this.mapOverlay.add([
      dim(0, 0, width, y), dim(0, y + h, width, height - y - h), dim(0, y, x, h), dim(x + w, y, width - x - w, h),
      this.add.rectangle(x, y, w, h).setOrigin(0, 0).setStrokeStyle(3, COLORS.panelEdge),
      (this.mapHint = this.add.text(width / 2, y - 14, 'Map: double-tap a spot to go there. Tap outside to close.', {
        fontFamily: FONT, fontSize: '15px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5).setStroke('#000000', 4)),
      this.add.circle(x + 10, y + h + 9, 5, 0xff6b6b).setStrokeStyle(1.5, 0xffffff),
      this.add.text(x + 18, y + h + 9, 'you', { fontFamily: FONT, fontSize: '11px', color: '#ffffff' }).setOrigin(0, 0.5),
      this.add.circle(x + 58, y + h + 9, 5, 0xffd166).setStrokeStyle(1.5, 0x1d1b2e),
      this.add.text(x + 66, y + h + 9, 'goal', { fontFamily: FONT, fontSize: '11px', color: '#ffffff' }).setOrigin(0, 0.5),
      this.add.rectangle(x + 108, y + h + 9, 9, 9, 0x3f7ac8).setStrokeStyle(1.5, 0xffffff),
      this.add.text(x + 116, y + h + 9, 'home', { fontFamily: FONT, fontSize: '11px', color: '#ffffff' }).setOrigin(0, 0.5),
    ]);
  }

  // ------------------------------------------------------------------ touch controls
  /**
   * Floating joystick on the left half (it appears where the thumb lands), Action, Swap and Jump
   * buttons on the right. Buttons are at least 44 points, as Apple recommends (R12).
   */
  private buildTouchControls(): void {
    // Action does whatever fits where you stand: talk to someone, open or close a gate
    const action = this.makeButton('action', 'Action', 0x3f7ac8, () => (inputState.action = true));
    const swap = this.makeButton('swap', 'Swap', 0xac3232, () => (inputState.swap = true));
    const jump = this.makeButton('jump', 'Jump', 0x4b9a3c, () => (inputState.jump = true));
    this.lightUi = this.makeButton('light', 'Light', LIGHT_ON, () => (inputState.light = true));
    this.touchUi.push(...action, ...swap, ...jump, ...this.lightUi);
    this.dark = false;
    this.showLight();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.inDialogue || this.mapOpen || this.menu.isOpen || this.library.isOpen || this.minigame || this.game.loop.frame === this.mapClosedFrame || this.stick || p.worldX > viewSize(this).width / 2 || over.length) return;
      const base = this.add.circle(p.worldX, p.worldY, 40, 0xffffff, 0.18).setStrokeStyle(3, 0xffffff, 0.5).setDepth(50);
      const knob = this.add.circle(p.worldX, p.worldY, 18, 0xffffff, 0.55).setDepth(51);
      this.stick = { base, knob, id: p.id, x: p.worldX, y: p.worldY };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const s = this.stick;
      if (!s || p.id !== s.id) return;
      const dx = p.worldX - s.x;
      const dy = p.worldY - s.y;
      const len = Math.hypot(dx, dy);
      const max = 40;
      const k = len > max ? max / len : 1;
      s.knob.setPosition(s.x + dx * k, s.y + dy * k);
      const dead = 6;
      inputState.stickX = len > dead ? (dx * k) / max : 0;
      inputState.stickY = len > dead ? (dy * k) / max : 0;
    });
    const release = (p?: Phaser.Input.Pointer) => {
      const s = this.stick;
      if (!s || (p && p.id !== s.id)) return;
      s.base.destroy();
      s.knob.destroy();
      this.stick = undefined;
      inputState.stickX = inputState.stickY = 0;
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);
    // when the game goes into the background the finger may never be reported as lifted: let go of the
    // stick, or the twin would walk on by herself afterwards and no new touch could take over
    const letGo = () => release();
    for (const e of [Phaser.Core.Events.BLUR, Phaser.Core.Events.HIDDEN]) {
      this.game.events.on(e, letGo);
      this.events.once('shutdown', () => this.game.events.off(e, letGo));
    }
  }

  private makeButton(name: string, label: string, color: number, onTap: () => void): Phaser.GameObjects.GameObject[] {
    const c = this.add.circle(0, 0, 30, color, 0.85).setStrokeStyle(3, 0xffffff).setDepth(60).setName(`btn-${name}`)
      .setInteractive({ useHandCursor: true });
    const t = this.add.text(0, 0, label, { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setDepth(61).setName(`lbl-${name}`);
    c.on('pointerdown', () => {
      onTap();
      this.tweens.add({ targets: c, scale: { from: 0.85, to: 1 }, duration: 120 });
    });
    return [c, t];
  }

  private layoutTouch(): void {
    if (!this.touchUi.length) return;
    const { width, height } = viewSize(this);
    const place = (name: string, x: number, y: number) => {
      (this.children.getByName(`btn-${name}`) as Phaser.GameObjects.Arc).setPosition(x, y);
      (this.children.getByName(`lbl-${name}`) as Phaser.GameObjects.Text).setPosition(x, y);
    };
    place('action', width - 52, height - 60);
    place('swap', width - 122, height - 36);
    place('jump', width - 112, height - 106);
    place('light', width - 188, height - 36);
  }

  private showLight(): void {
    for (const o of this.lightUi) (o as Phaser.GameObjects.Arc).setVisible(this.touchShown && this.dark);
  }

  private setTouchVisible(v: boolean): void {
    this.touchShown = v;
    for (const o of this.touchUi) (o as Phaser.GameObjects.Arc).setVisible(v);
    this.showLight();
    if (!v && this.stick) {
      this.stick.base.destroy();
      this.stick.knob.destroy();
      this.stick = undefined;
      inputState.stickX = inputState.stickY = 0;
    }
  }
}
