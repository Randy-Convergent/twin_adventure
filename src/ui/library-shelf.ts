import * as Phaser from 'phaser';
import { FONT } from '../config';
import { Library, bookcaseLayout, coverPicture, libraryKey, pageLabel, pagePicture, pageText, type LibraryInput } from '../services/library';
import { viewSize } from './view';

const EDGE = 0xf4e9c8;
const PAPER = 0xfff8e7;
const INK = '#3a2f25';
const BTN = 0x3f7ac8;
const BTN_IDLE = 0x2a2d4a;
const GOLD = 0xffd166;
/** The standalone library page's colours (tools/library_page/template.html, light theme). */
const WALL = 0x2f6b4f;
const WOOD = 0x9a6438;
const WOOD_DARK = 0x7a4b27;
/** Buttons are 44 points tall, the touch size Apple recommends. */
const BTN_H = 44;

/**
 * The little free library on screen: a wooden bookcase of picture covers to pick from (the same
 * look as the standalone library page), then the book itself,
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
    this.coverIndex = [];
    const { width, height } = viewSize(this.scene);
    const shade = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.55).setOrigin(0, 0).setInteractive();
    this.root = this.scene.add.container(0, 0, [shade]).setDepth(300);
    if (this.library.view.kind === 'shelf') this.drawShelf(width, height);
    else this.drawPage(width, height);
  }

  private drawShelf(width: number, height: number): void {
    const s = this.scene;
    const lib = this.library;
    const many = lib.shelfCount > 1;
    const L = bookcaseLayout(width, height, many);
    // the same look as the standalone library page: a green wall, a wooden bookcase, picture covers
    this.add(s.add.rectangle(L.panel.x, L.panel.y, L.panel.w, L.panel.h, WALL, 0.98).setStrokeStyle(3, EDGE));
    this.add(s.add.text(width / 2, 40, 'The Little Library', {
      fontFamily: FONT, fontSize: '24px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5).setStroke('#173a2b', 4));
    this.add(s.add.text(width / 2, 66, many ? `Pick a book to read  ·  shelf ${lib.shelf + 1} of ${lib.shelfCount}` : 'Pick a book to read', {
      fontFamily: FONT, fontSize: '13px', color: '#d6f0e2',
    }).setOrigin(0.5));
    this.add(s.add.rectangle(L.case.x + 4, L.case.y + 6, L.case.w, L.case.h, 0x000000, 0.3));
    this.add(s.add.rectangle(L.case.x, L.case.y, L.case.w, L.case.h, WOOD).setStrokeStyle(6, WOOD_DARK));
    this.add(s.add.rectangle(L.board.x, L.board.y, L.board.w, L.board.h, WOOD_DARK));
    lib.shelfBooks.forEach(({ book, index: i }, k) => {
      const c = L.covers[k]!;
      const on = i === lib.selected;
      const color = Phaser.Display.Color.HexStringToColor(book.cover).color;
      const parts: Phaser.GameObjects.GameObject[] = [
        s.add.rectangle(3, 4, c.w, c.h, 0x000000, 0.3),
        s.add.rectangle(0, 0, c.w, c.h, color),
      ];
      // the cover picture fills the top, 4:3, like the page's covers
      const pic = coverPicture(book);
      const picH = Math.round(c.w * 0.75);
      const picY = -c.h / 2 + picH / 2;
      if (pic && s.textures.exists(`book-${pic}`)) {
        // the pictures are 400 x 300 and shown much smaller here: smooth them rather than pixelate
        s.textures.get(`book-${pic}`).setFilter(Phaser.Textures.FilterMode.LINEAR);
        parts.push(s.add.image(0, picY, `book-${pic}`).setDisplaySize(c.w, picH));
      } else {
        parts.push(s.add.text(0, picY, book.title[0] ?? '', { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5).setAlpha(0.6));
      }
      parts.push(s.add.rectangle(0, picY + picH / 2, c.w, 2, 0x000000, 0.25));
      parts.push(s.add.rectangle(-c.w / 2 + 3, 0, 6, c.h, 0x000000, 0.2)); // the spine
      parts.push(s.add.text(-c.w / 2 + 10, picY + picH / 2 + 4, book.title, {
        fontFamily: FONT, fontSize: '11px', color: '#ffffff', fontStyle: 'bold', wordWrap: { width: c.w - 16 }, lineSpacing: -3,
      }).setStroke('#000000', 3));
      parts.push(s.add.text(-c.w / 2 + 10, c.h / 2 - 6, `${book.pages.length} pages`, {
        fontFamily: FONT, fontSize: '10px', color: '#ffffff',
      }).setOrigin(0, 1).setAlpha(0.85));
      if (on) parts.push(s.add.rectangle(0, 0, c.w, c.h).setStrokeStyle(4, GOLD));
      // the highlighted book is lifted a little off the board, like the page's hover
      const box = s.add.container(c.x, c.y - (on ? 5 : 0), parts).setSize(c.w, c.h).setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => {
        this.library.pick(i);
        this.draw();
      });
      this.coverIndex.push(i);
      this.add(box);
    });
    if (L.arrows) {
      this.button(L.arrows.left.x, L.arrows.left.y, L.arrows.left.w, '◀', () => this.flip(-1));
      this.button(L.arrows.right.x, L.arrows.right.y, L.arrows.right.w, '▶', () => this.flip(1));
    }
    this.button(L.close.x, L.close.y, L.close.w, 'Close', () => this.close());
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
