import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Width, height and colour type, read from the start of a PNG file. */
function png(path: string): { width: number; height: number; colorType: number } {
  const data = readFileSync(path);
  expect(data.toString('latin1', 1, 4)).toBe('PNG');
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), colorType: data.readUInt8(25) };
}

describe('Home Screen icon', () => {
  const html = readFileSync('index.html', 'utf8');

  it.each([
    ['apple-touch-icon.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
  ])('%s is a solid square of %i pixels', (name, size) => {
    // colour type 2 has no transparency, which the iPad would fill with black
    expect(png(`public/icons/${name}`)).toEqual({ width: size, height: size, colorType: 2 });
  });

  it('the page points the iPad at the icon, the name and full screen', () => {
    // the icon stays under icons/, the folder the sign-in leaves open (docs/parent-setup.md)
    expect(html).toMatch(/rel="apple-touch-icon" href="icons\/apple-touch-icon\.png(\?v=\d+)?"/);
    expect(html).toContain('name="apple-mobile-web-app-title" content="Twin Adventure"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
  });
});
