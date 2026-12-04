import Phaser from 'phaser';
import { createHeroTextures } from '../art';
import { TEXTURES } from '../assets';
import { addPanel, addTitle } from '../ui';
import { setupCamera } from '../view';
import { WORLD_H, WORLD_W } from '../sim/types';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    setupCamera(this);
    addTitle(this, WORLD_W / 2, WORLD_H / 2 - 44, 'SIEGE WHEELS', 48);
    addPanel(this, WORLD_W / 2, WORLD_H / 2 + 26, 332, 22, { radius: 11 });
    const bar = this.add.rectangle(WORLD_W / 2 - 160, WORLD_H / 2 + 26, 4, 12, 0xffc53d).setOrigin(0, 0.5);
    this.load.on('progress', (p: number) => { bar.width = Math.max(4, 320 * p); });
    this.load.setPath(import.meta.env.BASE_URL + 'assets/');
    for (const key of TEXTURES) this.load.image(key, `${key}.png`);
  }

  create() {
    createHeroTextures(this);
    this.scene.start('Menu');
  }
}
