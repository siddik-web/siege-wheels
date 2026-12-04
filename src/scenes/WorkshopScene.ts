import Phaser from 'phaser';
import { Music } from '../music';
import { drawBackdrop } from '../art';
import { addButton, addPanel, addPill, addText, addTitle } from '../ui';
import { setupCamera } from '../view';
import {
  ARMOR_PER_LEVEL, BUDGET_PER_LEVEL, castleUpgradeCost, loadSave, MAX_UPGRADE, SaveData, writeSave
} from '../save';
import { BUILD_BUDGET } from '../sim/layouts';
import { WORLD_W } from '../sim/types';

type Key = keyof SaveData['upgrades'];

interface Card { icon: string; key: Key; title: string; blurb: string; color: number; effect: (lvl: number) => string }

const CARDS: Card[] = [
  {
    key: 'armor', icon: 'metal', title: 'Reinforced Walls', color: 0x8d90a6,
    blurb: 'Every block in your castle starts with more hit points.',
    effect: l => `+${Math.round(ARMOR_PER_LEVEL * 100 * l)}% wall HP`
  },
  {
    key: 'budget', icon: 'crate', title: 'Bigger Budget', color: 0xb4793c,
    blurb: 'More build points to spend in the castle builder.',
    effect: l => `${BUILD_BUDGET + BUDGET_PER_LEVEL * l} build points`
  }
];

export class WorkshopScene extends Phaser.Scene {
  constructor() { super('Workshop'); }

  create() {
    setupCamera(this);
    Music.play('menu');
    this.render();
  }

  private render() {
    this.tweens.killAll();
    this.children.removeAll(true);
    const save = loadSave();
    drawBackdrop(this, 0.6);
    addTitle(this, WORLD_W / 2, 42, 'WORKSHOP', 40);
    addPill(this, WORLD_W - 86, 40, 'coins', save.coins);

    CARDS.forEach((card, i) => {
      const x = WORLD_W / 2 + (i === 0 ? -230 : 230);
      const lvl = save.upgrades[card.key];
      const maxed = lvl >= MAX_UPGRADE;
      addPanel(this, x, 270, 400, 330, { radius: 20 });
      this.add.image(x, 158, card.icon).setDisplaySize(76, 76);
      addText(this, x, 218, card.title, 26, '#fff', true);
      addText(this, x, 262, card.blurb, 16, '#cdd9f0').setWordWrapWidth(340).setAlign('center');

      // level pips
      for (let p = 0; p < MAX_UPGRADE; p++) {
        this.add.rectangle(x - 60 + p * 30, 305, 24, 12, p < lvl ? 0xffc53d : 0x44618f);
      }
      addText(this, x, 338, `Now: ${card.effect(lvl)}`, 18, '#fff');
      if (!maxed) addText(this, x, 362, `Next: ${card.effect(lvl + 1)}`, 16, '#7be495');

      const cost = castleUpgradeCost(lvl);
      const btn = addButton(this, x, 405, 260, 46, maxed ? 'MAXED' : `UPGRADE  ${cost}`, () => this.buy(card.key), 0xe4572e);
      btn.setEnabled(!maxed && save.coins >= cost);
    });

    addButton(this, WORLD_W / 2, 498, 200, 46, 'BACK', () => this.scene.start('Menu'), 0x44618f);
  }

  private buy(key: Key) {
    const s = loadSave();
    const lvl = s.upgrades[key];
    const cost = castleUpgradeCost(lvl);
    if (lvl >= MAX_UPGRADE || s.coins < cost) return;
    s.coins -= cost;
    s.upgrades[key] = lvl + 1;
    writeSave(s);
    this.render();
  }
}
