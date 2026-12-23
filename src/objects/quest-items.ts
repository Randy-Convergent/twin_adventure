import * as Phaser from 'phaser';

/** Quest item pictures are this big (world pixels); the item sits on the ground at its bottom middle. */
export const ITEM_SIZE = 48;

/** Texture key for a quest item's picture. */
export function itemKey(id: string): string {
  return `quest-item-${id}`;
}

const OUTLINE = 0x1d1b2e;

/**
 * Draws the quest items (a basketball, a quiver of arrows, two bike helmets, an apple, golf balls, a blue feather, a stopwatch, a fishing pole, a photo list, a basket of eggs, a bucket of blueberries, a pair of mittens, a basket of strawberries, a basket of cat toys, a golf glove) once, into
 * textures, so each one is an ordinary image afterwards. An item with no drawing here gets a gold
 * star, so new quest data never breaks the game.
 */
export function makeQuestItemTextures(scene: Phaser.Scene, ids: readonly string[]): void {
  for (const id of ids) {
    const key = itemKey(id);
    if (scene.textures.exists(key)) continue;
    const g = scene.make.graphics({}, false);
    (DRAW[id] ?? star)(g);
    g.generateTexture(key, ITEM_SIZE, ITEM_SIZE);
    g.destroy();
  }
}

const c = ITEM_SIZE / 2;

/** A white golf ball with dimples, sitting on a little red tee. */
function golfBall(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(0xd83a3a, 1).fillRect(c - 2, c + 10, 4, 10).fillRect(c - 6, c + 8, 12, 3);
  g.fillStyle(0xffffff, 1).fillCircle(c, c, 10);
  g.lineStyle(2, OUTLINE, 1).strokeCircle(c, c, 10);
  g.fillStyle(0xc9ccd6, 1);
  for (const [dx, dy] of [[-4, -3], [2, -5], [5, 1], [-1, 2], [-5, 4], [3, 6]] as const) g.fillCircle(c + dx, c + dy, 1.3);
}

const DRAW: Record<string, (g: Phaser.GameObjects.Graphics) => void> = {
  basketball(g) {
    g.fillStyle(0xe07a2e, 1).fillCircle(c, c + 4, 17);
    g.lineStyle(2, OUTLINE, 1).strokeCircle(c, c + 4, 17);
    g.lineBetween(c - 17, c + 4, c + 17, c + 4).lineBetween(c, c - 13, c, c + 21);
    g.beginPath().arc(c - 22, c + 4, 15, -0.9, 0.9).strokePath();
    g.beginPath().arc(c + 22, c + 4, 15, Math.PI - 0.9, Math.PI + 0.9).strokePath();
  },
  arrows(g) {
    // three suction-cup arrows sticking out of a brown quiver
    for (const [dx, col] of [[-7, 0xff6b6b], [0, 0x6ab0ff], [7, 0xffd166]] as const) {
      g.lineStyle(3, 0xf4e9c8, 1).lineBetween(c + dx, c + 12, c + dx, 6);
      g.fillStyle(col, 1).fillTriangle(c + dx - 4, 10, c + dx + 4, 10, c + dx, 4);
    }
    g.fillStyle(0x8a5a32, 1).fillRoundedRect(c - 11, c - 2, 22, 24, 4);
    g.lineStyle(2, OUTLINE, 1).strokeRoundedRect(c - 11, c - 2, 22, 24, 4);
  },
  helmets(g) {
    for (const [dx, col] of [[-10, 0xff8fc7], [10, 0x7fd8c8]] as const) {
      g.fillStyle(col, 1).beginPath().arc(c + dx, c + 12, 11, Math.PI, 0).closePath().fillPath();
      g.lineStyle(2, OUTLINE, 1).beginPath().arc(c + dx, c + 12, 11, Math.PI, 0).closePath().strokePath();
      g.fillStyle(0xffffff, 0.8).fillRect(c + dx - 2, c + 3, 4, 8);
    }
  },
  feather(g) {
    // a curved blue feather standing on its quill
    const pts = [[14, 34], [10, 22], [16, 9], [32, 3], [36, 12], [32, 24], [22, 34]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!));
    g.fillStyle(0x4f9be8, 1).fillPoints(pts, true);
    g.lineStyle(2, OUTLINE, 1).strokePoints(pts, true);
    g.lineStyle(3, 0xf4f1e8, 1).lineBetween(13, 45, 18, 32).lineBetween(18, 32, 30, 10);
    g.lineStyle(2, 0x2f6fc0, 1).lineBetween(20, 28, 13, 24).lineBetween(24, 21, 17, 14).lineBetween(22, 26, 30, 24).lineBetween(26, 18, 33, 15);
  },
  fishing_pole(g) {
    // a bamboo pole leaning to the right, with a cracker on the end of its line (and no hook)
    g.lineStyle(6, OUTLINE, 1).lineBetween(7, 44, 36, 6);
    g.lineStyle(3.5, 0xd9a552, 1).lineBetween(7, 44, 36, 6);
    g.lineStyle(5, 0x4f9be8, 1).lineBetween(7, 44, 14, 35);
    g.lineStyle(1.5, 0xffffff, 1).lineBetween(36, 6, 40, 26);
    g.fillStyle(0xf0c879, 1).fillRect(35, 26, 10, 10);
    g.lineStyle(2, 0x9a6a2a, 1).strokeRect(35, 26, 10, 10);
  },
  stopwatch(g) {
    // a gold stopwatch: the button and ring on top, a white face with ticks and two hands
    g.fillStyle(OUTLINE, 1).fillRect(19, 2, 10, 12).fillCircle(24, 28, 19);
    g.fillStyle(0xf5b82e, 1).fillRect(21, 4, 6, 9).fillCircle(24, 28, 17);
    g.fillStyle(0xffffff, 1).fillCircle(24, 28, 12);
    g.lineStyle(2, 0x9aa0b5, 1);
    for (const [x, y] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) g.lineBetween(24 + x * 8, 28 + y * 8, 24 + x * 11, 28 + y * 11);
    g.lineStyle(3, OUTLINE, 1).lineBetween(24, 28, 24, 20);
    g.lineStyle(3, 0xe2342b, 1).lineBetween(24, 28, 30, 31);
  },
  photo_list(g) {
    // a sheet of paper with a folded corner: a little camera at the top, then lines with check boxes
    g.fillStyle(OUTLINE, 1).fillRect(8, 2, 32, 44);
    g.fillStyle(0xffffff, 1).fillRect(10, 4, 28, 40);
    g.fillStyle(0xcfd6e4, 1).fillTriangle(29, 4, 38, 13, 29, 13);
    g.fillStyle(0x3f7ac8, 1).fillRect(13, 8, 13, 9).fillRect(16, 6, 6, 3);
    g.fillStyle(0xffffff, 1).fillCircle(19.5, 12.5, 3);
    for (const y of [22, 29, 36]) {
      g.lineStyle(1.5, OUTLINE, 1).strokeRect(13, y, 5, 5);
      g.lineStyle(2, 0x9aa0b5, 1).lineBetween(21, y + 3, 35, y + 3);
    }
    g.lineStyle(2, 0x3aa35a, 1).lineBetween(13, 24, 15, 27).lineBetween(15, 27, 20, 20);
  },
  eggs(g) {
    // three eggs in a straw basket with a handle
    g.lineStyle(6, OUTLINE, 1).beginPath().arc(c, 26, 17, Math.PI, 0).strokePath();
    g.lineStyle(3, 0xc98f45, 1).beginPath().arc(c, 26, 17, Math.PI, 0).strokePath();
    for (const [x, col] of [[15, 0xfff4e0], [33, 0xf0cfa4], [24, 0xffffff]] as const) {
      g.fillStyle(OUTLINE, 1).fillEllipse(x, 23, 15, 19);
      g.fillStyle(col, 1).fillEllipse(x, 23, 11, 15);
    }
    g.fillStyle(OUTLINE, 1).fillRoundedRect(4, 26, 40, 20, 7);
    g.fillStyle(0xd9a552, 1).fillRoundedRect(6, 28, 36, 16, 5);
    g.lineStyle(2, 0xa8742f, 1).lineBetween(7, 33, 41, 33).lineBetween(7, 39, 41, 39);
    for (const x of [14, 22, 30, 37]) g.lineBetween(x, 29, x, 43);
  },
  blueberries(g) {
    // a red bucket heaped with blueberries, and a leaf
    g.fillStyle(OUTLINE, 1);
    for (const [x, y] of [[13, 20], [22, 15], [31, 17], [36, 22], [18, 24], [27, 23]] as const) g.fillCircle(x, y, 7);
    for (const [x, y] of [[13, 20], [22, 15], [31, 17], [36, 22], [18, 24], [27, 23]] as const) {
      g.fillStyle(0x4a5fc1, 1).fillCircle(x, y, 5);
      g.fillStyle(0xa9b8f5, 1).fillCircle(x - 1.5, y - 2, 1.5);
    }
    g.fillStyle(0x5bbf4a, 1).fillEllipse(28, 8, 12, 6);
    g.fillStyle(OUTLINE, 1).fillPoints([[5, 23], [43, 23], [38, 47], [10, 47]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!)), true);
    g.fillStyle(0xe2574c, 1).fillPoints([[8, 25], [40, 25], [36, 45], [12, 45]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!)), true);
    g.fillStyle(0xf59a8f, 1).fillRect(8, 25, 32, 4);
  },
  mittens(g) {
    // a pair of red mittens with white cuffs, joined by a string so they can't get lost
    g.lineStyle(2, OUTLINE, 1).beginPath().arc(c, 14, 12, Math.PI, 0).strokePath();
    for (const [x, dir] of [[13, -1], [35, 1]] as const) {
      g.fillStyle(OUTLINE, 1).fillRoundedRect(x - 10, 15, 20, 31, 9).fillEllipse(x - dir * 9, 30, 11, 15);
      g.fillStyle(0xe2342b, 1).fillRoundedRect(x - 8, 17, 16, 27, 7).fillEllipse(x - dir * 9, 30, 7, 11);
      g.fillStyle(OUTLINE, 1).fillRoundedRect(x - 10, 12, 20, 9, 3);
      g.fillStyle(0xffffff, 1).fillRoundedRect(x - 8, 14, 16, 5, 2);
      g.fillStyle(0xffffff, 1).fillCircle(x, 33, 2.5);
    }
  },
  berry_basket(g) {
    // a basket heaped with strawberries, with a tall handle
    g.lineStyle(6, OUTLINE, 1).beginPath().arc(c, 26, 17, Math.PI, 0).strokePath();
    g.lineStyle(3, 0xc98f45, 1).beginPath().arc(c, 26, 17, Math.PI, 0).strokePath();
    for (const [x, y] of [[14, 24], [34, 24], [24, 20]] as const) {
      g.fillStyle(OUTLINE, 1).fillCircle(x, y, 8);
      g.fillStyle(0xe8303a, 1).fillCircle(x, y, 6);
      g.fillStyle(0xffe08a, 1).fillRect(x - 3, y - 1, 2, 2).fillRect(x + 2, y + 1, 2, 2);
      g.fillStyle(0x3f9a3a, 1).fillTriangle(x - 5, y - 6, x + 5, y - 6, x, y - 1);
    }
    g.fillStyle(OUTLINE, 1).fillRoundedRect(4, 27, 40, 19, 6);
    g.fillStyle(0xd9a552, 1).fillRoundedRect(6, 29, 36, 15, 4);
    g.lineStyle(2, 0xa8742f, 1).lineBetween(7, 36, 41, 36);
    for (const x of [14, 22, 30, 37]) g.lineBetween(x, 30, x, 43);
  },
  cat_toys(g) {
    // a gray basket with yarn, a ball and a feather on a stick poking out
    g.lineStyle(4, OUTLINE, 1).lineBetween(30, 28, 40, 8);
    g.lineStyle(2, 0xd9a552, 1).lineBetween(30, 28, 40, 8);
    g.fillStyle(OUTLINE, 1).fillEllipse(39, 8, 12, 16);
    g.fillStyle(0xffd166, 1).fillEllipse(39, 8, 8, 12);
    g.fillStyle(OUTLINE, 1).fillCircle(15, 21, 11).fillCircle(28, 23, 9);
    g.fillStyle(0xe8618c, 1).fillCircle(15, 21, 9);
    g.lineStyle(2, 0xb93d68, 1).lineBetween(8, 17, 21, 26).lineBetween(10, 13, 23, 22);
    g.fillStyle(0x3fb8a0, 1).fillCircle(28, 23, 7);
    g.fillStyle(0xffffff, 1).fillCircle(26, 20, 2);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(3, 27, 40, 19, 6);
    g.fillStyle(0x8d92a1, 1).fillRoundedRect(5, 29, 36, 15, 4);
    g.lineStyle(2, 0x6b7080, 1).lineBetween(6, 36, 40, 36);
    for (const x of [13, 21, 29, 36]) g.lineBetween(x, 30, x, 43);
  },
  old_key(g) {
    // an old gold key with a paper tag on a string
    g.lineStyle(9, OUTLINE, 1).strokeCircle(14, 18, 8).lineBetween(21, 23, 40, 36);
    g.lineStyle(7, OUTLINE, 1).lineBetween(33, 32, 28, 39).lineBetween(39, 36, 34, 43);
    g.lineStyle(5, 0xf5b82e, 1).strokeCircle(14, 18, 8).lineBetween(21, 23, 40, 36);
    g.lineStyle(3.5, 0xf5b82e, 1).lineBetween(33, 32, 29, 38).lineBetween(39, 36, 35, 42);
    g.lineStyle(1.5, 0xffffff, 1).lineBetween(20, 12, 30, 9);
    g.fillStyle(OUTLINE, 1).fillRect(28, 3, 18, 13);
    g.fillStyle(0xfff6df, 1).fillRect(30, 5, 14, 9);
    g.lineStyle(1.5, 0x9aa0b5, 1).lineBetween(32, 8, 42, 8).lineBetween(32, 11, 39, 11);
  },
  old_box(g) {
    // a wooden treasure box with a round lid, metal bands and a keyhole
    g.fillStyle(OUTLINE, 1).fillRoundedRect(3, 8, 42, 37, { tl: 14, tr: 14, bl: 3, br: 3 });
    g.fillStyle(0xa8703c, 1).fillRoundedRect(5, 10, 38, 14, { tl: 12, tr: 12, bl: 0, br: 0 });
    g.fillStyle(0x8a5a32, 1).fillRect(5, 26, 38, 17);
    g.lineStyle(1.5, 0x6b4423, 1).lineBetween(5, 34, 43, 34);
    g.fillStyle(0xd9a93a, 1).fillRect(10, 10, 4, 33).fillRect(34, 10, 4, 33).fillRoundedRect(18, 20, 12, 14, 2);
    g.fillStyle(OUTLINE, 1).fillCircle(24, 25, 2.5).fillRect(23, 25, 2, 6);
  },
  sticker_book(g) {
    // an open storybook (the little library's sticker)
    g.fillStyle(0xb8443a, 1).fillRoundedRect(4, 12, 40, 26, 3);
    g.fillStyle(0xfff6df, 1).fillRect(7, 10, 16, 24).fillRect(25, 10, 16, 24);
    g.lineStyle(2, OUTLINE, 1).strokeRect(7, 10, 16, 24).strokeRect(25, 10, 16, 24);
    g.lineStyle(1.5, 0x9aa0b5, 1);
    for (const y of [16, 21, 26]) g.lineBetween(10, y, 20, y).lineBetween(28, y, 38, y);
  },
  sticker_bounce(g) {
    // a round trampoline on legs, with an arrow bouncing up
    g.lineStyle(3, 0x5b6170, 1).lineBetween(10, 34, 8, 44).lineBetween(38, 34, 40, 44).lineBetween(24, 37, 24, 46);
    g.fillStyle(0x3a86ff, 1).fillEllipse(c, 32, 42, 16);
    g.fillStyle(0x1c1f27, 1).fillEllipse(c, 32, 32, 10);
    g.fillStyle(0xffd166, 1).fillTriangle(c, 3, c - 8, 13, c + 8, 13).fillRect(c - 3, 13, 6, 10);
  },
  golf_ball1: golfBall,
  golf_ball2: golfBall,
  golf_ball3: golfBall,
  golf_glove(g) {
    // a white glove with its fingers up, and a blue strap at the wrist
    const hand = (grow: number) => {
      for (const [x, y, h] of [[11, 14, 18], [18, 8, 22], [25, 7, 22], [32, 11, 20]] as const) g.fillRoundedRect(x - grow, y - grow, 6 + 2 * grow, h + 2 * grow, 3 + grow);
      g.fillRoundedRect(11 - grow, 22 - grow, 27 + 2 * grow, 18 + 2 * grow, 5 + grow);
      g.fillEllipse(8, 29, 9 + 2 * grow, 14 + 2 * grow);
    };
    g.fillStyle(OUTLINE, 1);
    hand(2);
    g.fillStyle(0xf7f7fb, 1);
    hand(0);
    g.lineStyle(1.5, 0xc9ccd6, 1).lineBetween(17.5, 16, 17.5, 25).lineBetween(24.5, 14, 24.5, 25).lineBetween(31.5, 15, 31.5, 25);
    g.fillStyle(OUTLINE, 1).fillRect(11, 36, 28, 9);
    g.fillStyle(0x3a86ff, 1).fillRect(13, 38, 24, 5);
  },
  apple(g) {
    g.fillStyle(0xd83a3a, 1).fillCircle(c - 5, c + 8, 11).fillCircle(c + 5, c + 8, 11);
    g.lineStyle(2, OUTLINE, 1).strokeCircle(c - 5, c + 8, 11).strokeCircle(c + 5, c + 8, 11);
    g.lineStyle(3, 0x6b4423, 1).lineBetween(c, c - 2, c + 2, c - 9);
    g.fillStyle(0x5bbf4a, 1).fillEllipse(c + 8, c - 6, 10, 5);
  },
};

function star(g: Phaser.GameObjects.Graphics): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 8 : 18;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(new Phaser.Math.Vector2(c + Math.cos(a) * r, c + 4 + Math.sin(a) * r));
  }
  g.fillStyle(0xffd166, 1).fillPoints(pts, true);
  g.lineStyle(2, OUTLINE, 1).strokePoints(pts, true);
}
