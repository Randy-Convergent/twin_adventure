import * as Phaser from 'phaser';
import { FONT } from '../config';
import { Library, bookcaseLayout, coverPicture, libraryKey, pageLabel, pagePicture, pageText, readLabel, type LibraryInput } from '../services/library';
import { bus } from '../services/event-bus';
import { storage } from '../services/storage';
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
  /** Finished books (their gold stars) are saved in localStorage, so they're still there next visit. */
  private readonly library = new Library(undefined, storage());
  /** Objects with tweens on them (the prize's star, trophy and confetti), stopped before a rebuild. */
  private tweened: Phaser.GameObjects.GameObject[] = [];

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
    this.stopTweens();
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
    const before = this.library.view.kind;
    if (this.library.input(i)) {
      this.close();
      return;
    }
    const v = this.library.view;
    if (v.kind === 'prize' && before !== 'prize') bus.emit('book-read', { newStar: v.newStar, trophy: v.trophy });
    this.draw();
  }

  // ------------------------------------------------------------------ drawing
  private draw(): void {
    this.stopTweens();
    this.root?.destroy();
    this.coverIndex = [];
    const { width, height } = viewSize(this.scene);
    const shade = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.55).setOrigin(0, 0).setInteractive();
    this.root = this.scene.add.container(0, 0, [shade]).setDepth(300);
    if (this.library.view.kind === 'shelf') this.drawShelf(width, height);
    else if (this.library.view.kind === 'book') this.drawPage(width, height);
    else this.drawPrize(width, height);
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
    const done = lib.read.size;
    const lead = done > 0 ? `★ ${readLabel(done, lib.books.length)}` : 'Pick a book to read';
    this.add(s.add.text(width / 2, 66, many ? `${lead}  ·  shelf ${lib.shelf + 1} of ${lib.shelfCount}` : lead, {
      fontFamily: FONT, fontSize: '13px', color: '#d6f0e2',
    }).setOrigin(0.5));
    if (lib.allRead) {
      // the Super Reader trophy stands on the wall beside the title
      this.trophy(width / 2 - 150, 46, 0.5);
      this.trophy(width / 2 + 150, 46, 0.5);
    }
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
      if (lib.isRead(i)) {
        // a gold star sticker in the corner: this book was read to the end
        parts.push(s.add.star(c.w / 2 - 14, -c.h / 2 + 14, 5, 6, 13, GOLD).setStrokeStyle(2, 0x8a5a00));
      }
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

  /**
   * The prize for reading a book to the end: a big gold star that pops in, a shower of confetti,
   * and the count of books read. The last new book wins the Super Reader trophy instead.
   *
   * Phaser idea: a tween changes a property (here scale, angle and y) smoothly over time; the
   * scene's TweenManager runs it every frame, so there's no animation loop to write. Phaser ends a
   * tween once its target is destroyed, but `stopTweens` also kills them by hand before each rebuild,
   * like the basketball and archery screens do, rather than leaning on that.
   */
  private drawPrize(width: number, height: number): void {
    const s = this.scene;
    const v = this.library.view;
    if (v.kind !== 'prize') return;
    const book = this.library.books[v.book]!;
    const lib = this.library;
    const pw = Math.min(width - 24, 520);
    const ph = height - 84;
    const top = 14;
    const cy = top + ph / 2;
    this.add(s.add.rectangle(width / 2, cy, pw + 12, ph + 12, WALL).setStrokeStyle(3, EDGE));
    this.add(s.add.rectangle(width / 2, cy, pw, ph, PAPER));
    // confetti in the cover colours of the whole shelf, drifting down and spinning
    const colours = lib.books.map((b) => Phaser.Display.Color.HexStringToColor(b.cover).color).concat(GOLD);
    for (let k = 0; k < 28; k++) {
      const x = width / 2 - pw / 2 + 12 + ((k * 97) % (pw - 24));
      const bit = s.add.rectangle(x, top + 8 + ((k * 37) % 40), 6, 10, colours[k % colours.length]!);
      this.add(bit);
      this.tweened.push(bit);
      s.tweens.add({ targets: bit, y: top + ph - 10, angle: 360 * (k % 2 ? 1 : -1), duration: 1800 + (k % 7) * 260, delay: (k % 5) * 120, repeat: -1 });
    }
    const title = v.trophy ? 'Super Reader!' : 'You read it!';
    this.add(s.add.text(width / 2, top + 30, title, {
      fontFamily: FONT, fontSize: '26px', color: '#ffd166', fontStyle: 'bold',
    }).setOrigin(0.5).setStroke('#3a2f25', 5));
    const prizeY = top + 108;
    if (v.trophy) this.trophy(width / 2, prizeY, 1.2, true);
    else {
      const star = s.add.star(width / 2, prizeY, 5, 26, 56, GOLD).setStrokeStyle(4, 0x8a5a00).setScale(0.2);
      this.add(star);
      this.tweened.push(star);
      s.tweens.add({ targets: star, scale: 1, angle: 360, duration: 700, ease: 'Back.Out' });
    }
    const line = v.trophy
      ? `You read every book in the little library! Here is the Super Reader trophy.`
      : v.newStar
        ? `You finished "${book.title}" and earned a gold star!`
        : `You read "${book.title}" again! It already has its gold star.`;
    this.add(s.add.text(width / 2, prizeY + 84, line, {
      fontFamily: FONT, fontSize: '15px', color: INK, align: 'center', wordWrap: { width: pw - 60 },
    }).setOrigin(0.5));
    this.add(s.add.text(width / 2, prizeY + 120, `★ ${readLabel(lib.read.size, lib.books.length)}`, {
      fontFamily: FONT, fontSize: '13px', color: '#8a7a66',
    }).setOrigin(0.5));
    this.button(width / 2, height - 34, 200, 'Back to the shelf', () => this.press('ok'), true);
  }

  /** A gold trophy cup with a star on it, drawn from shapes; `pop` makes it bounce in. */
  private trophy(x: number, y: number, scale: number, pop = false): void {
    const s = this.scene;
    const parts = [
      s.add.rectangle(0, 38, 50, 10, WOOD_DARK),
      s.add.rectangle(0, 28, 34, 10, 0xd9a520),
      s.add.rectangle(0, 16, 10, 16, 0xd9a520),
      s.add.ellipse(-26, -16, 22, 26).setStrokeStyle(5, 0xd9a520),
      s.add.ellipse(26, -16, 22, 26).setStrokeStyle(5, 0xd9a520),
      s.add.rectangle(0, -14, 48, 40, GOLD).setStrokeStyle(2, 0x8a5a00),
      s.add.ellipse(0, 6, 48, 16, GOLD),
      s.add.star(0, -14, 5, 5, 11, 0xffffff),
    ];
    const cup = s.add.container(x, y, parts).setScale(pop ? 0.2 : scale);
    this.add(cup);
    if (pop) {
      this.tweened.push(cup);
      s.tweens.add({ targets: cup, scale, duration: 700, ease: 'Back.Out' });
    }
  }

  /** Stop the prize's tweens (the confetti repeats forever) before its objects go. */
  private stopTweens(): void {
    if (this.tweened.length) this.scene.tweens.killTweensOf(this.tweened);
    this.tweened = [];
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
