import { describe, expect, it } from 'vitest';
import { BOOKS, Library, libraryKey, pageLabel, type Book } from '../../src/services/library';

const two: Book[] = [
  { id: 'a', title: 'A', cover: '#112233', pages: ['a1', 'a2', 'a3'] },
  { id: 'b', title: 'B', cover: '#445566', pages: ['b1'] },
];

describe('little library books', () => {
  it('has a few books, each with a title, a cover colour and short pages', () => {
    expect(BOOKS.length).toBeGreaterThanOrEqual(3);
    expect(BOOKS.length).toBeLessThanOrEqual(4); // the shelf shows two rows of two
    expect(new Set(BOOKS.map((b) => b.id)).size).toBe(BOOKS.length);
    for (const b of BOOKS) {
      expect(b.title.length, b.id).toBeGreaterThan(0);
      expect(b.title.length, `${b.id}: title fits on a cover`).toBeLessThanOrEqual(40);
      expect(b.cover, b.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(b.pages.length, b.id).toBeGreaterThanOrEqual(6);
      for (const p of b.pages) {
        expect(p.trim().length, b.id).toBeGreaterThan(0);
        expect(p.split(/\s+/).length, `${b.id}: "${p.slice(0, 30)}..." fits on one page`).toBeLessThanOrEqual(55);
      }
    }
  });

  it('reads at about a 2nd to 3rd grade level: real stories, in short sentences', () => {
    for (const b of BOOKS) {
      const text = b.pages.join(' ').replace('The End.', '');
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

  it('turns pages, stops at the first page, and goes back to the shelf after the last', () => {
    const l = new Library(two);
    l.pick(0);
    l.turn(-1);
    expect(l.view).toEqual({ kind: 'book', book: 0, page: 0 });
    l.turn(1);
    l.turn(1);
    expect(l.view).toEqual({ kind: 'book', book: 0, page: 2 });
    expect(l.isLastPage).toBe(true);
    l.turn(1);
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
    l.input('ok'); // one-page book: the end, back to the shelf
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
