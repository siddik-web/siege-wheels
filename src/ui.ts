import Phaser from 'phaser';
import { Sfx } from './audio';

export const FONT = 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif';

export function addText(scene: Phaser.Scene, x: number, y: number, text: string, size = 20, color = '#ffffff', bold = false) {
  return scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' }).setOrigin(0.5);
}

export interface Button {
  container: Phaser.GameObjects.Container;
  setLabel(t: string): void;
  setEnabled(on: boolean): void;
}

export function addButton(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string,
  onClick: () => void, color = 0xe4572e
): Button {
  const bg = scene.add.rectangle(0, 0, w, h, color).setStrokeStyle(3, 0xffffff, 0.35);
  const txt = scene.add.text(0, 0, label, { fontFamily: FONT, fontSize: `${Math.min(26, h * 0.5)}px`, color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
  const c = scene.add.container(x, y, [bg, txt]);
  c.setSize(w, h);
  let enabled = true;
  c.setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => { if (enabled) bg.setFillStyle(Phaser.Display.Color.ValueToColor(color).darken(25).color); });
  c.on('pointerout', () => bg.setFillStyle(color));
  c.on('pointerup', () => { bg.setFillStyle(color); if (enabled) { Sfx.click(); onClick(); } });
  return {
    container: c,
    setLabel: t => txt.setText(t),
    setEnabled: on => { enabled = on; c.setAlpha(on ? 1 : 0.45); }
  };
}

export function drawSky(scene: Phaser.Scene, w: number, h: number) {
  const g = scene.add.graphics();
  g.fillGradientStyle(0x2f6fa8, 0x2f6fa8, 0xf2c78a, 0xf2c78a, 1);
  g.fillRect(0, 0, w, h);
  return g;
}

export function addMuteButton(scene: Phaser.Scene, x: number, y: number, w = 96, h = 36) {
  const b = addButton(scene, x, y, w, h, '', () => { Sfx.toggle(); b.setLabel(Sfx.isMuted() ? 'SOUND OFF' : 'SOUND ON'); }, 0x44566f);
  b.setLabel(Sfx.isMuted() ? 'SOUND OFF' : 'SOUND ON');
  return b;
}

/** Icon + value, centred on (x, y). `key` is a texture from the asset pack. */
export function addStat(scene: Phaser.Scene, x: number, y: number, key: string, value: string | number, color = '#ffffff', size = 22, icon = 30) {
  const img = scene.add.image(0, 0, key).setOrigin(0, 0.5);
  img.setScale(icon / Math.max(img.width, img.height));
  const t = scene.add.text(icon + 8, 0, String(value), { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold' }).setOrigin(0, 0.5);
  const total = icon + 8 + t.width;
  img.x = -total / 2;
  t.x = -total / 2 + icon + 8;
  return scene.add.container(x, y, [img, t]);
}
