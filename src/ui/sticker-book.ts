import * as Phaser from 'phaser';
import { FONT } from '../config';
import { faceFor } from '../services/family';
import { PETS, type PetId } from '../services/scenarios';
import { PAGES, STICKERS, howToGet, stickerBook, type QuestNote, type Sticker, type StickerPage } from '../services/stickers';
import { itemKey, makeQuestItemTextures } from '../objects/quest-items';
import { viewSize } from './view';

const PAPER = 0xfff6df;
const INK = '#3b2f4a';
const GOLD = 0xffd166;

/** What the book asks the HUD for: the quests (for the hints) and names for the {braces}. */
export interface StickerBookHandlers {
  quests(): readonly QuestNote[];
  fill(text: string): string;
  closed(): void;
}

/**
 * The sticker book: three pages of stickers, with a gray shape and a "?" for each one still to get.
 * Tapping a space (or moving to it with the arrow keys) says who it is or how to get it. The HUD
 * draws it over the paused game, like the pause menu.
 *
 * Phaser idea: a missing sticker is the same picture filled with one flat color (setTint with
 * TintModes.FILL), which leaves only its outline to guess from.
 */
export class StickerBookView {
  private root?: Phaser.GameObjects.Container;
  private page: StickerPage = 'friends';
  private selected = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly handlers: StickerBookHandlers) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  open(): void {
    makeQuestItemTextures(this.scene, STICKERS.flatMap((s) => ('item' in s.art ? [s.art.item] : [])));
    this.selected = 0;
    this.draw();
  }

  close(): void {
    if (!this.root) return;
    this.destroy();
    this.handlers.closed();
  }

  /** Taken away without a word (the HUD is shutting down, or draws it again). */
  destroy(): void {
    this.root?.destroy();
    this.root = undefined;
  }

  layout(): void {
    if (this.root) this.draw();
  }

  key(e: { key: string }): void {
    const k = e.key.toLowerCase();
    const n = this.stickers.length;
    if (k === 'escape' || k === 'p' || k === 'b' || k === ' ' || k === 'enter' || k === 'e') this.close();
    else if (k === 'tab' || k === 'q') this.turn(1);
    else if (k === 'arrowright' || k === 'd') this.selected + 1 < n ? this.pick(this.selected + 1) : this.turn(1);
    else if (k === 'arrowleft' || k === 'a') this.selected > 0 ? this.pick(this.selected - 1) : this.turn(-1);
    else if ((k === 'arrowdown' || k === 's') && this.selected + this.cols < n) this.pick(this.selected + this.cols);
    else if ((k === 'arrowup' || k === 'w') && this.selected >= this.cols) this.pick(this.selected - this.cols);
  }

  /** How many stickers go in a row: the fewer there are on a page, the bigger they get. */
  private get cols(): number {
    const n = this.stickers.length;
    return n <= 6 ? 3 : n <= 8 ? 4 : 6;
  }

  private get stickers(): Sticker[] {
    return STICKERS.filter((s) => s.page === this.page);
  }

  private turn(by: number): void {
    const i = PAGES.findIndex((p) => p.id === this.page);
    this.show(PAGES[(i + by + PAGES.length) % PAGES.length]!.id);
  }

  private show(page: StickerPage): void {
    this.page = page;
    this.selected = 0;
    this.draw();
  }

  private pick(i: number): void {
    this.selected = i;
    this.draw();
  }

  private draw(): void {
    this.destroy();
    const s = this.scene;
    const { width, height } = viewSize(s);
    const w = Math.min(width - 16, 612);
    const left = width / 2 - w / 2;
    const parts: Phaser.GameObjects.GameObject[] = [
      s.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0, 0).setInteractive(), // swallows taps
      s.add.rectangle(width / 2, height / 2, w, height - 12, PAPER).setStrokeStyle(4, 0xb8763a),
    ];
    const text = (x: number, y: number, t: string, size: number, color = INK, bold = true) => {
      const o = s.add.text(x, y, t, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center' });
      parts.push(o);
      return o;
    };
    const button = (x: number, bw: number, label: string, on: boolean, run: () => void) => {
      const b = s.add.rectangle(x, 34, bw, 44, on ? 0x3f7ac8 : 0x8a7f99).setStrokeStyle(2, on ? GOLD : 0xffffff).setInteractive({ useHandCursor: true });
      b.on('pointerdown', run);
      parts.push(b);
      text(x, 34, label, 14, '#ffffff').setOrigin(0.5);
    };
    PAGES.forEach((p, i) => {
      const { have, of } = stickerBook().count(p.id);
      button(left + 82 + i * 146, 138, `${p.label} ${have}/${of}${have === of ? ' ★' : ''}`, p.id === this.page, () => this.show(p.id));
    });
    button(left + w - 74, 116, 'Close', false, () => this.close());

    const list = this.stickers;
    const cols = this.cols;
    const top = 62;
    const room = height - 62 - top; // between the tabs and the words at the bottom
    const cw = Math.min(140, (w - 20) / cols);
    const ch = Math.min(112, room / Math.ceil(list.length / cols));
    const x0 = width / 2 - ((cols - 1) * cw) / 2;
    list.forEach((st, i) => {
      const x = x0 + (i % cols) * cw;
      const y = top + ch / 2 + Math.floor(i / cols) * ch;
      const has = stickerBook().has(st.id);
      const on = i === this.selected;
      const cell = s.add.rectangle(x, y, cw - 6, ch - 6, has ? 0xffffff : 0xeadfc6)
        .setStrokeStyle(on ? 3 : 1.5, on ? 0xe0862e : 0xc9b98f).setInteractive({ useHandCursor: true });
      cell.on('pointerdown', () => this.pick(i));
      parts.push(cell);
      const art = this.art(st, x, y - 8, Math.min(ch - 28, cw - 20));
      if (art) parts.push(has ? art : art.setTint(0xb9ab8c).setTintMode(Phaser.TintModes.FILL));
      if (!has) text(x, y - 8, '?', 22, '#ffffff').setOrigin(0.5).setStroke('#7d6f55', 4);
      const name = text(x, y + ch / 2 - 13, has ? this.handlers.fill(st.name) : '???', ch > 90 ? 13 : 11).setOrigin(0.5);
      if (name.width > cw - 10) name.setScale((cw - 10) / name.width);
    });

    const st = list[this.selected];
    if (st) {
      const has = stickerBook().has(st.id);
      const about = has
        ? `${st.name}: ${st.page === 'games' ? 'you can play it any time!' : 'you made a friend!'}`
        : howToGet(st, this.handlers.quests());
      text(width / 2, height - 42, this.handlers.fill(about), 16).setOrigin(0.5).setWordWrapWidth(w - 40);
    }
    text(width / 2, height - 17, 'Tap a space to see who or what goes there', 11, '#7d6f55', false).setOrigin(0.5);
    this.root = s.add.container(0, 0, parts).setDepth(310);
  }

  /** The sticker's picture, `size` points tall or wide, whichever is more. */
  private art(st: Sticker, x: number, y: number, size: number): Phaser.GameObjects.Image | undefined {
    const s = this.scene;
    let key: string;
    let frame: number | undefined;
    if ('face' in st.art) {
      const f = faceFor(this.handlers.fill(st.art.face));
      key = f?.portrait ? `portrait-${f.portrait}` : f?.sprite ?? '';
      if (!f?.portrait) frame = PETS[key as PetId]?.restFrame ?? 0;
    } else if ('sprite' in st.art) {
      key = st.art.sprite;
      frame = 0;
    } else key = itemKey(st.art.item);
    if (!s.textures.exists(key)) return undefined;
    const img = s.add.image(x, y, key, frame);
    return img.setScale(size / Math.max(img.width, img.height));
  }
}
