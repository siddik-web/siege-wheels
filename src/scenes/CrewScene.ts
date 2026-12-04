import Phaser from 'phaser';
import { addButton, addStat, addText } from '../ui';
import { loadSave, upgradeCost, writeSave } from '../save';
import { ALL_KINDS, HERO_DEFS, levelMul } from '../sim/heroes';
import { WORLD_H, WORLD_W } from '../sim/types';

export class CrewScene extends Phaser.Scene {
  constructor() { super('Crew'); }

  create() {
    this.render();
  }

  private render() {
    this.children.removeAll(true);
    const save = loadSave();
    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x1b2a41);
    addText(this, WORLD_W / 2, 36, 'CREW & UPGRADES', 34, '#fff7e0', true);
    addText(this, WORLD_W / 2, 74, 'Pick 3 heroes for battle', 20, '#9fb3cf');
    addStat(this, WORLD_W - 90, 40, 'coins', save.coins, '#f3a712', 24, 34);

    const cardW = 170, gap = 12;
    const startX = WORLD_W / 2 - (ALL_KINDS.length * cardW + (ALL_KINDS.length - 1) * gap) / 2 + cardW / 2;
    ALL_KINDS.forEach((kind, i) => {
      const def = HERO_DEFS[kind];
      const x = startX + i * (cardW + gap);
      const inCrew = save.crew.includes(kind);
      const level = save.levels[kind];
      this.add.rectangle(x, 270, cardW, 330, 0x2a3f5f).setStrokeStyle(4, inCrew ? 0xf3a712 : 0x44566f);
      this.add.circle(x, 150, 34, def.color).setStrokeStyle(4, 0xffffff, 0.6);
      addText(this, x, 205, def.name, 22, '#fff', true);
      addText(this, x, 232, `Level ${level}`, 18, '#f3a712');
      const blurb = this.add.text(x, 288, def.blurb, { fontFamily: 'system-ui, sans-serif', fontSize: '14px', color: '#cdd7e6', align: 'center', wordWrap: { width: cardW - 20 } }).setOrigin(0.5);
      blurb.setY(290);
      const dmg = def.damage ? `Damage ${Math.round(def.damage * levelMul(level))}` : 'Support';
      addText(this, x, 340, `${dmg}   HP ${Math.round(def.hp * levelMul(level))}`, 14, '#9fb3cf');

      addButton(this, x, 378, cardW - 24, 38, inCrew ? 'IN CREW' : 'ADD', () => this.toggle(kind), inCrew ? 0x58b368 : 0x44566f);
      const cost = upgradeCost(level);
      const up = addButton(this, x, 424, cardW - 24, 38, `UPGRADE ${cost}`, () => this.upgrade(kind), 0xe4572e);
      up.setEnabled(save.coins >= cost);
    });

    addButton(this, WORLD_W / 2 - 110, 498, 200, 48, 'BACK', () => this.scene.start('Menu'), 0x44566f);
    addButton(this, WORLD_W / 2 + 110, 498, 200, 48, 'BATTLE', () => this.scene.start('Battle'), 0xe4572e);
  }

  private toggle(kind: (typeof ALL_KINDS)[number]) {
    const s = loadSave();
    if (s.crew.includes(kind)) {
      if (s.crew.length <= 1) return;
      s.crew = s.crew.filter(k => k !== kind);
    } else if (s.crew.length < 3) {
      s.crew.push(kind);
    } else {
      s.crew = [...s.crew.slice(1), kind]; // replace oldest
    }
    // keep exactly 3 for the battle by padding with the first unused hero
    for (const k of ALL_KINDS) { if (s.crew.length >= 3) break; if (!s.crew.includes(k)) s.crew.push(k); }
    writeSave(s);
    this.render();
  }

  private upgrade(kind: (typeof ALL_KINDS)[number]) {
    const s = loadSave();
    const cost = upgradeCost(s.levels[kind]);
    if (s.coins < cost) return;
    s.coins -= cost;
    s.levels[kind]++;
    writeSave(s);
    this.render();
  }
}
