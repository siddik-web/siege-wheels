import Phaser from 'phaser';
import { Music } from '../music';
import { drawBackdrop, heroKey } from '../art';
import { addButton, addPanel, addPill, addText, addTitle, GOLD } from '../ui';
import { setupCamera } from '../view';
import { loadSave, upgradeCost, writeSave } from '../save';
import { ALL_KINDS, HERO_DEFS, levelMul } from '../sim/heroes';
import { WORLD_W } from '../sim/types';

export class CrewScene extends Phaser.Scene {
  constructor() { super('Crew'); }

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
    addTitle(this, WORLD_W / 2, 38, 'CREW & UPGRADES', 34);
    addText(this, WORLD_W / 2, 78, 'Pick 3 heroes for battle', 18, '#cdd9f0');
    addPill(this, WORLD_W - 86, 38, 'coins', save.coins);

    const cardW = 172, gap = 12;
    const startX = WORLD_W / 2 - (ALL_KINDS.length * cardW + (ALL_KINDS.length - 1) * gap) / 2 + cardW / 2;
    ALL_KINDS.forEach((kind, i) => {
      const def = HERO_DEFS[kind];
      const x = startX + i * (cardW + gap);
      const inCrew = save.crew.includes(kind);
      const level = save.levels[kind];
      addPanel(this, x, 276, cardW, 356, inCrew ? { border: 0xffc53d, fill: 0x25406a } : {});
      this.add.circle(x, 153, 46, def.color, 0.28);
      this.add.image(x, 152, heroKey(kind)).setDisplaySize(86, 86);
      addText(this, x, 214, def.name, 22, '#fff', true);
      addText(this, x, 238, `Level ${level}`, 16, GOLD, true);
      addText(this, x, 282, def.blurb, 14, '#cdd9f0').setWordWrapWidth(cardW - 22).setAlign('center');
      const dmg = def.damage ? `DMG ${Math.round(def.damage * levelMul(level))}` : 'SUPPORT';
      addText(this, x, 335, `${dmg}  •  HP ${Math.round(def.hp * levelMul(level))}`, 14, '#9fb8e6', true);

      addButton(this, x, 377, cardW - 24, 40, inCrew ? '✓ IN CREW' : 'ADD', () => this.toggle(kind), inCrew ? 0x45a35a : 0x44618f);
      const cost = upgradeCost(level);
      const up = addButton(this, x, 426, cardW - 24, 40, `UPGRADE  ${cost}`, () => this.upgrade(kind), 0xf08a24);
      up.setEnabled(save.coins >= cost);
    });

    addButton(this, WORLD_W / 2 - 112, 500, 204, 48, 'BACK', () => this.scene.start('Menu'), 0x44618f);
    addButton(this, WORLD_W / 2 + 112, 500, 204, 48, 'QUICK BATTLE', () => this.scene.start('Battle', {}), 0xe4572e);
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
    for (const k of ALL_KINDS) { if (s.crew.length >= 3) break; if (k !== kind && !s.crew.includes(k)) s.crew.push(k); }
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
