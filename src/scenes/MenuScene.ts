import Phaser from 'phaser';
import { drawBackdrop } from '../art';
import { addButton, addFullscreenButton, addMuteButton, addPanel, addPill, addText, addTitle, CREAM, GOLD } from '../ui';
import { setupCamera } from '../view';
import { loadSave } from '../save';
import { LEVELS } from '../sim/campaign';
import { GROUND_Y, WORLD_W } from '../sim/types';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    const save = loadSave();
    setupCamera(this);
    drawBackdrop(this);

    // pack art: siege cart and watchtower on the left, keep on the right
    this.add.image(800, GROUND_Y + 12, 'keep').setOrigin(0.5, 1).setDisplaySize(228, 214);
    this.add.image(235, GROUND_Y + 12, 'tower').setOrigin(0.5, 1).setDisplaySize(127, 160);
    const cart = this.add.image(112, GROUND_Y + 16, 'cart').setOrigin(0.5, 1).setDisplaySize(156, 155);
    this.tweens.add({ targets: cart, y: cart.y - 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const title = addTitle(this, WORLD_W / 2, 92, 'SIEGE WHEELS', 76);
    this.tweens.add({ targets: title, y: 98, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    addText(this, WORLD_W / 2, 156, 'Aim. Fire. Topple the rolling fortress.', 22, CREAM, true).setShadow(0, 2, '#16233b', 0, false, true);

    addPanel(this, WORLD_W / 2, 336, 348, 312, { alpha: 0.9, radius: 22 });
    const next = Math.min(LEVELS.length, save.stars.filter(s => s > 0).length + 1);
    const stars = save.stars.reduce((n, s) => n + (s ?? 0), 0);
    addButton(this, WORLD_W / 2, 231, 304, 66, 'CAMPAIGN', () => this.scene.start('Campaign'), 0xe4572e);
    addText(this, WORLD_W / 2, 274, `Siege ${next} of ${LEVELS.length}   ★ ${stars}/${LEVELS.length * 3}`, 14, GOLD, true);
    addButton(this, WORLD_W / 2, 312, 304, 52, 'QUICK BATTLE', () => this.scene.start('Battle', {}), 0xf08a24);
    addButton(this, WORLD_W / 2, 368, 304, 46, 'CREW & UPGRADES', () => this.scene.start('Crew'), 0x3d7fd1);
    addButton(this, WORLD_W / 2, 420, 148, 46, 'BUILD', () => this.scene.start('Builder'), 0x45a35a).container.x = WORLD_W / 2 - 78;
    addButton(this, WORLD_W / 2 + 78, 420, 148, 46, 'WORKSHOP', () => this.scene.start('Workshop'), 0x8a63c9);
    addText(this, WORLD_W / 2, 466, 'Pull back to aim, release to fire', 14, '#b9c9e6');

    addPill(this, 82, 32, 'medal', save.trophies);
    addPill(this, 216, 32, 'coins', save.coins);
    addMuteButton(this, WORLD_W - 70, 32, 116, 38);
    addFullscreenButton(this, WORLD_W - 204, 32, 136, 38);
  }
}
