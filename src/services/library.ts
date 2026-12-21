/**
 * The little free library's rules, in plain TypeScript so they are easy to test
 * (tests/unit/library.test.ts). The books themselves are in content/books.json.
 *
 * Walking up to the library box and pressing Action opens the shelf. The twins pick a book and read
 * it a page at a time; Back (Esc, or B on a controller) goes from a book to the shelf, and from the
 * shelf back to the game. The HUD scene draws it (src/ui/library-shelf.ts).
 */
import data from '../../content/books.json';

/** A page: its text, or its text and a picture (public/assets/pictures/books/<picture>.png). */
export type Page = string | { text: string; picture: string };

export interface Book {
  id: string;
  title: string;
  /** Cover colour, as #rrggbb. */
  cover: string;
  pages: Page[];
}

export const BOOKS: readonly Book[] = data.books;

export function pageText(p: Page): string {
  return typeof p === 'string' ? p : p.text;
}

export function pagePicture(p: Page): string | undefined {
  return typeof p === 'string' ? undefined : p.picture;
}

/** Every picture the books use, once each (Boot loads them as `book-<key>`). */
export function bookPictures(books: readonly Book[] = BOOKS): string[] {
  return [...new Set(books.flatMap((b) => b.pages.map(pagePicture).filter((k): k is string => !!k)))];
}

/** Books on one shelf (two rows of two); more books go on further shelves, with arrows between them. */
export const PER_SHELF = 4;

/** What the reader shows: the shelf of books, or one page of one book. */
export type LibraryView = { kind: 'shelf' } | { kind: 'book'; book: number; page: number };

/** One press, from the keyboard, a controller or a button on screen. */
export type LibraryInput = 'prev' | 'next' | 'ok' | 'back';

export class Library {
  view: LibraryView = { kind: 'shelf' };
  /** The book highlighted on the shelf (keyboard and controller). */
  selected = 0;

  constructor(readonly books: readonly Book[] = BOOKS) {}

  /** Open on the shelf, with the last book read still highlighted. */
  open(): void {
    this.view = { kind: 'shelf' };
  }

  /** Open book i at its first page. */
  pick(i: number): void {
    if (i < 0 || i >= this.books.length) return;
    this.selected = i;
    this.view = { kind: 'book', book: i, page: 0 };
  }

  /** Turn a page forward (1) or back (-1). The last page's "next" goes back to the shelf. */
  turn(dir: 1 | -1): void {
    const v = this.view;
    if (v.kind !== 'book') return;
    const last = this.books[v.book]!.pages.length - 1;
    if (dir === 1 && v.page >= last) this.view = { kind: 'shelf' };
    else this.view = { ...v, page: Math.min(last, Math.max(0, v.page + dir)) };
  }

  /** Back: from a book to the shelf. Returns true when it should close the library (back from the shelf). */
  back(): boolean {
    if (this.view.kind === 'book') {
      this.view = { kind: 'shelf' };
      return false;
    }
    return true;
  }

  /** Handle one press. Returns true when the library should close. */
  input(i: LibraryInput): boolean {
    if (i === 'back') return this.back();
    if (this.view.kind === 'book') {
      this.turn(i === 'prev' ? -1 : 1);
      return false;
    }
    const n = this.books.length;
    if (i === 'ok') this.pick(this.selected);
    else this.selected = (this.selected + (i === 'next' ? 1 : -1) + n) % n;
    return false;
  }

  /** Which shelf is showing: the one with the highlighted book. */
  get shelf(): number {
    return Math.floor(this.selected / PER_SHELF);
  }

  get shelfCount(): number {
    return Math.max(1, Math.ceil(this.books.length / PER_SHELF));
  }

  /** The books on the shelf showing now, with their places in the whole list. */
  get shelfBooks(): { book: Book; index: number }[] {
    const start = this.shelf * PER_SHELF;
    return this.books.slice(start, start + PER_SHELF).map((book, k) => ({ book, index: start + k }));
  }

  /** Go to the next (1) or previous (-1) shelf, wrapping around, with its first book highlighted. */
  turnShelf(dir: 1 | -1): void {
    const n = this.shelfCount;
    this.selected = Math.min(this.books.length - 1, (((this.shelf + dir) % n) + n) % n * PER_SHELF);
  }

  /** The book open now, if any. */
  get book(): Book | undefined {
    return this.view.kind === 'book' ? this.books[this.view.book] : undefined;
  }

  get isLastPage(): boolean {
    const v = this.view;
    return v.kind === 'book' && v.page === this.books[v.book]!.pages.length - 1;
  }
}

/** "Page 2 of 6". */
export function pageLabel(page: number, total: number): string {
  return `Page ${page + 1} of ${total}`;
}

/** Keyboard keys (KeyboardEvent.key) the library uses. Arrows and WASD move, Enter, Space or E picks, Esc or P goes back. */
export function libraryKey(key: string): LibraryInput | undefined {
  if (['ArrowLeft', 'ArrowUp', 'a', 'A', 'w', 'W'].includes(key)) return 'prev';
  if (['ArrowRight', 'ArrowDown', 'd', 'D', 's', 'S'].includes(key)) return 'next';
  if (['Enter', ' ', 'e', 'E'].includes(key)) return 'ok';
  if (['Escape', 'p', 'P', 'Backspace'].includes(key)) return 'back';
  return undefined;
}

/** The cover picture: a book's first picture, the same one the standalone library page shows. */
export function coverPicture(book: Book): string | undefined {
  for (const p of book.pages) {
    const pic = pagePicture(p);
    if (pic) return pic;
  }
  return undefined;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where the bookcase, its covers and the shelf arrows go, in UI points (see `src/ui/view.ts`). */
export interface BookcaseLayout {
  panel: Box;
  case: Box;
  /** One per slot on the shelf (always PER_SHELF), left to right; centres. */
  covers: Box[];
  /** The board the books stand on. */
  board: Box;
  /** Centres of the ◀ ▶ buttons, when there is more than one shelf. */
  arrows?: { left: Box; right: Box };
  /** Centre of the Close button. */
  close: Box;
}

const ARROW = 44;

/**
 * Lay out the shelf like the standalone library page: a wooden bookcase on a green wall, the books
 * standing side by side on one board, each cover a picture with the title under it.
 * Boxes are centres plus sizes, ready for Phaser objects with the default 0.5 origin.
 */
export function bookcaseLayout(width: number, height: number, many: boolean): BookcaseLayout {
  const pw = Math.min(width - 24, 600);
  const panel = { x: width / 2, y: height / 2, w: pw, h: height - 24 };
  const side = many ? ARROW + 16 : 12;
  const cw = pw - 2 * side;
  const pad = 10;
  const slot = (cw - 2 * pad) / PER_SHELF;
  const coverW = Math.floor(slot - 12);
  const coverH = Math.round(coverW * 0.75) + 68; // a 4:3 picture, then the title and page count
  const top = 84;
  const coverY = top + 14 + coverH / 2;
  const boardH = 12;
  const boardY = top + 14 + coverH + 6 + boardH / 2;
  const caseH = boardY + boardH / 2 + 3 - top; // the board is the bottom of the case
  const left = width / 2 - cw / 2 + pad;
  const covers = Array.from({ length: PER_SHELF }, (_, k) => ({ x: left + slot * (k + 0.5), y: coverY, w: coverW, h: coverH }));
  const arrowX = cw / 2 + 8 + ARROW / 2;
  return {
    panel,
    case: { x: width / 2, y: top + caseH / 2, w: cw, h: caseH },
    covers,
    board: { x: width / 2, y: boardY, w: cw - 4, h: boardH },
    arrows: many
      ? {
          left: { x: width / 2 - arrowX, y: coverY, w: ARROW, h: ARROW },
          right: { x: width / 2 + arrowX, y: coverY, w: ARROW, h: ARROW },
        }
      : undefined,
    close: { x: width / 2, y: height - 44, w: 160, h: 44 },
  };
}
