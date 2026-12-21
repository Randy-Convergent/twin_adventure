import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('package scripts', () => {
  const scripts: Record<string, string> = JSON.parse(readFileSync('package.json', 'utf8')).scripts;
  it('never lets the placeholder map overwrite the real neighborhood map', () => {
    expect(scripts['map:placeholder']).toContain('placeholder.tmj');
    expect(scripts['map:placeholder']).not.toContain('neighborhood.tmj');
  });
});
