import Phaser from 'phaser';
import { Sfx } from './audio';
import { Music } from './music';
import { RENDER_SCALE } from './view';

export const FONT = 'Fredoka, system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
export const INK = '#16233b';
export const CREAM = '#fff4dc';
export const GOLD = '#ffc53d';

export function addText(scene: Phaser.Scene, x: number, y: number, text: string, size = 20, color = '#ffffff', bold = false) {
  return scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
    .setOrigin(0.5).setResolution(RENDER_SCALE);
}

/** Big headline with an ink outline and drop shadow. */
export function addTitle(scene: Phaser.Scene, x: number, y: number, text: string, size = 40, color = CREAM) {
  return addText(scene, x, y, text, size, color, true)
    .setStroke(INK, Math.max(4, size / 7))
    .setShadow(0, Math.max(3, size / 12), '#0b1426aa', 0, true, true)
    .setPadding(6, 6, 6, 8);
}

const shade = (color: number, amount: number) => {
  const c = Phaser.Display.Color.ValueToColor(color);
  return (amount > 0 ? c.lighten(amount) : c.darken(-amount)).color;
};

/** Rounded card with a soft shadow, drawn centred on (x, y) into an existing or new Graphics. */
export function addPanel(
  scene: Phaser.Scene, x: number, y: number, w: number, h: number,
  opts: { fill?: number; alpha?: number; border?: number; radius?: number; g?: Phaser.GameObjects.Graphics } = {}
) {
  const { fill = 0x1d2d4a, alpha = 0.94, border = 0x4a6392, radius = 14 } = opts;
  const g = opts.g ?? scene.add.graphics();
  const l = x - w / 2, t = y - h / 2;
  g.fillStyle(0x0b1426, 0.35 * alpha).fillRoundedRect(l, t + 5, w, h, radius);
  g.fillStyle(fill, alpha).fillRoundedRect(l, t, w, h, radius);
  g.lineStyle(2, border, 1).strokeRoundedRect(l, t, w, h, radius);
  return g;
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
  const face = scene.add.graphics();
  const txt = addText(scene, 0, -2, label, Math.min(24, h * 0.46), '#ffffff', true).setShadow(0, 2, '#00000066', 0, false, true);
  const c = scene.add.container(x, y, [face, txt]);
  c.setSize(w, h);
  let enabled = true, hover = false, down = false;
  const radius = Math.min(14, h / 3), lip = 5;
  const paint = () => {
    const sink = down ? lip - 1 : 0;
    const base = enabled && hover ? shade(color, 8) : color;
    face.clear();
    face.fillStyle(0x0b1426, 0.3).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, radius);
    face.fillStyle(shade(color, -22)).fillRoundedRect(-w / 2, -h / 2 + sink, w, h - sink, radius);
    face.fillStyle(base).fillRoundedRect(-w / 2, -h / 2 + sink, w, h - lip, radius);
    face.fillStyle(0xffffff, 0.16).fillRoundedRect(-w / 2 + 4, -h / 2 + sink + 3, w - 8, (h - lip) * 0.34, radius * 0.7);
    face.lineStyle(2, 0x0b1426, 0.55).strokeRoundedRect(-w / 2, -h / 2 + sink, w, h - sink, radius);
    txt.y = -lip / 2 + sink;
  };
  const set = (h2: boolean, d: boolean) => { hover = h2; down = d; paint(); };
  c.setInteractive({ useHandCursor: true });
  c.on('pointerover', () => set(true, false));
  c.on('pointerout', () => set(false, false));
  c.on('pointerdown', () => { if (enabled) set(hover, true); });
  c.on('pointerup', () => { const was = enabled; set(hover, false); if (was) { Sfx.click(); onClick(); } });
  paint();
  return {
    container: c,
    setLabel: t => { if (txt.text !== t) txt.setText(t); },
    setEnabled: on => { if (on === enabled) return; enabled = on; c.setAlpha(on ? 1 : 0.5); down = false; paint(); }
  };
}

export function addMuteButton(scene: Phaser.Scene, x: number, y: number, w = 96, h = 36) {
  const b = addButton(scene, x, y, w, h, '', () => { Sfx.toggle(); b.setLabel(Sfx.isMuted() ? 'SOUND OFF' : 'SOUND ON'); }, 0x44618f);
  b.setLabel(Sfx.isMuted() ? 'SOUND OFF' : 'SOUND ON');
  return b;
}

export function addMusicButton(scene: Phaser.Scene, x: number, y: number, w = 96, h = 36) {
  const label = () => Music.isOff() ? 'MUSIC OFF' : 'MUSIC ON';
  const b = addButton(scene, x, y, w, h, label(), () => { Music.toggle(); b.setLabel(label()); }, 0x44618f);
  return b;
}

export function addFullscreenButton(scene: Phaser.Scene, x: number, y: number, w = 130, h = 36) {
  if (!scene.sys.game.device.fullscreen.available) return null;
  return addButton(scene, x, y, w, h, 'FULLSCREEN', () => scene.scale.toggleFullscreen(), 0x44618f);
}

/** Icon + value, centred on (x, y). `key` is a texture from the asset pack. */
export function addStat(scene: Phaser.Scene, x: number, y: number, key: string, value: string | number, color = '#ffffff', size = 22, icon = 30) {
  const img = scene.add.image(0, 0, key).setOrigin(0, 0.5);
  img.setScale(icon / Math.max(img.width, img.height));
  const t = addText(scene, 0, 0, String(value), size, color, true).setOrigin(0, 0.5);
  const total = icon + 8 + t.width;
  img.x = -total / 2;
  t.x = -total / 2 + icon + 8;
  return scene.add.container(x, y, [img, t]);
}

/** A stat on its own pill, for headers. */
export function addPill(scene: Phaser.Scene, x: number, y: number, key: string, value: string | number, w = 124) {
  addPanel(scene, x, y, w, 40, { radius: 20 });
  return addStat(scene, x, y, key, value, GOLD, 21, 28);
}
