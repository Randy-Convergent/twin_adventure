import * as Phaser from 'phaser';
import { bus } from '../services/event-bus';
import { FONT } from '../config';
import { family, petName } from '../services/family';
import { fillNames } from '../services/quest';
import {
  PETS, SCENARIOS, defaultScenario, rememberScenario, scenarioById, scenarioLabel, setScenario, stepScenario, type Scenario,
} from '../services/scenarios';
import { canContinue, loadSave, setResume } from '../services/save';
import { storage } from '../services/storage';
import { choiceKey, choicePush } from '../services/choice';
import { PAD, PadReader, loadPlayerCount, playerCount, savePlayerCount, setPlayerCount, type PlayerCount } from '../services/players';
import { padSeats, readPads } from '../services/pads';
import { castLayout, castMembers } from '../services/cast';
import { addMuteButton } from '../audio/mute-button';
import { ChoiceButtons } from '../ui/choice-buttons';
import { MUTE_KEY } from '../services/audio-plan';
import { addStanding } from '../objects/standing';
import { onNewSize, smoothStretch, useUiCamera, viewSize } from '../ui/view';

/** The row of pet buttons: how far down it is (points) and how big an area around it is only for picking a pet. */
const PETS_Y = 192;
const PETS_AREA = { w: 380, h: 56 };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  /** What was chosen before the screen changed shape, while the title is drawn again. (Not passed as scene data: Phaser keeps that for every later visit.) */
  private picked: { scenario?: Scenario; players?: PlayerCount } = {};

  create(): void {
    const picked = this.picked;
    this.picked = {};
    bus.emit('update-safe', true); // see services/update-gate.ts
    useUiCamera(this);
    smoothStretch(this);
    const { width, height } = viewSize(this);
    this.cameras.main.setBackgroundColor('#6abe30');
    // a strip of grass tiles and some flowers for a little scenery
    for (let x = 0; x < width; x += 32) {
      for (let y = 0; y < height; y += 32) this.add.image(x + 16, y + 16, 'tilesheet', (x * 7 + y * 3) % 5 === 0 ? 1 : 0).setScale(0.5);
    }
    this.add.rectangle(width / 2, 92, width - 80, 110, 0x1d1b2e, 0.85).setStrokeStyle(3, 0xf4e9c8);
    this.add.text(width / 2, 70, family.title, { fontFamily: FONT, fontSize: '40px', color: '#ffd166', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 6);
    const subtitle = this.add.text(width / 2, 118, '', { fontFamily: FONT, fontSize: '26px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5);

    // ---- a saved adventure: its pet is picked, and starting carries on from the save (services/save.ts)
    const saved = loadSave(storage());
    const savedScenario = canContinue(saved) ? scenarioById(saved!.scenario) : undefined;

    // ---- which pet is lost: three buttons, the next one in the rotation picked to start with
    let chosen: Scenario = picked.scenario ?? savedScenario ?? defaultScenario(storage());
    const label = this.add.text(width / 2, 155, '', { fontFamily: FONT, fontSize: '12px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 4);
    const buttons = SCENARIOS.map((sc, i) => {
      const look = PETS[sc.pet];
      const bg = this.add.rectangle(0, 0, 112, 44, 0x1d1b2e, 0.8).setStrokeStyle(2, 0xf4e9c8);
      const pic = this.add.sprite(-34, 8, look.sprite, look.restFrame).setOrigin(0.5, 1).setScale(look.kind === 'dog' ? 0.5 : 0.55);
      if (look.kind === 'dog') pic.setFrame(look.restFrame).setY(10);
      const name = this.add.text(12, 0, petName(sc.pet), { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5).setStroke('#000000', 4);
      const b = this.add.container(width / 2 + (i - (SCENARIOS.length - 1) / 2) * 124, PETS_Y, [bg, pic, name])
        .setSize(112, 44).setInteractive({ useHandCursor: true });
      b.on('pointerdown', () => { if (!this.asking) show(sc); });
      return { sc, bg, b };
    });
    const show = (sc: Scenario) => {
      chosen = sc;
      setScenario(sc);
      subtitle.setText(fillNames(family.subtitle, { pet: petName(sc.pet) }));
      label.setText(scenarioLabel(sc, petName(sc.pet)));
      for (const x of buttons) {
        const on = x.sc === sc;
        x.bg.setFillStyle(on ? 0x3a7d44 : 0x1d1b2e, on ? 0.95 : 0.8).setStrokeStyle(on ? 3 : 2, on ? 0xffd166 : 0xf4e9c8);
        x.b.setScale(on ? 1.08 : 1);
      }
      // picking another pet than the saved adventure's starts a new adventure instead
      this.showPrompt();
    };
    let prompt: Phaser.GameObjects.Text | undefined;
    this.padsIn = false;
    this.showPrompt = () => {
      const to = savedScenario === chosen ? 'to continue' : savedScenario ? 'to start a new adventure' : 'to start';
      // a browser plays no sound until the screen is tapped (or a key pressed): a controller doesn't count
      prompt?.setText(!this.padsIn ? `Tap ${to}` : this.sound.locked ? `Tap the screen ${to} with sound` : `Press A ${to}`);
    };

    // the whole cast in a line, each with a name tag under their feet
    const feet = height - 72; // (their name tags stay clear of the "1 player" button)
    const cast = castMembers();
    castLayout(cast.length, width).forEach((x, i) => {
      const m = cast[i]!;
      if (m.pet) {
        const s = this.add.sprite(x, feet + 4, m.sprite, m.frame).setOrigin(0.5, 1).setScale(0.7);
        if (m.anim) s.play(m.anim);
      } else addStanding(this, x, feet, m.sprite, 0.75).setOrigin(0.5, 1);
      this.add.text(x, feet + 8, m.name, { fontFamily: FONT, fontSize: '13px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5, 0).setStroke('#000000', 4);
    });

    prompt = this.add.text(width / 2, height - 22, '', { fontFamily: FONT, fontSize: '20px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 5);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
    show(chosen);
    this.add.text(width - 118, height - 4, `v${__APP_VERSION__}`, { fontFamily: FONT, fontSize: '10px', color: '#ffffff' }).setOrigin(1, 1);

    const mute = addMuteButton(this, 28, height - 28);

    // ---- one or two players (two: each twin has a player, with controllers or half the keyboard each)
    let players: PlayerCount = picked.players ?? loadPlayerCount(storage());
    const pBg = this.add.rectangle(0, 0, 104, 40, 0x1d1b2e, 0.85).setStrokeStyle(2, 0xf4e9c8);
    const pText = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '14px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5).setStroke('#000000', 4);
    const playersButton = this.add.container(width - 58, height - 24, [pBg, pText]).setSize(104, 44).setInteractive({ useHandCursor: true });
    const showPlayers = (n: PlayerCount) => {
      players = n;
      setPlayerCount(n);
      pText.setText(n === 2 ? '2 players' : '1 player');
      pBg.setFillStyle(n === 2 ? 0x3a7d44 : 0x1d1b2e, n === 2 ? 0.95 : 0.85);
    };
    playersButton.on('pointerdown', () => { if (!this.asking) showPlayers(players === 1 ? 2 : 1); });
    showPlayers(players);
    this.togglePlayers = () => showPlayers(players === 1 ? 2 : 1);

    let started = false;
    const go = () => {
      if (started) return;
      started = true;
      setScenario(chosen);
      setPlayerCount(players);
      const resuming = chosen === savedScenario;
      setResume(resuming ? saved : null);
      // next time the title screen offers the next pet (a continued adventure keeps its place in the rotation)
      if (!resuming) rememberScenario(storage(), chosen);
      savePlayerCount(storage(), players);
      this.scene.start('world');
    };
    // Starting with another pet than the saved adventure's would replace that adventure, so ask first.
    this.asking = undefined;
    const tryStart = () => {
      if (started || this.asking) return;
      if (savedScenario && chosen !== savedScenario) this.asking = this.ask(petName(savedScenario.pet), () => { show(savedScenario); go(); }, go);
      else go();
    };
    // a tap on the sound button or a pet button should not start the game, and nor should a tap that just
    // misses a pet button (the question's buttons come up in that same place, see `ask`)
    const pets = [...buttons.map((x) => x.b as Phaser.GameObjects.GameObject), playersButton];
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      const nearPets = Math.abs(p.worldX - width / 2) < PETS_AREA.w / 2 && Math.abs(p.worldY - PETS_Y) < PETS_AREA.h / 2;
      if (!nearPets && !over.includes(mute) && !over.some((o) => pets.includes(o))) tryStart();
    });
    // the arrow keys or WASD pick the pet, 2 toggles two players; any other key starts
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      if (this.asking) return void this.asking.key(e);
      const c = choiceKey(e);
      if (c === 'prev') show(stepScenario(chosen, -1));
      else if (c === 'next') show(stepScenario(chosen, 1));
      else if (e.key === '1' || e.key === '2') showPlayers(e.key === '2' ? 2 : 1);
      else if (e.key.toLowerCase() !== MUTE_KEY) tryStart();
    });
    // a controller: the stick or d-pad picks the pet, Y switches 1 or 2 players, A or Start starts
    this.pickPet = (by) => show(stepScenario(chosen, by));
    this.start = tryStart;

    // Opened with the iPad held upright, everything is laid out for a tall screen, and once it is turned
    // the bottom of it (the line-up, the players button) would be out of sight. So draw it all again.
    onNewSize(this, () => {
      if (started) return;
      this.picked = { scenario: chosen, players };
      this.scene.restart();
    });
  }

  /** The buttons of the question below, while it is on the screen: they get every key and controller. */
  private asking?: ChoiceButtons;

  /**
   * "Start a new adventure?" over the title screen. Keeping the saved one is picked to start with.
   *
   * A second tap in the same place can't answer it: a tap that opens it is never near the pet buttons,
   * and that is right where both answers are. They also wait a moment before they take any press.
   */
  private ask(pet: string, keep: () => void, startNew: () => void): ChoiceButtons {
    const { width, height } = viewSize(this);
    // An interactive picture on top keeps taps from reaching the buttons under it. (Phaser only counts it
    // from the next frame on, so those buttons check `asking` too.)
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.6).setInteractive();
    const y = PETS_Y - 58;
    const panel = this.add.container(width / 2, y, [
      this.add.rectangle(0, 0, 440, 190, 0x1d1b2e, 0.98).setStrokeStyle(3, 0xf4e9c8),
      this.add.text(0, -68, 'Start a new adventure?', { fontFamily: FONT, fontSize: '22px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0.5),
      this.add.text(0, -10, `Your adventure with ${pet} is saved.\nIf you start a new one, the old one will be gone.\nYou will keep your stickers.`, {
        fontFamily: FONT, fontSize: '15px', color: '#ffffff', align: 'center', lineSpacing: 4,
      }).setOrigin(0.5),
    ]);
    return new ChoiceButtons(this, panel, PETS_Y - y, 168, [
      { label: 'Keep playing', run: keep },
      { label: 'Start a new one', run: startNew },
    ]);
  }

  private pads = [new PadReader(), new PadReader()];
  /** Is a controller connected? Then the prompt says which button starts. */
  private padsIn = false;
  private showPrompt: () => void = () => undefined;
  private pickPet: (by: number) => void = () => undefined;
  private togglePlayers: () => void = () => undefined;
  private start: () => void = () => undefined;

  update(_time: number, delta: number): void {
    this.asking?.tick(delta);
    padSeats.deal(); // who gets which controller is settled when the game starts
    const pads = readPads(playerCount());
    if (pads.some((p) => p) !== this.padsIn) {
      this.padsIn = !this.padsIn;
      this.showPrompt();
    }
    this.pads.forEach((r, i) => {
      r.read(pads[i]);
      const p = r.pressed;
      if (this.asking) return this.asking.pad(r.push, p.has(PAD.a) || p.has(PAD.start));
      if (r.push) this.pickPet(choicePush(r.push) === 'prev' ? -1 : 1);
      if (p.has(PAD.y)) this.togglePlayers();
      if (p.has(PAD.a) || p.has(PAD.start)) this.start();
    });
  }
}
