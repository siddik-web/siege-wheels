import Phaser from 'phaser';
import { ALL_KINDS, HERO_DEFS } from './sim/heroes';
import { GROUND_Y, HeroKind, WORLD_H, WORLD_W } from './sim/types';

export const heroKey = (kind: HeroKind) => `hero_${kind}`;

const HERO_TEX = 144;

/** Paint the five crew portraits (facing right) into textures, large enough to stay sharp when zoomed. */
export function createHeroTextures(scene: Phaser.Scene) {
  const ink = 0x16233b;
  for (const kind of ALL_KINDS) {
    if (scene.textures.exists(heroKey(kind))) continue;
    const g = scene.make.graphics({}, false);
    const color = HERO_DEFS[kind].color;
    const dark = Phaser.Display.Color.ValueToColor(color).darken(28).color;
    // body
    g.fillStyle(ink).fillRoundedRect(30, 82, 84, 60, 28);
    g.fillStyle(color).fillRoundedRect(36, 88, 72, 48, 22);
    g.fillStyle(dark).fillRect(36, 114, 72, 10);
    // head
    g.fillStyle(ink).fillCircle(72, 70, 44);
    g.fillStyle(0xffd3a8).fillCircle(72, 70, 38);
    // eyes and mouth
    g.fillStyle(0xffffff).fillEllipse(70, 72, 17, 20).fillEllipse(94, 72, 15, 19);
    g.fillStyle(ink).fillCircle(74, 74, 5.5).fillCircle(97, 74, 5);
    g.lineStyle(5, ink).beginPath().arc(84, 84, 12, 0.35, 2.5).strokePath();
    // headgear
    const dome = (fill: number, r: number) => {
      g.fillStyle(ink).slice(72, 60, r + 6, Math.PI, 0).fillPath();
      g.fillStyle(fill).slice(72, 60, r, Math.PI, 0).fillPath();
      g.fillStyle(ink).fillRoundedRect(22, 54, 104, 16, 8);
      g.fillStyle(dark).fillRoundedRect(26, 57, 96, 10, 5);
    };
    if (kind === 'cannoneer') {
      dome(color, 40);
      g.fillStyle(0xffc53d).fillCircle(72, 40, 9);
    } else if (kind === 'bomber') {
      dome(0x3a3f52, 40);
      g.lineStyle(7, 0x8a6a45).lineBetween(72, 22, 90, 8);
      g.fillStyle(0xff7a2f).fillCircle(93, 9, 9);
      g.fillStyle(0xffe27a).fillCircle(93, 9, 4);
      g.fillStyle(color).fillRect(38, 40, 68, 9);
    } else if (kind === 'driller') {
      dome(0xffc53d, 40);
      g.fillStyle(ink).fillCircle(88, 38, 14);
      g.fillStyle(0xfff7c2).fillCircle(88, 38, 9);
    } else if (kind === 'medic') {
      dome(0xf4f7fb, 40);
      g.fillStyle(0xe0453a).fillRect(66, 27, 12, 30).fillRect(57, 36, 30, 12);
    } else {
      dome(color, 38);
      g.fillStyle(ink).fillTriangle(40, 34, 78, 0, 84, 30);
      g.fillStyle(0xffc53d).fillTriangle(49, 30, 74, 9, 77, 28);
      g.fillStyle(0xffffff).fillRect(38, 44, 68, 7);
    }
    g.generateTexture(heroKey(kind), HERO_TEX, HERO_TEX);
    g.destroy();
  }
}

/** Layered sky, sun, mountains, drifting clouds and ground. `dim` darkens it behind menu screens. */
export function drawBackdrop(scene: Phaser.Scene, dim = 0) {
  const sky = scene.add.graphics().setDepth(-20);
  sky.fillGradientStyle(0x2b6cb0, 0x2b6cb0, 0xffd59a, 0xffd59a, 1).fillRect(0, 0, WORLD_W, GROUND_Y);
  for (let i = 4; i >= 1; i--) sky.fillStyle(0xfff1c4, 0.09).fillCircle(760, 190, 22 + i * 17);
  sky.fillStyle(0xfff6d8).fillCircle(760, 190, 30);

  const ridge = (color: number, base: number, peaks: [number, number][]) => {
    const pts = [[-20, base], ...peaks, [WORLD_W + 20, base], [WORLD_W + 20, GROUND_Y], [-20, GROUND_Y]];
    sky.fillStyle(color).fillPoints(pts.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
  };
  ridge(0x8fa9c9, 360, [[90, 262], [200, 336], [330, 238], [470, 352], [620, 276], [740, 340], [860, 246]]);
  ridge(0x6e8fae, 392, [[60, 340], [190, 388], [300, 316], [430, 394], [560, 330], [700, 392], [900, 322]]);

  for (const [x, y, s, secs] of [[140, 112, 1, 90], [520, 78, 1.25, 120], [840, 140, 0.8, 75]]) {
    const cloud = scene.add.graphics({ x, y }).setDepth(-19).setScale(s);
    cloud.fillStyle(0xffffff, 0.7).fillEllipse(0, 6, 120, 30).fillCircle(-22, -2, 22).fillCircle(12, -10, 27).fillCircle(38, 2, 17);
    scene.tweens.add({ targets: cloud, x: x + 70, duration: secs * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  const land = scene.add.graphics().setDepth(-18);
  land.fillStyle(0x7fae68).fillEllipse(230, GROUND_Y + 40, 520, 220).fillEllipse(720, GROUND_Y + 60, 640, 250);
  land.fillStyle(0x5b9246).fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  land.fillStyle(0x86bf5a).fillRect(0, GROUND_Y, WORLD_W, 7);
  land.fillStyle(0x467535).fillRect(0, GROUND_Y + 7, WORLD_W, 4);
  for (let x = 14; x < WORLD_W; x += 37) land.fillStyle(0x6fa650).fillTriangle(x, GROUND_Y + 28 + (x % 5) * 6, x + 4, GROUND_Y + 18 + (x % 5) * 6, x + 8, GROUND_Y + 28 + (x % 5) * 6);
  if (dim > 0) scene.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x0f1b31, dim).setDepth(-17);
}
