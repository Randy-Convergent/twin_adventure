import * as Phaser from 'phaser';

export const PARTY_TABLE = 'party-table';
export const TABLE_W = 176;
export const TABLE_H = 176;

/** Draws the birthday table (two cakes, balloons at both ends) once into a texture, so it is an ordinary image afterwards. */
export function makePartyTable(scene: Phaser.Scene): void {
  if (scene.textures.exists(PARTY_TABLE)) return;
  const g = scene.make.graphics({}, false);
  const ink = 0x1d1b2e;
  // balloons on strings
  const balloons = [[20, 40, 0xf7a8c4], [44, 22, 0xffd166], [132, 22, 0x8fc7ff], [156, 40, 0xa9e5cb]] as const;
  for (const [x, y, color] of balloons) {
    g.lineStyle(2, 0xf4e9c8, 1).lineBetween(x, y + 18, x < TABLE_W / 2 ? 18 : TABLE_W - 18, 112);
    g.fillStyle(ink, 1).fillEllipse(x, y, 34, 42);
    g.fillStyle(color, 1).fillEllipse(x, y, 30, 38);
    g.fillStyle(0xffffff, 0.6).fillEllipse(x - 6, y - 9, 7, 11);
  }
  // the table and its cloth
  g.fillStyle(ink, 1).fillRoundedRect(4, 106, TABLE_W - 8, 66, 6);
  g.fillStyle(0xffffff, 1).fillRoundedRect(7, 109, TABLE_W - 14, 22, 4);
  g.fillStyle(0x8fc7ff, 1).fillRect(7, 128, TABLE_W - 14, 41);
  g.fillStyle(0xffffff, 1);
  for (let x = 7; x + 18 <= TABLE_W - 7; x += 18) g.fillTriangle(x, 128, x + 18, 128, x + 9, 142);
  // a pink cake and a mint one, a few candles on each
  for (const [x, cake, icing] of [[58, 0xe9789f, 0xf7a8c4], [118, 0x66bd9b, 0xa9e5cb]] as const) {
    g.fillStyle(ink, 1).fillRoundedRect(x - 25, 84, 50, 38, 6);
    g.fillStyle(cake, 1).fillRoundedRect(x - 22, 90, 44, 29, 4);
    g.fillStyle(icing, 1).fillRoundedRect(x - 22, 87, 44, 13, 5);
    for (let k = 0; k < 5; k++) {
      g.fillStyle(0xffffff, 1).fillRect(x - 18 + k * 8, 74, 4, 14);
      g.fillStyle(0xffa63c, 1).fillEllipse(x - 16 + k * 8, 70, 5, 8);
    }
  }
  g.generateTexture(PARTY_TABLE, TABLE_W, TABLE_H);
  g.destroy();
}
