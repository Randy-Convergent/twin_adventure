import * as Phaser from 'phaser';
import { FONT } from '../config';
import { CONTROLS, MENU_ITEMS, needsConfirm, questLineText, stepVolume, volumeBars, type MenuAction, type QuestLine } from '../services/menu';
import { viewSize } from './view';
import { INTRO_QUEST } from '../services/save';
import { LOOKS, LOOK_IDS, lookOn, type LookId } from '../services/looks';
import { TIMES, nextTime, timeOfDay, type TimeOfDay } from '../services/daylight';
import { TEXT_SPEEDS, nextTextSpeed, settings, type TextSpeed } from '../services/settings';

/** What the menu asks its scene to do. The scene turns these into event-bus messages. */
export interface PauseMenuHandlers {
  /** A main-page action other than the pages the menu shows itself (controls, settings). */
  act(action: Exclude<MenuAction, 'quests' | 'controls' | 'settings' | 'save'>): void;
  /** The quests to list (names already filled in), and the "Unlock all games" switch. */
  quests(): QuestLine[];
  unlockAll(): boolean;
  setUnlockAll(on: boolean): void;
  /** Follow the next active side quest (the goal line and arrow switch to it). */
  followNext(): void;
  toggleMute(): void;
  setVolume(v: number): void;
  /** How fast the words in the dialogue box appear, and whether the yellow arrow points the way. */
  setTextSpeed(speed: TextSpeed): void;
  setGuideArrow(on: boolean): void;
  /** Dress the neighborhood for the season, or not (the snow, the Christmas lights). */
  setLook(id: LookId, on: boolean): void;
  /** Let day and night take turns, or keep it always day or always night. */
  setTime(time: TimeOfDay): void;
  /** Download everything the game keeps as a save file. */
  exportSave(): void;
  /** Ask for a save file and load it; `failed` runs if the file isn't a save file. */
  importSave(failed: () => void): void;
  /** Erase everything the game keeps and open it like new; `failed` runs if the browser refuses. */
  freshStart(failed: () => void): void;
}

const PANEL = 0x1d1b2e;
const EDGE = 0xf4e9c8;
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;

type Button = { box: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Rectangle; run: () => void };

/**
 * The pause menu: a dark panel over the game with big buttons (tap them, or use the arrow keys and
 * Enter). Pages: the main list, Controls, Settings (sound, text speed, the yellow arrow, the snow, Christmas lights, day and night), Save file (download or load
 * one, or a fresh start, which asks twice), and "Are you sure?" before starting over.
 *
 * Phaser idea: everything sits in one Container at a high depth, drawn by the HUD scene (which keeps
 * running) while the World scene is paused underneath. A full-screen interactive rectangle at the back
 * swallows taps so they don't reach the joystick or the dialogue.
 */
export class PauseMenu {
  private root?: Phaser.GameObjects.Container;
  private buttons: Button[] = [];
  private selected = 0;
  private page: 'main' | 'quests' | 'controls' | 'settings' | 'save' | 'confirm' = 'main';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly handlers: PauseMenuHandlers,
  ) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  open(): void {
    if (this.root) return;
    this.showMain();
  }

  close(): void {
    this.root?.destroy();
    this.root = undefined;
    this.buttons = [];
  }

  /** Esc or P: back to the main page, or close from there. */
  back(): void {
    if (this.page === 'main') this.close();
    else this.showMain();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.root) return false;
    const k = e.key;
    const cols = this.page === 'main' ? 2 : 1;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.highlight(this.selected - 1);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.highlight(this.selected + 1);
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') this.highlight(this.selected - cols);
    else if (k === 'ArrowDown' || k === 's' || k === 'S') this.highlight(this.selected + cols);
    else if (k === 'Enter' || k === ' ' || k === 'e' || k === 'E') this.buttons[this.selected]?.run();
    else return false;
    return true;
  }

  // ------------------------------------------------------------------ pages
  private showMain(): void {
    this.reset('main', 'Paused');
    const { width } = viewSize(this.scene);
    const bw = 200;
    MENU_ITEMS.forEach((item, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = width / 2 + (col === 0 ? -1 : 1) * (bw / 2 + 8);
      const y = 110 + row * (BTN_H + 12);
      this.button(x, y, bw, item.label, () => this.choose(item.action));
    });
    this.highlight(0);
  }

  private choose(action: MenuAction): void {
    if (action === 'controls') return this.showControls();
    if (action === 'settings') return this.showSettings();
    if (action === 'save') return this.showSave();
    if (action === 'quests') return this.showQuests();
    if (needsConfirm(action)) return this.showConfirm(action as 'restart');
    this.close();
    this.handlers.act(action);
  }

  private showControls(): void {
    this.reset('controls', 'Controls');
    const { width } = viewSize(this.scene);
    CONTROLS.forEach(([what, how], i) => {
      const y = 82 + i * 17.5; // close together, so the last row and Back fit inside the panel
      this.add(this.scene.add.text(width / 2 - 200, y, what, { fontFamily: FONT, fontSize: '14px', color: '#ffd166', fontStyle: 'bold' }).setOrigin(0, 0.5));
      const line = this.scene.add.text(width / 2 - 90, y, how, { fontFamily: FONT, fontSize: '13px', color: '#ffffff' }).setOrigin(0, 0.5);
      // fonts are wider on some devices: a line too long for the panel is drawn a little smaller
      this.add(line.setScale(Math.min(1, 320 / line.width)));
    });
    this.button(width / 2, 82 + CONTROLS.length * 17.5 + 22, 180, 'Back', () => this.showMain());
    this.highlight(0);
  }

  private showSettings(): void {
    this.reset('settings', 'Settings');
    const { width } = viewSize(this.scene);
    const sound = this.scene.sound;
    // sound on or off, and the volume, on one row
    this.toggle(width / 2 - 120, 118, 200, () => `Sound: ${sound.mute ? 'off' : 'on'}`, () => this.handlers.toggleMute());
    this.add(this.scene.add.text(width / 2 + 108, 100, 'Volume', { fontFamily: FONT, fontSize: '13px', color: '#ffffff' }).setOrigin(0.5));
    const bars = this.scene.add.text(width / 2 + 108, 122, volumeBars(sound.volume), {
      fontFamily: FONT, fontSize: '22px', color: '#ffd166',
    }).setOrigin(0.5);
    this.add(bars);
    const change = (dir: 1 | -1) => {
      const v = stepVolume(sound.volume, dir);
      this.handlers.setVolume(v);
      bars.setText(volumeBars(v));
    };
    this.button(width / 2 + 20, 118, 48, '−', () => change(-1));
    this.button(width / 2 + 196, 118, 48, '+', () => change(1));
    // two buttons to a row
    this.toggle(width / 2 - 112, 174, 212, () => `Text speed: ${TEXT_SPEEDS[settings().textSpeed].label}`,
      () => this.handlers.setTextSpeed(nextTextSpeed(settings().textSpeed)));
    this.toggle(width / 2 + 112, 174, 212, () => `Yellow arrow: ${settings().guideArrow ? 'on' : 'off'}`,
      () => this.handlers.setGuideArrow(!settings().guideArrow));
    const place = (i: number) => [width / 2 + (i % 2 ? 112 : -112), 230 + Math.floor(i / 2) * 56] as const;
    LOOK_IDS.forEach((id, i) => {
      this.toggle(...place(i), 212, () => `${LOOKS[id].label}: ${lookOn(id) ? 'on' : 'off'}`, () => this.handlers.setLook(id, !lookOn(id)));
    });
    this.toggle(...place(LOOK_IDS.length), 212, () => `Time: ${TIMES[timeOfDay()]}`, () => this.handlers.setTime(nextTime(timeOfDay())));
    this.button(...place(LOOK_IDS.length + 1), 212, 'Back', () => this.showMain());
    this.highlight(0);
  }

  /** The quests so far (done, under way, offered), and the switch that opens every minigame without its quest. */
  private showQuests(): void {
    this.reset('quests', 'Quests');
    const { width } = viewSize(this.scene);
    const lines = this.handlers.quests().slice(0, 7);
    if (!lines.length) lines.push({ id: '', title: 'No quests yet', state: 'available', note: 'look for a ! over someone' });
    lines.forEach((q, i) => {
      const color = q.state === 'done' ? '#9be89b' : q.state === 'active' ? '#ffd166' : '#ffffff';
      this.add(this.scene.add.text(width / 2 - 200, 86 + i * 20, questLineText(q), {
        fontFamily: FONT, fontSize: '13px', color, wordWrap: { width: 400 },
      }).setOrigin(0, 0.5));
    });
    const label = () => `Unlock all games: ${this.handlers.unlockAll() ? 'on' : 'off'}`;
    // with two or more side quests under way, a button switches which one the goal line follows
    const following = lines.filter((q) => q.state === 'active' && q.id !== INTRO_QUEST).length > 1;
    if (following) {
      this.button(width / 2 - 112, 248, 210, 'Follow next quest', () => {
        this.handlers.followNext();
        this.showQuests();
      });
    }
    this.toggle(following ? width / 2 + 112 : width / 2, 248, following ? 210 : 260, label,
      () => this.handlers.setUnlockAll(!this.handlers.unlockAll()));
    this.button(width / 2, 298, 180, 'Back', () => this.showMain());
    this.highlight(0);
  }

  private showSave(): void {
    this.reset('save', 'Save file');
    const { width } = viewSize(this.scene);
    const note = this.scene.add.text(width / 2, 104, 'The adventure saves by itself.\nYou can also keep a copy as a file, or load one.', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5);
    this.add(note);
    this.button(width / 2, 160, 260, 'Download save file', () => {
      this.handlers.exportSave();
      note.setText('Saved! Look for the file in Downloads\n(on the iPad: Save to Files).');
    });
    this.button(width / 2, 216, 260, 'Load a save file', () => {
      this.handlers.importSave(() => note.setText("That file isn't a save file from this game.\nNothing was changed."));
    });
    this.button(width / 2 - 100, 272, 180, 'Back', () => this.showMain());
    this.button(width / 2 + 100, 272, 180, 'Fresh start', () => this.showFreshStart());
    this.highlight(0);
  }

  /** What a fresh start erases, and the first of two questions. "No" is picked to start with on both. */
  private showFreshStart(): void {
    this.reset('confirm', 'Fresh start?');
    const { width } = viewSize(this.scene);
    this.add(this.scene.add.text(width / 2, 130, [
      'This erases everything the game keeps on this device:',
      'the adventure, quests, stickers, books, fish, scores',
      'and settings. The game will be like new.',
      '',
      'To keep a copy, download a save file first.',
    ], { fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center' }).setOrigin(0.5));
    this.button(width / 2 - 100, 220, 180, 'No, keep it all', () => this.showSave());
    this.button(width / 2 + 100, 220, 180, 'Yes, erase it all', () => this.showFreshStartSure());
    this.highlight(0);
  }

  /** The second question. The buttons trade places, so a quick double tap lands on "No". */
  private showFreshStartSure(): void {
    this.reset('confirm', 'Are you really sure?');
    const { width } = viewSize(this.scene);
    const note = this.scene.add.text(width / 2, 130, "Everything will be gone.\nYou can't undo this.", {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff', align: 'center',
    }).setOrigin(0.5);
    this.add(note);
    this.button(width / 2 - 100, 220, 180, 'Erase everything', () => {
      this.handlers.freshStart(() => note.setText("This browser wouldn't erase it.\nClose the game, open it and try again."));
    });
    this.button(width / 2 + 100, 220, 180, 'No, keep it all', () => this.showSave());
    this.highlight(1);
  }

  private showConfirm(action: 'restart'): void {
    this.reset('confirm', 'Start the adventure over?');
    const { width } = viewSize(this.scene);
    this.add(this.scene.add.text(width / 2, 120, 'The saved adventure will be erased.', {
      fontFamily: FONT, fontSize: '14px', color: '#ffffff',
    }).setOrigin(0.5));
    this.button(width / 2 - 100, 180, 170, 'No, keep playing', () => this.showMain());
    this.button(width / 2 + 100, 180, 170, 'Yes, start over', () => {
      this.close();
      this.handlers.act(action);
    });
    this.highlight(0);
  }

  // ------------------------------------------------------------------ drawing
  private reset(page: PauseMenu['page'], title: string): void {
    this.close();
    this.page = page;
    const { width, height } = viewSize(this.scene);
    const shade = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.55).setOrigin(0, 0).setInteractive();
    const panel = this.scene.add.rectangle(width / 2, height / 2 - 6, Math.min(width - 24, 480), height - 60, PANEL, 0.96)
      .setStrokeStyle(3, EDGE);
    const heading = this.scene.add.text(width / 2, 58, title, {
      fontFamily: FONT, fontSize: '22px', color: '#ffd166', fontStyle: 'bold',
    }).setOrigin(0.5).setStroke('#000000', 4);
    this.root = this.scene.add.container(0, 0, [shade, panel, heading]).setDepth(300);
  }

  private add(o: Phaser.GameObjects.GameObject): void {
    this.root?.add(o);
  }

  private button(x: number, y: number, w: number, label: string, run: () => void): Button {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, BTN_IDLE).setStrokeStyle(3, 0xffffff);
    const t = this.scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, t]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    const b = { box, bg, run };
    box.on('pointerdown', () => {
      this.highlight(this.buttons.indexOf(b));
      run();
    });
    this.buttons.push(b);
    this.add(box);
    return b;
  }

  /** A button that changes a setting and then shows its new value in its own label. */
  private toggle(x: number, y: number, w: number, label: () => string, change: () => void): Button {
    const b = this.button(x, y, w, label(), () => {
      change();
      (b.box.list[1] as Phaser.GameObjects.Text).setText(label());
    });
    return b;
  }

  private highlight(i: number): void {
    const n = this.buttons.length;
    if (!n) return;
    this.selected = ((i % n) + n) % n;
    this.buttons.forEach((b, j) => {
      b.bg.setFillStyle(j === this.selected ? BTN : BTN_IDLE).setStrokeStyle(3, j === this.selected ? GOLD : 0xffffff);
    });
  }
}
