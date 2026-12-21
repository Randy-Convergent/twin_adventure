import * as Phaser from 'phaser';
import { FONT } from '../config';
import { Library, libraryKey, pageLabel, pagePicture, pageText, type LibraryInput } from '../services/library';
import { viewSize } from './view';

const PANEL = 0x1d1b2e;
const EDGE = 0xf4e9c8;
const PAPER = 0xfff8e7;
const INK = '#3a2f25';
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;

/**
 * The little free library on screen: a shelf of book covers to pick from, then the book itself,
 * one page at a time, with big Back, Next and Shelf buttons (or arrow keys, Enter and Esc, or a
 * controller's d-pad, A and B).
 *
 * Phaser idea: like the pause menu, it is one Container at a high depth in the HUD scene, rebuilt
 * from scratch whenever the view changes (the shelf, or a new page). Rebuilding a handful of shapes
 * and texts is cheap, and it keeps the drawing code a plain function of the Library's state.
 * A full-screen interactive rectangle at the back swallows taps meant for the game underneath.
 */
export class LibraryShelf {
  private root?: Phaser.GameObjects.Container;
  private covers: Phaser.GameObjects.Rectangle[] = [];
  /** Each cover's place in the whole list of books. */
  private coverIndex: number[] = [];
  private readonly library = new Library();

  constructor(
    private readonly scene: Phaser.Scene,
    /** Called once the library closes, so the scene can hand the game back. */
    private readonly onClose: () => void,
  ) {}

  get isOpen(): boolean {
    return !!this.root;
  }

  open(): void {
    if (this.root) return;
    this.library.open();
    this.draw();
  }

  close(): void {
    if (!this.root) return;
    this.root.destroy();
    this.root = undefined;
    this.covers = [];
    this.coverIndex = [];
    this.onClose();
  }

  /** Keyboard control while open. Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    const i = libraryKey(e.key);
    if (!this.root || !i) return false;
    this.press(i);
    return true;
  }

  /** A press from a key, a controller button or a button on screen. */
  press(i: LibraryInput): void {
    if (!this.root) return;
    if (this.library.input(i)) this.close();
    else this.draw();
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    this.root?.destroy();
    this.covers = [];
    this.coverIndex = [];
    const { width, height } = viewSize(this.scene);
    const shade = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.55).setOrigin(0, 0).setInteractive();
    this.root = this.scene.add.container(0, 0, [shade]).setDepth(300);
    if (this.library.view.kind === 'shelf') this.drawShelf(width, height);
    else this.drawPage(width, height);
  }

  private drawShelf(width: number, height: number): void {
    const s = this.scene;
    const pw = Math.min(width - 24, 500);
    this.add(s.add.rectangle(width / 2, height / 2 - 6, pw, height - 60, PANEL, 0.96).setStrokeStyle(3, EDGE));
    this.add(s.add.text(width / 2, 52, 'The Little Library', {
      fontFamily: FONT, fontSize: '22px', color: '#ffd166', fontStyle: 'bold',
    }).setOrigin(0.5).setStroke('#000000', 4));
    const lib = this.library;
    const many = lib.shelfCount > 1;
    this.add(s.add.text(width / 2, 78, many ? `Pick a book to read  ·  shelf ${lib.shelf + 1} of ${lib.shelfCount}` : 'Pick a book to read', {
      fontFamily: FONT, fontSize: '13px', color: '#ffffff',
    }).setOrigin(0.5));
    // the books stand in two rows of two, each a coloured cover with its title
    // with more than one shelf, arrows at the sides go to the next or previous shelf
    const bw = Math.min(many ? 180 : 210, pw / 2 - (many ? 44 : 20));
    const bh = 72;
    lib.shelfBooks.forEach(({ book, index: i }, k) => {
      const x = width / 2 + (k % 2 === 0 ? -1 : 1) * (bw / 2 + 8);
      const y = 132 + Math.floor(k / 2) * (bh + 12);
      const color = Phaser.Display.Color.HexStringToColor(book.cover).color;
      const cover = s.add.rectangle(0, 0, bw, bh, color).setStrokeStyle(3, 0xffffff);
      const spine = s.add.rectangle(-bw / 2 + 8, 0, 6, bh - 6, 0x000000, 0.25);
      const title = s.add.text(6, 0, book.title, {
        fontFamily: FONT, fontSize: '15px', color: '#ffffff', fontStyle: 'bold', align: 'center', wordWrap: { width: bw - 34 },
      }).setOrigin(0.5).setStroke('#000000', 3);
      const box = s.add.container(x, y, [cover, spine, title]).setSize(bw, bh).setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => {
        this.library.pick(i);
        this.draw();
      });
      this.covers.push(cover);
      this.coverIndex.push(i);
      this.add(box);
    });
    if (many) {
      const ax = bw + 8 + 30;
      this.button(width / 2 - ax, 132 + (bh + 12) / 2, 44, '◀', () => this.flip(-1));
      this.button(width / 2 + ax, 132 + (bh + 12) / 2, 44, '▶', () => this.flip(1));
    }
    this.button(width / 2, height - 68, 160, 'Close', () => this.close());
    this.covers.forEach((c, j) => {
      const on = this.coverIndex[j] === lib.selected;
      c.setStrokeStyle(on ? 4 : 3, on ? GOLD : 0xffffff);
    });
  }

  private drawPage(width: number, height: number): void {
    const s = this.scene;
    const v = this.library.view;
    const book = this.library.book;
    if (v.kind !== 'book' || !book) return;
    const pw = Math.min(width - 24, 520);
    const ph = height - 84;
    const top = 14;
    // a cream page with a coloured edge in the book's cover colour
    const color = Phaser.Display.Color.HexStringToColor(book.cover).color;
    this.add(s.add.rectangle(width / 2, top + ph / 2, pw + 12, ph + 12, color).setStrokeStyle(3, EDGE));
    this.add(s.add.rectangle(width / 2, top + ph / 2, pw, ph, PAPER));
    this.add(s.add.text(width / 2, top + 22, book.title, {
      fontFamily: FONT, fontSize: '15px', color: INK, fontStyle: 'bold italic', align: 'center', wordWrap: { width: pw - 40 },
    }).setOrigin(0.5));
    const page = book.pages[v.page]!;
    const pic = pagePicture(page);
    const midY = top + ph / 2 + 6;
    if (pic && s.textures.exists(`book-${pic}`)) {
      // a picture on the left (400 x 300 px shown at 200 x 150 points: sharp under the 2x UI zoom), the words on the right
      const left = width / 2 - pw / 2;
      const img = s.add.image(left + 24 + 100, midY, `book-${pic}`).setScale(0.5);
      this.add(s.add.rectangle(img.x + 3, img.y + 4, img.displayWidth, img.displayHeight, 0x000000, 0.18));
      this.add(img);
      this.add(s.add.rectangle(img.x, img.y, img.displayWidth, img.displayHeight).setStrokeStyle(2, 0x3a2f25));
      const tw = pw - 24 - 200 - 20 - 20;
      this.add(s.add.text(left + 24 + 200 + 20 + tw / 2, midY, pageText(page), {
        fontFamily: FONT, fontSize: '16px', color: INK, align: 'center', lineSpacing: 4, wordWrap: { width: tw },
      }).setOrigin(0.5));
    } else {
      this.add(s.add.text(width / 2, midY, pageText(page), {
        fontFamily: FONT, fontSize: '18px', color: INK, align: 'center', lineSpacing: 5, wordWrap: { width: pw - 60 },
      }).setOrigin(0.5));
    }
    this.add(s.add.text(width / 2, top + ph - 16, pageLabel(v.page, book.pages.length), {
      fontFamily: FONT, fontSize: '12px', color: '#8a7a66',
    }).setOrigin(0.5));
    const y = height - 34;
    if (v.page > 0) this.button(width / 2 - 170, y, 130, '◀ Back', () => this.press('prev'));
    this.button(width / 2, y, 130, 'Shelf', () => this.press('back'));
    this.button(width / 2 + 170, y, 130, this.library.isLastPage ? 'The End ✓' : 'Next ▶', () => this.press('next'), true);
  }

  /** The shelf arrows: show the next or previous four books. */
  private flip(dir: 1 | -1): void {
    this.library.turnShelf(dir);
    this.draw();
  }

  private add(o: Phaser.GameObjects.GameObject): void {
    this.root?.add(o);
  }

  private button(x: number, y: number, w: number, label: string, run: () => void, primary = false): void {
    const bg = this.scene.add.rectangle(0, 0, w, BTN_H, primary ? BTN : BTN_IDLE).setStrokeStyle(3, primary ? GOLD : 0xffffff);
    const t = this.scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: '16px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    const box = this.scene.add.container(x, y, [bg, t]).setSize(w, BTN_H).setInteractive({ useHandCursor: true });
    box.on('pointerdown', run);
    this.add(box);
  }
}
