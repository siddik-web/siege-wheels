import Phaser from 'phaser';
import { addButton, addStat, addText } from '../ui';
import {
  ARMOR_PER_LEVEL, BUDGET_PER_LEVEL, castleUpgradeCost, loadSave, MAX_UPGRADE, SaveData, writeSave
} from '../save';
import { BUILD_BUDGET } from '../sim/layouts';
import { WORLD_H, WORLD_W } from '../sim/types';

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

  create() { this.render(); }

  private render() {
    this.children.removeAll(true);
    const save = loadSave();
    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x1b2a41);
    addText(this, WORLD_W / 2, 40, 'WORKSHOP', 38, '#fff7e0', true);
    addStat(this, WORLD_W / 2, 82, 'coins', save.coins, '#f3a712', 24, 34);

    CARDS.forEach((card, i) => {
      const x = WORLD_W / 2 + (i === 0 ? -230 : 230);
      const lvl = save.upgrades[card.key];
      const maxed = lvl >= MAX_UPGRADE;
      this.add.rectangle(x, 270, 400, 320, 0x2a3f5f).setStrokeStyle(4, 0x44566f);
      this.add.image(x, 158, card.icon).setDisplaySize(76, 76);
      addText(this, x, 218, card.title, 26, '#fff', true);
      this.add.text(x, 262, card.blurb, { fontFamily: 'system-ui, sans-serif', fontSize: '16px', color: '#cdd7e6', align: 'center', wordWrap: { width: 340 } }).setOrigin(0.5);

      // level pips
      for (let p = 0; p < MAX_UPGRADE; p++) {
        this.add.rectangle(x - 60 + p * 30, 305, 24, 12, p < lvl ? 0xf3a712 : 0x44566f);
      }
      addText(this, x, 338, `Now: ${card.effect(lvl)}`, 18, '#fff');
      if (!maxed) addText(this, x, 362, `Next: ${card.effect(lvl + 1)}`, 16, '#7be495');

      const cost = castleUpgradeCost(lvl);
      const btn = addButton(this, x, 405, 260, 46, maxed ? 'MAXED' : `UPGRADE  ${cost}`, () => this.buy(card.key), 0xe4572e);
      btn.setEnabled(!maxed && save.coins >= cost);
    });

    addButton(this, WORLD_W / 2, 498, 200, 44, 'BACK', () => this.scene.start('Menu'), 0x44566f);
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
