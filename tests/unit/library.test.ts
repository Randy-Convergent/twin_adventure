import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { BOOKS, Library, READ_KEY, loadRead, readLabel, type KeyValueStore, PER_SHELF, bookPictures, bookcaseLayout, coverPicture, libraryKey, pageLabel, pagePicture, pageText, type Book } from '../../src/services/library';

const two: Book[] = [
  { id: 'a', title: 'A', cover: '#112233', pages: ['a1', 'a2', 'a3'] },
  { id: 'b', title: 'B', cover: '#445566', pages: ['b1'] },
];

describe('little library books', () => {
  it('has a few books, each with a title, a cover colour and short pages', () => {
    expect(BOOKS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(BOOKS.map((b) => b.id)).size).toBe(BOOKS.length);
    for (const b of BOOKS) {
      expect(b.title.length, b.id).toBeGreaterThan(0);
      expect(b.title.length, `${b.id}: title fits on a cover`).toBeLessThanOrEqual(40);
      expect(b.cover, b.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(b.pages.length, b.id).toBeGreaterThanOrEqual(6);
      for (const page of b.pages) {
        const p = pageText(page);
        expect(p.trim().length, b.id).toBeGreaterThan(0);
        expect(p.split(/\s+/).length, `${b.id}: "${p.slice(0, 30)}..." fits on one page`).toBeLessThanOrEqual(55);
      }
    }
  });

  it('reads at about a 2nd to 3rd grade level: real stories, in short sentences', () => {
    for (const b of BOOKS) {
      const text = b.pages.map(pageText).join(' ').replace('The End.', '');
      const words = text.split(/\s+/).filter(Boolean);
      const sentences = text.split(/[.!?]+["]?(?:\s|$)/).filter((s) => s.trim());
      expect(words.length, `${b.id}: long enough to be a story`).toBeGreaterThanOrEqual(200);
      expect(words.length / sentences.length, `${b.id}: average sentence length`).toBeLessThanOrEqual(12);
      const longest = Math.max(...sentences.map((s) => s.trim().split(/\s+/).length));
      expect(longest, `${b.id}: longest sentence`).toBeLessThanOrEqual(25);
    }
  });

  it('keeps the stories kind: nobody calls the twins "detectives", nobody gets hurt', () => {
    const text = JSON.stringify(BOOKS).toLowerCase();
    for (const word of ['detective', 'kill', 'blood', 'dead', 'die ']) expect(text, word).not.toContain(word);
  });
});

describe('book pictures', () => {
  it('gives every book some pictures, and every picture is drawn', () => {
    for (const b of BOOKS) expect(b.pages.filter((p) => pagePicture(p)).length, b.id).toBeGreaterThanOrEqual(2);
    const keys = bookPictures();
    expect(new Set(keys).size).toBe(keys.length);
    const script = readFileSync('tools/art/make_book_pictures.py', 'utf8');
    for (const k of keys) {
      expect(existsSync(`public/assets/pictures/books/${k}.png`), `${k}.png`).toBe(true);
      expect(script, `${k} in make_book_pictures.py`).toContain(`"${k}"`);
    }
  });

  it('reads a page with or without a picture', () => {
    expect(pageText('hi')).toBe('hi');
    expect(pagePicture('hi')).toBeUndefined();
    expect(pageText({ text: 'hi', picture: 'p' })).toBe('hi');
    expect(pagePicture({ text: 'hi', picture: 'p' })).toBe('p');
  });

  it('keeps picture pages short enough to share the page with the picture', () => {
    for (const b of BOOKS) {
      for (const p of b.pages.filter((p) => pagePicture(p))) expect(pageText(p).split(/\s+/).length, b.id).toBeLessThanOrEqual(45);
    }
  });
});

describe('Library', () => {
  it('opens on the shelf and picks a book at its first page', () => {
    const l = new Library(two);
    l.open();
    expect(l.view).toEqual({ kind: 'shelf' });
    expect(l.book).toBeUndefined();
    l.pick(1);
    expect(l.view).toEqual({ kind: 'book', book: 1, page: 0 });
    expect(l.book?.id).toBe('b');
    l.pick(5); // not a book: nothing changes
    expect(l.view).toEqual({ kind: 'book', book: 1, page: 0 });
  });

  it('turns pages, stops at the first page, and shows the prize after the last', () => {
    const l = new Library(two);
    l.pick(0);
    l.turn(-1);
    expect(l.view).toEqual({ kind: 'book', book: 0, page: 0 });
    l.turn(1);
    l.turn(1);
    expect(l.view).toEqual({ kind: 'book', book: 0, page: 2 });
    expect(l.isLastPage).toBe(true);
    l.turn(1);
    expect(l.view).toEqual({ kind: 'prize', book: 0, newStar: true, trophy: false });
    l.input('ok');
    expect(l.view).toEqual({ kind: 'shelf' });
    expect(l.selected).toBe(0); // the book just read stays highlighted
  });

  it('goes back from a book to the shelf, then closes', () => {
    const l = new Library(two);
    l.pick(0);
    expect(l.back()).toBe(false);
    expect(l.view.kind).toBe('shelf');
    expect(l.back()).toBe(true);
  });

  it('works with presses: move along the shelf, open, read, close', () => {
    const l = new Library(two);
    expect(l.input('next')).toBe(false);
    expect(l.selected).toBe(1);
    l.input('next');
    expect(l.selected).toBe(0); // wraps around
    l.input('prev');
    expect(l.selected).toBe(1);
    l.input('ok');
    expect(l.view).toEqual({ kind: 'book', book: 1, page: 0 });
    l.input('ok'); // one-page book: the end, the prize
    expect(l.view.kind).toBe('prize');
    l.input('back'); // back from the prize goes to the shelf, not out of the library
    expect(l.view.kind).toBe('shelf');
    l.input('ok');
    l.input('back');
    expect(l.input('back')).toBe(true);
  });

  it('reopens on the shelf', () => {
    const l = new Library(two);
    l.pick(0);
    l.open();
    expect(l.view).toEqual({ kind: 'shelf' });
  });
});

describe('shelves', () => {
  const many: Book[] = Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, title: `B${i}`, cover: '#000000', pages: ['p'] }));

  it('puts four books on a shelf and the rest on the next one', () => {
    const l = new Library(many);
    expect(PER_SHELF).toBe(4);
    expect(l.shelfCount).toBe(2);
    expect(l.shelf).toBe(0);
    expect(l.shelfBooks.map((b) => b.index)).toEqual([0, 1, 2, 3]);
    l.turnShelf(1);
    expect(l.shelf).toBe(1);
    expect(l.selected).toBe(4);
    expect(l.shelfBooks.map((b) => b.book.id)).toEqual(['b4', 'b5']);
    l.turnShelf(1); // wraps back to the first shelf
    expect(l.selected).toBe(0);
    l.turnShelf(-1);
    expect(l.shelf).toBe(1);
  });

  it('moves to the next shelf when the highlight walks off the end of one', () => {
    const l = new Library(many);
    for (let i = 0; i < 4; i++) l.input('next');
    expect(l.selected).toBe(4);
    expect(l.shelf).toBe(1);
    l.input('prev');
    expect(l.shelf).toBe(0);
  });

  it('returns to the shelf of the book just read', () => {
    const l = new Library(many);
    l.pick(5);
    l.back();
    expect(l.shelf).toBe(1);
  });

  it('has one shelf when there are four books or fewer', () => {
    expect(new Library(many.slice(0, 4)).shelfCount).toBe(1);
  });
});

describe('library helpers', () => {
  it('labels pages from 1', () => {
    expect(pageLabel(0, 6)).toBe('Page 1 of 6');
  });

  it('maps keys to presses', () => {
    expect(libraryKey('ArrowRight')).toBe('next');
    expect(libraryKey('a')).toBe('prev');
    expect(libraryKey('Enter')).toBe('ok');
    expect(libraryKey(' ')).toBe('ok');
    expect(libraryKey('Escape')).toBe('back');
    expect(libraryKey('x')).toBeUndefined();
  });
});

describe('bookcase shelf (same look as the standalone library page)', () => {
  it('every book has a cover picture, its first picture', () => {
    for (const b of BOOKS) {
      const first = b.pages.map(pagePicture).find(Boolean);
      expect(coverPicture(b), b.id).toBe(first);
      expect(coverPicture(b), b.id).toBeTruthy();
    }
    expect(coverPicture({ id: 'x', title: 'X', cover: '#000', pages: ['words'] } as Book)).toBeUndefined();
  });

  for (const many of [false, true]) {
    it(`fits the 640 x 360 view with ${many ? 'shelf arrows' : 'no arrows'}`, () => {
      const L = bookcaseLayout(640, 360, many);
      const inside = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
        a.x - a.w / 2 >= b.x - b.w / 2 && a.x + a.w / 2 <= b.x + b.w / 2 && a.y - a.h / 2 >= b.y - b.h / 2 && a.y + a.h / 2 <= b.y + b.h / 2;
      expect(L.covers).toHaveLength(PER_SHELF);
      expect(inside(L.case, L.panel)).toBe(true);
      expect(inside(L.close, L.panel)).toBe(true);
      for (const c of L.covers) {
        expect(inside(c, L.case)).toBe(true);
        expect(c.w).toBeGreaterThanOrEqual(88); // big enough to tap and to read the title
        expect(c.y + c.h / 2).toBeLessThan(L.board.y - L.board.h / 2 + 1); // books stand on the board
      }
      // covers side by side, not touching
      for (let k = 1; k < L.covers.length; k++) {
        expect(L.covers[k]!.x - L.covers[k]!.w / 2).toBeGreaterThan(L.covers[k - 1]!.x + L.covers[k - 1]!.w / 2);
      }
      // the bookcase ends above the Close button
      expect(L.case.y + L.case.h / 2).toBeLessThan(L.close.y - L.close.h / 2);
      expect(L.close.h).toBeGreaterThanOrEqual(44);
      if (many) {
        const { left, right } = L.arrows!;
        expect(left.w).toBeGreaterThanOrEqual(44);
        expect(inside(left, L.panel) && inside(right, L.panel)).toBe(true);
        expect(left.x + left.w / 2).toBeLessThan(L.case.x - L.case.w / 2);
        expect(right.x - right.w / 2).toBeGreaterThan(L.case.x + L.case.w / 2);
      } else expect(L.arrows).toBeUndefined();
    });
  }
});

describe('prizes for reading', () => {
  const memory = (init: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } => ({
    data: { ...init },
    getItem(k) { return this.data[k] ?? null; },
    setItem(k, v) { this.data[k] = v; },
  });
  const readToEnd = (l: Library, i: number) => {
    l.pick(i);
    while (l.view.kind === 'book') l.turn(1);
  };

  it('a finished book gets a gold star, saved for next time', () => {
    const store = memory();
    const l = new Library(two, store);
    expect(l.isRead(0)).toBe(false);
    readToEnd(l, 0);
    expect(l.view).toEqual({ kind: 'prize', book: 0, newStar: true, trophy: false });
    expect(l.isRead(0)).toBe(true);
    expect(JSON.parse(store.data[READ_KEY]!)).toEqual(['a']);
    // a new visit remembers it
    const again = new Library(two, store);
    expect(again.isRead(0)).toBe(true);
    expect(again.isRead(1)).toBe(false);
  });

  it('only reading to the end counts: going back to the shelf early gives no star', () => {
    const l = new Library(two, memory());
    l.pick(0);
    l.turn(1);
    l.back();
    expect(l.isRead(0)).toBe(false);
  });

  it('reading a book again still celebrates, without a second star', () => {
    const l = new Library(two, memory());
    readToEnd(l, 0);
    l.back();
    readToEnd(l, 0);
    expect(l.view).toEqual({ kind: 'prize', book: 0, newStar: false, trophy: false });
    expect(l.read.size).toBe(1);
  });

  it('the last new book wins the Super Reader trophy, once', () => {
    const l = new Library(two, memory());
    readToEnd(l, 1);
    expect(l.allRead).toBe(false);
    l.back();
    readToEnd(l, 0);
    expect(l.view).toEqual({ kind: 'prize', book: 0, newStar: true, trophy: true });
    expect(l.allRead).toBe(true);
    l.back();
    readToEnd(l, 1);
    expect(l.view).toMatchObject({ trophy: false });
  });

  it('ignores broken or stale saves', () => {
    expect(loadRead(memory({ [READ_KEY]: 'not json' }), two).size).toBe(0);
    expect(loadRead(memory({ [READ_KEY]: '{"a":1}' }), two).size).toBe(0);
    expect([...loadRead(memory({ [READ_KEY]: '["a","gone",3]' }), two)]).toEqual(['a']);
    expect(loadRead(null, two).size).toBe(0);
    const throwing: KeyValueStore = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    const l = new Library(two, throwing);
    readToEnd(l, 0); // saving fails quietly; the star still shows this visit
    expect(l.isRead(0)).toBe(true);
  });

  it('labels the count', () => {
    expect(readLabel(3, 9)).toBe('3 of 9 books read');
  });
});
