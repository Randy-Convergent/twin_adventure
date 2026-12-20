/** What an Ink line's tags ask for: who is talking, and a picture to show while the line is up. */
export interface LineTags {
  speaker: string;
  /** Key of a picture in public/assets/pictures (loaded as `picture-<key>`), e.g. a friend's drawing. */
  show?: string;
}

/** Read `# speaker: Name` and `# show: picture` tags (other tags are ignored). */
export function parseTags(tags: readonly string[] | null | undefined): LineTags {
  const out: LineTags = { speaker: '' };
  for (const t of tags ?? []) {
    const m = /^(speaker|show):\s*(.+)$/.exec(t.trim());
    if (!m) continue;
    if (m[1] === 'speaker') out.speaker = m[2]!.trim();
    else out.show = m[2]!.trim();
  }
  return out;
}

/** Every picture a `# show:` tag may name (files in public/assets/pictures, loaded at boot). */
export const PICTURES = ['drawing'] as const;
