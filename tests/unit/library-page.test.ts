import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BOOKS, bookPictures, pageText } from '../../src/services/library';

// The little library's page of its own (tools/library_page/build.py) is built from the same books as the game.
describe('standalone little library page', () => {
  const out = mkdtempSync(join(tmpdir(), 'library-page-'));
  afterAll(() => rmSync(out, { recursive: true, force: true }));
  execFileSync('python3', ['-I', 'tools/library_page/build.py', out]);
  const html = readFileSync(join(out, 'index.html'), 'utf8');

  it('has every book and every page from content/books.json', () => {
    const data = JSON.parse(/const books=(\[.*?\]);\n/s.exec(html)![1]!) as { id: string; title: string; pages: { t: string; p?: string }[] }[];
    expect(data.map((b) => b.id)).toEqual(BOOKS.map((b) => b.id));
    BOOKS.forEach((b, i) => {
      expect(data[i]!.title).toBe(b.title);
      expect(data[i]!.pages.map((p) => p.t)).toEqual(b.pages.map(pageText));
    });
  });

  it('copies every book picture beside the page', () => {
    for (const k of bookPictures()) expect(existsSync(join(out, `${k}.png`)), k).toBe(true);
  });

  it('loads nothing from other sites but its fonts', () => {
    const hosts = [...html.matchAll(/https?:\/\/([^/"')\s]+)/g)].map((m) => m[1]);
    expect(new Set(hosts)).toEqual(new Set(['fonts.googleapis.com']));
    expect(html).not.toMatch(/fetch\(|XMLHttpRequest/);
  });

  it('only counts a page as showing once most of it is in view', () => {
    // a page just touching the edge reports isIntersecting with a ratio of 0; that must not move the counter
    expect(html).toContain('e.isIntersecting&&e.intersectionRatio>=.6');
  });
});
