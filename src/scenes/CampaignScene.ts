import Phaser from 'phaser';
import { Music } from '../music';
import { drawBackdrop } from '../art';
import { addButton, addPill, addText, addTitle, GOLD } from '../ui';
import { setupCamera } from '../view';
import { loadSave } from '../save';
import { LEVELS } from '../sim/campaign';
import { WORLD_W } from '../sim/types';

export class CampaignScene extends Phaser.Scene {
  constructor() { super('Campaign'); }

  create() {
    const save = loadSave();
    const total = save.stars.reduce((n, s) => n + (s ?? 0), 0);
    setupCamera(this);
    Music.play('menu');
    drawBackdrop(this, 0.6);
    addTitle(this, WORLD_W / 2, 40, 'CAMPAIGN', 40);
    addText(this, WORLD_W / 2, 84, `★ ${total} / ${LEVELS.length * 3}`, 20, GOLD, true);
    addPill(this, WORLD_W - 86, 40, 'coins', save.coins);

    LEVELS.forEach((lv, i) => {
      const x = 144 + (i % 4) * 224;
      const y = 162 + Math.floor(i / 4) * 114;
      const stars = save.stars[i] ?? 0;
      const open = i === 0 || (save.stars[i - 1] ?? 0) > 0;
      const current = open && !stars;
      const btn = addButton(this, x, y, 208, 102, '', () => this.scene.start('Battle', { level: i }), current ? 0xd9652f : stars ? 0x3d6cb0 : 0x3a4a68);
      btn.container.add([
        addText(this, 0, -30, `SIEGE ${i + 1}`, 19, '#fff', true),
        addText(this, 0, -6, lv.name, 15, '#e3ebfa'),
        addText(this, 0, 24, open ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'LOCKED', open ? 24 : 14, GOLD, true)
      ]);
      btn.setEnabled(open);
      if (current) this.tweens.add({ targets: btn.container, scale: 1.035, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });

    addButton(this, WORLD_W / 2, 500, 200, 46, 'BACK', () => this.scene.start('Menu'), 0x44618f);
  }
}
