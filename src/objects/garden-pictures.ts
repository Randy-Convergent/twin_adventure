import * as Phaser from 'phaser';

/** The strawberry-tag pictures, drawn at twice their size on screen. */
export const BERRY = 'garden-berry';
export const SOAP = 'garden-soap';
export const BUBBLES = 'garden-bubbles';

const OUTLINE = 0x1d1b2e;

/** Draws them once, into textures, so each is an ordinary image afterwards. */
export function makeGardenTextures(scene: Phaser.Scene): void {
  const draw = (key: string, w: number, h: number, paint: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({}, false);
    paint(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };
  draw(BERRY, 24, 26, (g) => {
    for (const [color, grow] of [[OUTLINE, 2], [0xe8303a, 0]] as const) {
      g.fillStyle(color, 1).fillEllipse(12, 12, 16 + grow * 2, 11 + grow * 2).fillTriangle(4 - grow, 13, 20 + grow, 13, 12, 23 + grow);
    }
    g.fillStyle(0xffe08a, 1).fillRect(7, 12, 2, 2).fillRect(14, 12, 2, 2).fillRect(11, 17, 2, 2);
    g.fillStyle(0x3f9a3a, 1).fillTriangle(5, 5, 12, 3, 9, 10).fillTriangle(19, 5, 12, 3, 15, 10).fillRect(11, 0, 2, 5);
  });
  draw(SOAP, 44, 44, (g) => {
    // a blue bucket heaped with suds
    g.lineStyle(3, OUTLINE, 1).beginPath().arc(22, 22, 15, Math.PI, 0).strokePath();
    g.fillStyle(OUTLINE, 1).fillPoints([[4, 18], [40, 18], [35, 43], [9, 43]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!)), true);
    g.fillStyle(0x3f8fe0, 1).fillPoints([[7, 20], [37, 20], [33, 41], [11, 41]].map(([x, y]) => new Phaser.Math.Vector2(x!, y!)), true);
    g.fillStyle(0x8cc4ff, 1).fillRect(11, 24, 4, 14);
    for (const [x, y, r] of [[11, 16, 6], [20, 12, 7], [30, 15, 7], [25, 18, 6]] as const) bubble(g, x, y, r, 1);
  });
  draw(BUBBLES, 64, 88, (g) => {
    // bubbles to go over a whole person
    for (const [x, y, r] of [[20, 14, 9], [38, 9, 11], [48, 25, 7], [13, 36, 8], [50, 46, 9], [24, 54, 10], [40, 66, 11], [15, 72, 9], [30, 80, 8]] as const) bubble(g, x, y, r, 0.85);
  });
}

function bubble(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, alpha: number): void {
  g.fillStyle(0xeaf6ff, alpha).fillCircle(x, y, r);
  g.lineStyle(1.5, 0x7fb4e6, 1).strokeCircle(x, y, r);
  g.fillStyle(0xffffff, 1).fillCircle(x - r * 0.35, y - r * 0.35, r * 0.25);
}
