import Phaser from 'phaser';
import { Sfx } from '../audio';
import { Music } from '../music';
import { DAILY_COINS, dailyOffer, dayKey, winStreakBonus } from '../sim/rewards';
import { drawBackdrop } from '../art';
import { addButton, addFullscreenButton, addMusicButton, addMuteButton, addPanel, addPill, addText, addTitle, CREAM, GOLD } from '../ui';
import { setupCamera } from '../view';
import { loadSave, writeSave } from '../save';
import { LEVELS } from '../sim/campaign';
import { rankProgress, rankTitle } from '../sim/progress';
import { GROUND_Y, WORLD_W } from '../sim/types';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create() {
    const save = loadSave();
    setupCamera(this);
    Music.play('menu');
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
    const footer = save.winStreak > 0 ? `WIN STREAK ${save.winStreak}   next win +${winStreakBonus(save.winStreak + 1)} coins` : 'Pull back to aim, release to fire';
    addText(this, WORLD_W / 2, 466, footer, 14, save.winStreak > 0 ? GOLD : '#b9c9e6', save.winStreak > 0);

    addPill(this, 82, 32, 'medal', save.trophies);
    addPill(this, 216, 32, 'coins', save.coins);
    addMuteButton(this, WORLD_W - 64, 32, 108, 38);
    addMusicButton(this, WORLD_W - 180, 32, 108, 38);
    addFullscreenButton(this, WORLD_W - 306, 32, 128, 38);

    // player rank bar and achievements
    const { rank, into, need } = rankProgress(save.xp);
    addText(this, 100, 500, `RANK ${rank}  ${rankTitle(rank).toUpperCase()}`, 14, GOLD, true);
    const bar = this.add.graphics();
    bar.fillStyle(0x0b1426, 0.7).fillRoundedRect(190, 495, 150, 10, 5);
    bar.fillStyle(0xffc53d).fillRoundedRect(190, 495, Math.max(8, 150 * into / need), 10, 5);
    addButton(this, WORLD_W - 100, 500, 176, 36, `ACHIEVEMENTS ${save.achievements.length}`, () => this.scene.start('Achievements'), 0x8a63c9);
    this.showDailyReward();
  }

  private showDailyReward() {
    const offer = dailyOffer(loadSave().daily, dayKey(new Date()));
    if (!offer) return;
    const parts: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(WORLD_W / 2, 270, WORLD_W, 540, 0x0b1426, 0.75).setInteractive(),
      addPanel(this, WORLD_W / 2, 270, 720, 300, { radius: 24, alpha: 1, border: 0xffc53d }),
      addTitle(this, WORLD_W / 2, 156, 'DAILY REWARD', 40),
      addText(this, WORLD_W / 2, 196, 'Come back tomorrow for a bigger one', 15, '#cdd9f0')
    ];
    DAILY_COINS.forEach((coins, i) => {
      const x = WORLD_W / 2 + (i - 3) * 94;
      const today = i === offer.day, claimed = i < offer.day;
      parts.push(
        addPanel(this, x, 270, 84, 104, { fill: today ? 0xd9822f : 0x2b4066, border: today ? 0xffe27a : 0x4a6392, alpha: claimed ? 0.45 : 1, radius: 12 }),
        addText(this, x, 234, `DAY ${i + 1}`, 13, '#fff', true),
        this.add.image(x, 269, i === DAILY_COINS.length - 1 ? 'crystal' : 'coins').setDisplaySize(36, 34).setAlpha(claimed ? 0.45 : 1),
        addText(this, x, 304, claimed ? '\u2713' : `${coins}`, 17, GOLD, true)
      );
    });
    const claim = addButton(this, WORLD_W / 2, 374, 260, 54, `CLAIM  ${offer.coins} COINS`, () => {
      const s = loadSave();
      s.coins += offer.coins;
      s.daily = { last: dayKey(new Date()), streak: offer.streak };
      writeSave(s);
      Sfx.coin();
      this.scene.restart();
    }, 0x45a35a);
    parts.push(claim.container);
    parts.forEach(o => (o as Phaser.GameObjects.Container).setDepth(100));
  }
}
