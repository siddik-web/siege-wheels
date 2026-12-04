import Phaser from 'phaser';
import { addButton, addMuteButton, addStat, addText, drawSky } from '../ui';
import { loadSave } from '../save';
import { GROUND_Y, WORLD_H, WORLD_W } from '../sim/types';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    const save = loadSave();
    drawSky(this, WORLD_W, WORLD_H);
    const g = this.add.graphics();
    g.fillStyle(0x4a7c3f).fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
    g.fillStyle(0x3b6332).fillRect(0, GROUND_Y, WORLD_W, 8);

    addText(this, WORLD_W / 2, 110, 'SIEGE WHEELS', 72, '#fff7e0', true).setShadow(0, 6, '#00000066', 0, false, true);
    addText(this, WORLD_W / 2, 175, 'Aim. Fire. Topple the rolling fortress.', 24, '#fff7e0');

    addButton(this, WORLD_W / 2, 245, 300, 66, 'BATTLE', () => this.scene.start('Battle'), 0xe4572e);
    addButton(this, WORLD_W / 2, 310, 300, 46, 'CREW & UPGRADES', () => this.scene.start('Crew'), 0x4c8fd6);
    addButton(this, WORLD_W / 2, 364, 300, 46, 'BUILD CASTLE', () => this.scene.start('Builder'), 0x58b368);
    addButton(this, WORLD_W / 2, 418, 300, 46, 'WORKSHOP', () => this.scene.start('Workshop'), 0xf3a712);

    // pack art: siege cart and watchtower on the left, keep on the right
    this.add.image(95, GROUND_Y + 10, 'cart').setOrigin(0.5, 1).setDisplaySize(170, 169);
    this.add.image(255, GROUND_Y + 10, 'tower').setOrigin(0.5, 1).setDisplaySize(135, 170);
    this.add.image(800, GROUND_Y + 10, 'keep').setOrigin(0.5, 1).setDisplaySize(240, 225);
    addStat(this, WORLD_W / 2 - 90, 476, 'medal', save.trophies, '#1b2a41', 24, 34);
    addStat(this, WORLD_W / 2 + 90, 476, 'coins', save.coins, '#1b2a41', 24, 34);
    addMuteButton(this, WORLD_W - 70, 24, 120, 34);
    addText(this, WORLD_W / 2, 508, 'Drag back from the screen to aim, release to fire', 16, '#1b2a41');
  }
}
