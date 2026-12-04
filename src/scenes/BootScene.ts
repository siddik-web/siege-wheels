import Phaser from 'phaser';
import { TEXTURES } from '../assets';
import { addText } from '../ui';
import { WORLD_H, WORLD_W } from '../sim/types';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x1b2a41);
    addText(this, WORLD_W / 2, WORLD_H / 2 - 40, 'SIEGE WHEELS', 44, '#fff7e0', true);
    const frame = this.add.rectangle(WORLD_W / 2, WORLD_H / 2 + 20, 320, 16, 0x000000, 0.5).setStrokeStyle(2, 0xffffff, 0.4);
    const bar = this.add.rectangle(frame.x - 158, frame.y, 4, 10, 0xf3a712).setOrigin(0, 0.5);
    this.load.on('progress', (p: number) => { bar.width = Math.max(4, 316 * p); });
    this.load.setPath(import.meta.env.BASE_URL + 'assets/');
    for (const key of TEXTURES) this.load.image(key, `${key}.png`);
  }

  create() {
    this.scene.start('Menu');
  }
}
