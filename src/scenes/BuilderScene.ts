import Phaser from 'phaser';
import { Music } from '../music';
import { drawBackdrop, heroKey } from '../art';
import { addButton, addPanel, addText, addTitle } from '../ui';
import { setupCamera } from '../view';
import { budgetFor, loadSave, writeSave } from '../save';
import { DEFAULT_LAYOUT, STONE_COST, validateLayout, WOOD_COST } from '../sim/layouts';
import { supportedCells } from '../sim/battle';
import { CASTLE_COLS, CASTLE_ROWS, WORLD_W } from '../sim/types';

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
  private tiles: Phaser.GameObjects.Image[] = [];
  private heroes: Phaser.GameObjects.Image[] = [];
  private marks!: Phaser.GameObjects.Graphics;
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

    setupCamera(this);
    Music.play('menu');
    drawBackdrop(this, 0.6);
    addTitle(this, WORLD_W / 2, 36, 'BUILD YOUR CASTLE', 34);
    addText(this, WORLD_W / 2, 78, 'Paint blocks, then place your 3 heroes on top of solid blocks', 17, '#cdd9f0');
    addPanel(this, 690, 289, 300, 346, { radius: 18 });
    this.gfx = this.add.graphics();
    this.tiles = [];
    this.heroes = [];
    for (let i = 0; i < CASTLE_COLS * CASTLE_ROWS; i++) {
      const x = GX + (i % CASTLE_COLS) * TS + TS / 2, y = GY + Math.floor(i / CASTLE_COLS) * TS + TS / 2;
      this.tiles.push(this.add.image(x, y, 'stone').setVisible(false));
    }
    for (let i = 0; i < 3; i++) this.heroes.push(this.add.image(0, 0, heroKey(this.crewKinds[i])).setDisplaySize(44, 44).setVisible(false));
    this.marks = this.add.graphics();

    const px = 560;
    const tools: [Tool, string, number][] = [['#', `STONE  (${STONE_COST})`, 0x8d90a6], ['w', `WOOD  (${WOOD_COST})`, 0xb4793c], ['H', 'HERO SLOT', 0x58b368], ['.', 'ERASE', 0x6b4a4a]];
    tools.forEach(([t, label, color], i) => {
      this.toolBtns[t] = addButton(this, px + 130, 154 + i * 52, 260, 44, label, () => { this.tool = t; this.refresh(); }, color);
    });
    this.info = addText(this, px + 130, 371, '', 19, '#fff', true);
    this.status = addText(this, px + 130, 405, '', 14, '#ffb3a1');
    this.status.setWordWrapWidth(270).setAlign('center');

    addButton(this, px + 65, 442, 122, 38, 'RESET', () => { this.grid = DEFAULT_LAYOUT.map(r => r.split('')); this.refresh(); }, 0x44566f);
    addButton(this, px + 195, 442, 122, 38, 'CLEAR', () => { this.grid = this.grid.map(r => r.map(() => '.')); this.refresh(); }, 0x44566f);
    this.saveBtn = addButton(this, 300, 505, 220, 46, 'SAVE & BACK', () => this.saveAndExit(), 0x58b368);
    addButton(this, 116, 505, 112, 46, 'BACK', () => this.scene.start('Menu'), 0x44566f);

    // hero order markers
    for (let i = 0; i < 3; i++) {
      this.labels.push(addText(this, 0, 0, '', 16, '#fff', true).setStroke('#16233b', 5));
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
    this.marks.clear();
    addPanel(this, GX + CASTLE_COLS * TS / 2, GY + CASTLE_ROWS * TS / 2 + 5, CASTLE_COLS * TS + 20, CASTLE_ROWS * TS + 28, { g });
    for (let r = 0; r < CASTLE_ROWS; r++) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        const ch = this.grid[r][c];
        g.fillStyle(0x2b4066).fillRoundedRect(GX + c * TS + 1, GY + r * TS + 1, TS - 2, TS - 2, 6);
        const tile = this.tiles[r * CASTLE_COLS + c];
        tile.setVisible(ch === '#' || ch === 'w');
        if (tile.visible) tile.setTexture(ch === '#' ? 'stone' : 'crate').setDisplaySize(TS, TS);
      }
    }
    g.fillStyle(0x3a3a46).fillRoundedRect(GX - 6, GY + CASTLE_ROWS * TS, CASTLE_COLS * TS + 12, 12, 4);
    // heroes in scan order
    let n = 0;
    this.labels.forEach(l => l.setText(''));
    this.heroes.forEach(h => h.setVisible(false));
    for (let r = 0; r < CASTLE_ROWS; r++) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        if (this.grid[r][c] !== 'H') continue;
        const x = GX + c * TS + TS / 2, y = GY + r * TS + TS / 2;
        if (n < 3) {
          this.heroes[n].setPosition(x, y).setVisible(true);
          this.labels[n].setPosition(x - 15, y + 13).setText(String(n + 1));
        } else {
          this.marks.lineStyle(3, 0xff5a4a).strokeCircle(x, y, 15);
        }
        n++;
      }
    }
    for (const [t, b] of Object.entries(this.toolBtns) as [Tool, ReturnType<typeof addButton>][]) b.container.setAlpha(t === this.tool ? 1 : 0.5).setScale(t === this.tool ? 1.03 : 1);
    this.info.setText(`Cost ${check.cost} / ${this.budget}    Heroes ${check.heroes}/3`);
    this.info.setColor(check.cost > this.budget ? '#ff8a7a' : '#fff');
    const solid = (r: number, c: number) => this.grid[r][c] === '#' || this.grid[r][c] === 'w';
    const holds = supportedCells(solid);
    let loose = 0;
    for (let r = 0; r < CASTLE_ROWS; r++) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        if (!solid(r, c) || holds[r][c]) continue;
        loose++;
        this.marks.lineStyle(3, 0xff5a4a).strokeRect(GX + c * TS + 3, GY + r * TS + 3, TS - 6, TS - 6);
      }
    }
    const warning = loose ? `${loose} outlined block(s) are unsupported and will collapse.` : '';
    this.status.setText(check.ok ? warning || 'Ready to battle.' : check.error ?? '');
    this.status.setColor(check.ok && !loose ? '#7be495' : '#ffb3a1');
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
