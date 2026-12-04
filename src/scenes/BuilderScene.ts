import Phaser from 'phaser';
import { addButton, addText } from '../ui';
import { budgetFor, loadSave, writeSave } from '../save';
import { HERO_DEFS } from '../sim/heroes';
import { DEFAULT_LAYOUT, STONE_COST, validateLayout, WOOD_COST } from '../sim/layouts';
import { CASTLE_COLS, CASTLE_ROWS, WORLD_H, WORLD_W } from '../sim/types';

type Tool = '#' | 'w' | '.' | 'H';
const TS = 46; // tile size
const GX = 60, GY = 120;

export class BuilderScene extends Phaser.Scene {
  private grid: string[][] = [];
  private tool: Tool = '#';
  private gfx!: Phaser.GameObjects.Graphics;
  private info!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private labels: Phaser.GameObjects.Text[] = [];
  private toolBtns: Partial<Record<Tool, ReturnType<typeof addButton>>> = {};
  private saveBtn!: ReturnType<typeof addButton>;
  private painting = false;
  private budget = 70;
  private crewKinds = loadSave().crew;

  constructor() { super('Builder'); }

  create() {
    const save = loadSave();
    this.crewKinds = save.crew;
    this.budget = budgetFor(save);
    this.grid = save.layout.map(r => r.split(''));
    this.tool = '#';
    this.labels = [];
    this.toolBtns = {};

    this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x1b2a41);
    addText(this, WORLD_W / 2, 36, 'BUILD YOUR CASTLE', 34, '#fff7e0', true);
    addText(this, WORLD_W / 2, 74, 'Paint blocks, then place your 3 heroes on top of solid blocks', 18, '#9fb3cf');
    this.gfx = this.add.graphics();

    const px = 560;
    const tools: [Tool, string, number][] = [['#', `STONE  (${STONE_COST})`, 0x8d90a6], ['w', `WOOD  (${WOOD_COST})`, 0xb4793c], ['H', 'HERO SLOT', 0x58b368], ['.', 'ERASE', 0x6b4a4a]];
    tools.forEach(([t, label, color], i) => {
      this.toolBtns[t] = addButton(this, px + 130, 150 + i * 56, 260, 46, label, () => { this.tool = t; this.refresh(); }, color);
    });
    this.info = addText(this, px + 130, 385, '', 20, '#fff', true);
    this.status = addText(this, px + 130, 418, '', 16, '#ffb3a1');
    this.status.setWordWrapWidth(280);

    addButton(this, px + 40, 480, 120, 44, 'RESET', () => { this.grid = DEFAULT_LAYOUT.map(r => r.split('')); this.refresh(); }, 0x44566f);
    addButton(this, px + 130 + 60, 480, 130, 44, 'CLEAR', () => { this.grid = this.grid.map(r => r.map(() => '.')); this.refresh(); }, 0x44566f);
    this.saveBtn = addButton(this, 240, 492, 200, 46, 'SAVE & BACK', () => this.saveAndExit(), 0x58b368);
    addButton(this, 60 + 10, 492, 100, 46, 'BACK', () => this.scene.start('Menu'), 0x44566f);

    // hero order markers
    for (let i = 0; i < 3; i++) {
      this.labels.push(this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '18px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5));
    }

    const zone = this.add.zone(GX, GY, CASTLE_COLS * TS, CASTLE_ROWS * TS).setOrigin(0).setInteractive();
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => { this.painting = true; this.lastCell = ''; this.paint(p); });
    zone.on('pointermove', (p: Phaser.Input.Pointer) => { if (this.painting) this.paint(p); });
    this.input.on('pointerup', () => { this.painting = false; });
    this.refresh();
  }

  private paint(p: Phaser.Input.Pointer) {
    const c = Math.floor((p.worldX - GX) / TS);
    const r = Math.floor((p.worldY - GY) / TS);
    if (c < 0 || c >= CASTLE_COLS || r < 0 || r >= CASTLE_ROWS) return;
    const cur = this.grid[r][c];
    const key = `${r},${c}`;
    if (key === this.lastCell) return; // one change per cell per stroke
    this.lastCell = key;
    this.grid[r][c] = this.tool === 'H' && cur === 'H' ? '.' : this.tool;
    this.refresh();
  }

  private lastCell = '';

  private refresh() {
    const layout = this.grid.map(r => r.join(''));
    const check = validateLayout(layout, 3, this.budget);
    const g = this.gfx;
    g.clear();
    g.fillStyle(0x2a3f5f).fillRect(GX - 8, GY - 8, CASTLE_COLS * TS + 16, CASTLE_ROWS * TS + 28);
    for (let r = 0; r < CASTLE_ROWS; r++) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        const ch = this.grid[r][c];
        const x = GX + c * TS, y = GY + r * TS;
        g.fillStyle(0x23344f).fillRect(x + 1, y + 1, TS - 2, TS - 2);
        if (ch === '#') g.fillStyle(0x8d90a6).fillRect(x + 2, y + 2, TS - 4, TS - 4).lineStyle(2, 0x2b2b3a, 0.6).strokeRect(x + 2, y + 2, TS - 4, TS - 4);
        if (ch === 'w') g.fillStyle(0xb4793c).fillRect(x + 2, y + 2, TS - 4, TS - 4).lineStyle(1, 0x6e4620, 0.7).lineBetween(x + 5, y + TS / 2, x + TS - 5, y + TS / 2);
      }
    }
    g.fillStyle(0x3a3a46).fillRect(GX - 8, GY + CASTLE_ROWS * TS, CASTLE_COLS * TS + 16, 12);
    // heroes in scan order
    let n = 0;
    this.labels.forEach(l => l.setText(''));
    for (let r = 0; r < CASTLE_ROWS; r++) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        if (this.grid[r][c] !== 'H') continue;
        const x = GX + c * TS + TS / 2, y = GY + r * TS + TS / 2;
        const kind = this.crewKinds[n % 3];
        g.fillStyle(HERO_DEFS[kind].color).fillCircle(x, y, 16).lineStyle(2, 0xffffff, 0.8).strokeCircle(x, y, 16);
        if (n < 3) this.labels[n].setPosition(x, y).setText(String(n + 1));
        n++;
      }
    }
    for (const [t, b] of Object.entries(this.toolBtns) as [Tool, ReturnType<typeof addButton>][]) b.container.setAlpha(t === this.tool ? 1 : 0.6);
    this.info.setText(`Cost ${check.cost} / ${this.budget}    Heroes ${check.heroes}/3`);
    this.info.setColor(check.cost > this.budget ? '#ff8a7a' : '#fff');
    this.status.setText(check.ok ? 'Ready to battle.' : check.error ?? '');
    this.status.setColor(check.ok ? '#7be495' : '#ffb3a1');
    this.saveBtn.setEnabled(check.ok);
  }

  private saveAndExit() {
    const layout = this.grid.map(r => r.join(''));
    if (!validateLayout(layout, 3, this.budget).ok) return;
    const s = loadSave();
    s.layout = layout;
    writeSave(s);
    this.scene.start('Menu');
  }
}
