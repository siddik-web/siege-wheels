import Phaser from 'phaser';
import { Music } from '../music';
import { drawBackdrop } from '../art';
import { addButton, addPanel, addText, addTitle, GOLD } from '../ui';
import { setupCamera } from '../view';
import { loadSave } from '../save';
import { LEVELS } from '../sim/campaign';
import { ACHIEVEMENTS, rankProgress, rankTitle } from '../sim/progress';
import { WORLD_W } from '../sim/types';

export class AchievementsScene extends Phaser.Scene {
  constructor() { super('Achievements'); }

  create() {
    const save = loadSave();
    setupCamera(this);
    Music.play('menu');
    drawBackdrop(this, 0.6);
    addTitle(this, WORLD_W / 2, 36, 'ACHIEVEMENTS', 38);
    const { rank, into, need } = rankProgress(save.xp);
    addText(this, WORLD_W / 2, 76, `RANK ${rank}  ${rankTitle(rank).toUpperCase()}   ·   ${into}/${need} XP   ·   ${save.achievements.length}/${ACHIEVEMENTS.length} unlocked`, 15, GOLD, true);

    const snap = { stats: save.stats, stars: save.stars, levelsTotal: LEVELS.length, maxHeroLevel: Math.max(...Object.values(save.levels)) };
    ACHIEVEMENTS.forEach((a, i) => {
      const x = 200 + (i % 3) * 280;
      const y = 140 + Math.floor(i / 3) * 84;
      const [v, t] = a.progress(snap);
      const done = save.achievements.includes(a.id) || v >= t;
      addPanel(this, x, y, 262, 74, { fill: done ? 0x6b4a14 : 0x1d2d4a, border: done ? 0xffe27a : 0x4a6392, radius: 12 });
      addText(this, x - 120, y - 20, `${done ? '★ ' : ''}${a.name}`, 16, done ? GOLD : '#fff', true).setOrigin(0, 0.5);
      addText(this, x - 120, y + 1, a.desc, 12, '#cdd9f0').setOrigin(0, 0.5);
      const g = this.add.graphics();
      g.fillStyle(0x0b1426, 0.7).fillRoundedRect(x - 120, y + 17, 160, 10, 5);
      g.fillStyle(done ? 0x7be495 : 0x4c8fd6).fillRoundedRect(x - 120, y + 17, Math.max(8, 160 * v / t), 10, 5);
      addText(this, x + 46, y + 22, done ? 'DONE' : `${v}/${t}`, 12, '#fff', true).setOrigin(0, 0.5);
      addText(this, x + 100, y + 22, `+${a.coins}`, 12, GOLD, true).setOrigin(0, 0.5);
    });

    const s = save.stats;
    addText(this, WORLD_W / 2, 470, `Wins ${s.wins}  ·  K.O.s ${s.kos}  ·  Blocks smashed ${s.blocks}  ·  Best combo ${s.bestCombo}  ·  Best streak ${s.bestStreak}`, 14, '#cdd9f0', true);
    addButton(this, WORLD_W / 2, 504, 200, 40, 'BACK', () => this.scene.start('Menu'), 0x44618f);
  }
}
