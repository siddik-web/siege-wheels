import Phaser from 'phaser';
import { Music } from '../music';
import { drawBackdrop } from '../art';
import { addButton, addPill, addText, addTitle, GOLD } from '../ui';
import { setupCamera } from '../view';
import { loadSave } from '../save';
import { CHAPTERS, LEVELS } from '../sim/campaign';
import { CHAPTER_SIZE } from '../sim/progress';
import { WORLD_W } from '../sim/types';

export class CampaignScene extends Phaser.Scene {
  private static lastChapter = -1;
  private chapter = 0;

  constructor() { super('Campaign'); }

  init(data: { chapter?: number }) {
    this.chapter = data.chapter ?? CampaignScene.lastChapter;
  }

  create() {
    const save = loadSave();
    const total = save.stars.reduce((n, s) => n + (s ?? 0), 0);
    const open = (i: number) => i === 0 || (save.stars[i - 1] ?? 0) > 0;
    if (this.chapter < 0) {
      // resume at the first chapter that still has an unplayed siege
      const next = LEVELS.findIndex((_, i) => open(i) && !(save.stars[i] ?? 0));
      this.chapter = Math.floor((next < 0 ? LEVELS.length - 1 : next) / CHAPTER_SIZE);
    }
    const ch = this.chapter;
    CampaignScene.lastChapter = ch;
    setupCamera(this);
    Music.play('menu');
    drawBackdrop(this, 0.6);
    addTitle(this, WORLD_W / 2, 36, CHAPTERS[ch].name, 38);
    addText(this, WORLD_W / 2, 74, `CHAPTER ${ch + 1} OF ${CHAPTERS.length}  ·  ${CHAPTERS[ch].blurb}`, 15, '#cdd9f0', true);
    addText(this, WORLD_W / 2, 98, `★ ${total} / ${LEVELS.length * 3}`, 18, GOLD, true);
    addPill(this, WORLD_W - 86, 40, 'coins', save.coins);

    const chapterStars = (c: number) => Array.from({ length: CHAPTER_SIZE }, (_, i) => save.stars[c * CHAPTER_SIZE + i] ?? 0);
    const unlocked = (c: number) => open(c * CHAPTER_SIZE);

    const prev = addButton(this, 34, 270, 44, 120, '◀', () => this.scene.restart({ chapter: ch - 1 }), 0x44618f);
    const nextB = addButton(this, WORLD_W - 34, 270, 44, 120, '▶', () => this.scene.restart({ chapter: ch + 1 }), 0x44618f);
    prev.setEnabled(ch > 0);
    nextB.setEnabled(ch < CHAPTERS.length - 1 && unlocked(ch + 1));
    if (ch >= CHAPTERS.length - 1) nextB.container.setVisible(false);
    if (ch <= 0) prev.container.setVisible(false);

    for (let k = 0; k < CHAPTER_SIZE; k++) {
      const i = ch * CHAPTER_SIZE + k;
      const lv = LEVELS[i];
      const x = 200 + (k % 3) * 280;
      const y = 190 + Math.floor(k / 3) * 134;
      const stars = save.stars[i] ?? 0;
      const isOpen = open(i);
      const current = isOpen && !stars;
      const btn = addButton(this, x, y, 252, 118, '', () => this.scene.start('Battle', { level: i }), current ? 0xd9652f : stars ? 0x3d6cb0 : 0x3a4a68);
      btn.container.add([
        addText(this, 0, -36, `SIEGE ${i + 1}`, 19, '#fff', true),
        addText(this, 0, -10, lv.name, 17, '#e3ebfa'),
        addText(this, 0, 20, isOpen ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'LOCKED', isOpen ? 26 : 14, GOLD, true),
        addText(this, 0, 42, isOpen ? `${lv.difficulty.toUpperCase()}  ·  PAR ${lv.par}` : '', 12, '#b9c9e6', true)
      ]);
      btn.setEnabled(isOpen);
      if (current) this.tweens.add({ targets: btn.container, scale: 1.035, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    const mine = chapterStars(ch).reduce((n, v) => n + v, 0);
    addText(this, WORLD_W / 2, 436, `Chapter stars ${mine}/${CHAPTER_SIZE * 3}   ·   Clear all for +100, master all for +200 coins`, 14, mine === CHAPTER_SIZE * 3 ? '#7be495' : '#cdd9f0', true);
    addButton(this, WORLD_W / 2, 494, 200, 46, 'BACK', () => this.scene.start('Menu'), 0x44618f);
  }
}
