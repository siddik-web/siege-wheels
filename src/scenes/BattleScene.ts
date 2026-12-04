import Phaser from 'phaser';
import { addButton, addMuteButton, addStat, addText, FONT } from '../ui';
import { Sfx } from '../audio';
import { armorMul, budgetFor, loadSave, writeSave } from '../save';
import { ALL_KINDS, HERO_DEFS } from '../sim/heroes';
import {
  createBattle, heroPos, spawnProjectile, stepProjectile, traceShot, useSupport, castleTop, countBlocks
} from '../sim/battle';
import { chooseAction, Difficulty } from '../sim/ai';
import {
  Block, BattleState, CASTLE_COLS, CASTLE_ROWS, CELL, GROUND_Y, Hero, HeroKind, ImpactEvent, Projectile, Shot,
  WORLD_H, WORLD_W
} from '../sim/types';

type Phase = 'intro' | 'aim' | 'flying' | 'enemyWait' | 'over';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number; grav: number }

const PULL_MAX = 150;

export class BattleScene extends Phaser.Scene {
  private state!: BattleState;
  private phase: Phase = 'intro';
  private gfx!: Phaser.GameObjects.Graphics;
  private proj: Projectile | null = null;
  private trail: { x: number; y: number }[] = [];
  private particles: Particle[] = [];
  private selected = 0;
  private introT = 0;
  private wait = 0;
  private dragging = false;
  private aim: { angle: number; power: number } | null = null;
  private pointer = { x: 0, y: 0 };
  private banner!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  private chipTexts: Phaser.GameObjects.Text[] = [];
  private useBtn!: ReturnType<typeof addButton>;
  private difficulty: Difficulty = 'easy';
  private aiSeed = 1;
  private snap: { blocks: Map<Block, { ci: number; col: number; row: number }>; heroRows: Map<number, number>; alive: Set<number> } | null = null;
  private blockFall = new Map<Block, { off: number; v: number; ci: number; col: number; row: number }>();
  private heroFall = new Map<number, { off: number; v: number }>();
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private blockImgs = new Map<Block, Phaser.GameObjects.Image>();
  private wheelImgs: Phaser.GameObjects.Image[] = [];
  private projImg: Phaser.GameObjects.Image | null = null;
  private lastDust = 0;
  private challengeText!: Phaser.GameObjects.Text;
  private challenge!: { id: 'swift' | 'guardian' | 'demolition'; title: string; description: string; reward: number };

  constructor() { super('Battle'); }

  create() {
    this.particles = [];
    this.blockFall = new Map();
    this.heroFall = new Map();
    this.snap = null;
    this.overlay = [];
    this.blockImgs = new Map();
    this.wheelImgs = [];
    this.projImg = null;
    this.lastDust = 0;
    this.chipTexts = [];
    this.proj = null;
    this.trail = [];
    this.dragging = false;
    this.aim = null;
    this.introT = 0;

    const save = loadSave();
    const avg = Math.max(1, Math.round(save.crew.reduce((n, k) => n + save.levels[k], 0) / save.crew.length));
    const rng = new Phaser.Math.RandomDataGenerator([String(Date.now())]);
    const enemyKinds: HeroKind[] = ['cannoneer'];
    while (enemyKinds.length < 3) enemyKinds.push(rng.pick(ALL_KINDS));
    this.difficulty = save.trophies < 90 ? 'easy' : save.trophies < 300 ? 'normal' : 'hard';
    const seed = Math.floor(Math.random() * 1e9);
    this.aiSeed = seed ^ 0x9e3779b9;
    const challenges = [
      { id: 'swift' as const, title: 'QUICK SIEGE', description: 'Win in 8 turns or fewer', reward: 45 },
      { id: 'guardian' as const, title: 'PROTECT THE CREW', description: 'Win with at least 2 heroes alive', reward: 45 },
      { id: 'demolition' as const, title: 'DEMOLITION EXPERT', description: 'Destroy at least 12 enemy blocks', reward: 45 }
    ];
    this.challenge = challenges[Math.abs(seed) % challenges.length];
    this.state = createBattle(seed, [
      save.crew.map(kind => ({ kind, level: save.levels[kind] })),
      enemyKinds.map(kind => ({ kind, level: avg }))
    ], save.layout, { armor: armorMul(save), budget: budgetFor(save) });
    this.selected = this.state.heroes.find(h => h.side === 0 && !HERO_DEFS[h.kind].support)?.id ?? 0;
    this.phase = 'intro';

    this.drawBackground();
    this.gfx = this.add.graphics().setDepth(2);
    for (let i = 0; i < 4; i++) this.wheelImgs.push(this.add.image(0, 0, 'wheel').setDisplaySize(30, 31).setDepth(3));
    this.banner = addText(this, WORLD_W / 2, 28, '', 30, '#fff7e0', true).setShadow(0, 3, '#00000088', 0, false, true).setDepth(6);
    this.hint = addText(this, WORLD_W / 2, 62, '', 16, '#fff7e0').setAlpha(0.9).setDepth(6);
    this.challengeText = addText(this, WORLD_W / 2, 91, '', 15, '#ffe08a', true).setDepth(6);

    // hero chips (player side)
    this.state.heroes.filter(h => h.side === 0).forEach((h, i) => {
      const t = this.add.text(24 + i * 132 + 36, 505, '', { fontFamily: FONT, fontSize: '14px', color: '#fff', fontStyle: 'bold' }).setOrigin(0, 0.5).setDepth(6);
      this.chipTexts.push(t);
      const zone = this.add.zone(24 + i * 132 + 60, 505, 124, 36).setInteractive();
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        if (this.phase === 'aim' && h.alive) this.selected = h.id;
      });
    });

    this.useBtn = addButton(this, WORLD_W - 110, 500, 180, 44, 'USE ABILITY', () => this.useAbility(), 0x58b368);
    this.useBtn.container.setVisible(false).setDepth(6);
    addButton(this, WORLD_W - 34, 28, 48, 40, 'II', () => this.scene.start('Menu'), 0x44566f).container.setDepth(6);
    addMuteButton(this, WORLD_W - 84, 70, 112, 30).container.setDepth(6);

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', this.onDown, this);
      this.input.off('pointermove', this.onMove, this);
      this.input.off('pointerup', this.onUp, this);
    });
  }

  // ---------- input ----------
  private selectedHero(): Hero {
    return this.state.heroes.find(h => h.id === this.selected)!;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.phase !== 'aim') return;
    if (p.y > 480) return; // chip bar area
    const h = this.selectedHero();
    if (!h.alive || HERO_DEFS[h.kind].support) return;
    this.dragging = true;
    this.updateAim(p);
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (this.dragging) this.updateAim(p);
  }

  private onUp() {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.phase === 'aim' && this.aim) this.fire({ heroId: this.selected, angle: this.aim.angle, power: this.aim.power });
    this.aim = null;
  }

  private updateAim(p: Phaser.Input.Pointer) {
    const h = this.selectedHero();
    const hp = heroPos(this.state, h);
    this.pointer = { x: p.worldX, y: p.worldY };
    const fwd = hp.x - p.worldX; // pull back = away from enemy
    const up = p.worldY - hp.y; // pull down = shoot up
    const dist = Math.hypot(fwd, up);
    if (dist < 22 || fwd <= 0) { this.aim = null; return; }
    const angle = Phaser.Math.Clamp(Math.atan2(up, fwd), 0.08, 1.5);
    this.aim = { angle, power: Math.min(1, dist / PULL_MAX) };
  }

  private useAbility() {
    if (this.phase !== 'aim') return;
    const h = this.selectedHero();
    if (!h.alive || !HERO_DEFS[h.kind].support) return;
    const events = useSupport(this.state, h.id);
    this.spawnImpacts(events);
    this.afterAction();
  }

  // ---------- turn flow ----------
  private fire(shot: Shot) {
    const p = spawnProjectile(this.state, shot);
    if (!p) return;
    this.proj = p;
    this.trail = [];
    const kind = this.state.heroes.find(h => h.id === shot.heroId)!.kind;
    this.projImg?.destroy();
    this.projImg = kind === 'bomber'
      ? this.add.image(p.x, p.y, 'barrel').setDisplaySize(21, 26)
      : this.add.image(p.x, p.y, 'cannonball').setDisplaySize(15, 15);
    this.projImg.setDepth(3);
    Sfx.fire();
    this.snapshotBlocks();
    this.phase = 'flying';
  }

  private afterAction() {
    this.diffDebris();
    if (this.state.winner !== null) { this.endBattle(); return; }
    if (this.state.turn === 1) { this.phase = 'enemyWait'; this.wait = 1100; }
    else {
      this.phase = 'aim';
      const cur = this.selectedHero();
      if (!cur.alive) this.selected = this.state.heroes.find(h => h.side === 0 && h.alive)?.id ?? 0;
    }
  }

  private runEnemy() {
    const act = chooseAction(this.state, 1, this.difficulty, this.aiSeed);
    if (act.support !== undefined) {
      this.snapshotBlocks();
      this.spawnImpacts(useSupport(this.state, act.support));
      this.afterAction();
    } else if (act.shot) {
      this.fire(act.shot);
    } else {
      this.state.turn = 0;
      this.phase = 'aim';
    }
  }

  private endBattle() {
    this.phase = 'over';
    const won = this.state.winner === 0;
    const save = loadSave();
    const trophyDelta = won ? 30 : -15;
    const enemyBlocksDestroyed = this.state.initialBlocks[1] - countBlocks(this.state.castles[1]);
    const survivors = this.state.heroes.filter(h => h.side === 0 && h.alive).length;
    const challengeComplete = won && (
      (this.challenge.id === 'swift' && this.state.turnCount <= 8) ||
      (this.challenge.id === 'guardian' && survivors >= 2) ||
      (this.challenge.id === 'demolition' && enemyBlocksDestroyed >= 12)
    );
    const challengeBonus = challengeComplete ? this.challenge.reward : 0;
    const coins = (won ? 60 : 20) + challengeBonus;
    save.trophies = Math.max(0, save.trophies + trophyDelta);
    save.coins += coins;
    writeSave(save);

    if (won) Sfx.win(); else Sfx.lose();
    const dim = this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0.55);
    const emblem = this.add.image(WORLD_W / 2, 78, won ? 'medal' : 'stone_cracked').setDisplaySize(won ? 108 : 96, won ? 106 : 90);
    const title = addText(this, WORLD_W / 2, 180, won ? 'VICTORY!' : 'DEFEAT', 72, won ? '#f3a712' : '#e4572e', true);
    const trophyStat = addStat(this, WORLD_W / 2 - 110, 252, 'medal', `${trophyDelta >= 0 ? '+' : ''}${trophyDelta}`, '#fff', 28, 36);
    const coinStat = addStat(this, WORLD_W / 2 + 110, 252, 'coins', `+${coins}`, '#fff', 28, 36);
    const sub = this.add.container(0, 0, [trophyStat, coinStat]);
    const challengeResult = addText(this, WORLD_W / 2, 302, challengeComplete ? `CHALLENGE COMPLETE  +${challengeBonus} COINS` : won ? 'CHALLENGE NOT COMPLETED' : 'TRY THE CHALLENGE NEXT TIME', 18, challengeComplete ? '#7be495' : '#ffe08a', true);
    const again = addButton(this, WORLD_W / 2 - 130, 370, 220, 54, 'REMATCH', () => this.scene.restart(), 0xe4572e);
    const crew = addButton(this, WORLD_W / 2 + 130, 370, 220, 54, 'CREW', () => this.scene.start('Crew'), 0x4c8fd6);
    const menu = addButton(this, WORLD_W / 2, 448, 220, 44, 'MENU', () => this.scene.start('Menu'), 0x44566f);
    this.overlay.push(dim, emblem, title, sub, challengeResult, again.container, crew.container, menu.container);
    dim.setDepth(100); emblem.setDepth(101); title.setDepth(101); sub.setDepth(101);
    challengeResult.setDepth(101); again.container.setDepth(101); crew.container.setDepth(101); menu.container.setDepth(101);
  }

  // ---------- effects ----------
  private snapshotBlocks() {
    const blocks = new Map<Block, { ci: number; col: number; row: number }>();
    this.state.castles.forEach((c, ci) => c.cells.forEach((r, row) => r.forEach((b, col) => { if (b) blocks.set(b, { ci, col, row }); })));
    this.snap = {
      blocks,
      heroRows: new Map(this.state.heroes.map(h => [h.id, h.row])),
      alive: new Set(this.state.heroes.filter(h => h.alive).map(h => h.id))
    };
  }

  /** Compare against the pre-shot snapshot: spawn debris for destroyed blocks, start fall animations for moved ones. */
  private diffDebris() {
    const snap = this.snap;
    if (!snap) return;
    const now = new Map<Block, { ci: number; col: number; row: number }>();
    this.state.castles.forEach((c, ci) => c.cells.forEach((r, row) => r.forEach((b, col) => { if (b) now.set(b, { ci, col, row }); })));
    for (const [blk, old] of snap.blocks) {
      const cur = now.get(blk);
      const c = this.state.castles[old.ci];
      if (!cur) {
        this.burst(c.x + old.col * CELL + CELL / 2, castleTop() + old.row * CELL + CELL / 2, 5, blk.material === 'stone' ? 0x8d90a6 : 0xb4793c, 140);
      } else if (cur.row > old.row) {
        this.blockFall.set(blk, { off: -(cur.row - old.row) * CELL, v: 0, ci: cur.ci, col: cur.col, row: cur.row });
      }
    }
    for (const h of this.state.heroes) {
      const old = snap.heroRows.get(h.id);
      if (old === undefined) continue;
      if (snap.alive.has(h.id) && !h.alive) {
        const p = heroPos(this.state, h);
        this.burst(p.x, p.y, 14, HERO_DEFS[h.kind].color, 200);
      } else if (h.alive && h.row > old) {
        this.heroFall.set(h.id, { off: -(h.row - old) * CELL, v: 0 });
      }
    }
    this.snap = null;
  }

  /** One-shot sprite effect: grows from `from` x size while fading out. */
  private flash(key: 'explosion' | 'dust', x: number, y: number, size: number, ms: number, from = 0.35) {
    const im = this.add.image(x, y, key).setDepth(4);
    const base = size / Math.max(im.width, im.height);
    im.setScale(base * from).setAngle(Phaser.Math.Between(-12, 12));
    this.tweens.add({ targets: im, scale: base, duration: ms, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: im, alpha: 0, duration: ms * 0.6, delay: ms * 0.4, ease: 'Quad.easeIn', onComplete: () => im.destroy() });
  }

  private burst(x: number, y: number, n: number, color: number, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.7 + Math.random() * 0.5, max: 1.2, color, size: 2 + Math.random() * 4, grav: 500 });
    }
  }

  private spawnImpacts(events: ImpactEvent[]) {
    if (events.some(e => e.kind === 'heal')) Sfx.heal();
    if (events.some(e => e.kind === 'rally')) Sfx.rally();
    for (const e of events) {
      if (e.kind === 'explosion') {
        Sfx.boom();
        this.flash('explosion', e.x, e.y, e.radius * 2.6 + 30, 480);
        if (e.y >= GROUND_Y - 2) this.flash('dust', e.x, GROUND_Y - 10, e.radius * 2 + 40, 650, 0.45);
        this.burst(e.x, e.y, 12, 0xffb347, 260);
        this.burst(e.x, e.y, 5, 0x555555, 120);
        this.cameras.main.shake(140, 0.005);
      } else if (e.kind === 'bore') {
        Sfx.tick();
        this.burst(e.x, e.y, 6, 0xcccccc, 120);
      } else if (e.kind === 'heal') {
        this.burst(e.x, e.y, 8, 0x7be495, 90);
      } else if (e.kind === 'rally') {
        this.burst(e.x, e.y, 8, 0x6fb1ff, 90);
      }
    }
  }

  // ---------- loop ----------
  update(_t: number, delta: number) {
    const dt = Math.min(delta, 33) / 1000;

    if (this.phase === 'intro') {
      this.introT += dt / 1.4;
      if (this.introT >= 1) { this.introT = 1; this.phase = 'aim'; }
    } else if (this.phase === 'flying' && this.proj) {
      for (let i = 0; i < 2; i++) {
        const r = stepProjectile(this.state, this.proj, dt / 2);
        this.trail.push({ x: this.proj.x, y: this.proj.y });
        if (this.trail.length > 28) this.trail.shift();
        this.spawnImpacts(r.impacts);
        if (r.done) { this.proj = null; this.trail = []; this.afterAction(); break; }
      }
    } else if (this.phase === 'enemyWait') {
      this.wait -= delta;
      if (this.wait <= 0) this.runEnemy();
    }

    for (const p of this.particles) {
      p.life -= dt; p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const [blk, f] of this.blockFall) {
      f.v += 1500 * dt; f.off += f.v * dt;
      if (f.off >= 0) {
        this.blockFall.delete(blk);
        const c = this.state.castles[f.ci];
        const lx = c.x + f.col * CELL + CELL / 2, ly = castleTop() + (f.row + 1) * CELL - 4;
        if (this.time.now - this.lastDust > 110) { this.lastDust = this.time.now; this.flash('dust', lx, ly, 44, 380, 0.4); }
        this.burst(lx, ly, 2, 0xd9d2c0, 60);
        this.cameras.main.shake(60, 0.002);
        Sfx.thud();
      }
    }
    for (const [id, f] of this.heroFall) {
      f.v += 1500 * dt; f.off += f.v * dt;
      if (f.off >= 0) this.heroFall.delete(id);
    }

    this.updateUi();
    this.draw();
  }

  private updateUi() {
    const myTurn = this.phase === 'aim' || (this.phase === 'flying' && this.state.turn === 0);
    this.banner.setText(this.phase === 'over' ? '' : this.phase === 'intro' ? 'GET READY' : myTurn ? 'YOUR TURN' : 'ENEMY TURN');
    this.banner.setColor(myTurn ? '#fff7e0' : '#ffb3a1');
    const sel = this.selectedHero();
    const support = HERO_DEFS[sel.kind].support;
    this.hint.setText(this.phase === 'aim' ? (support ? `${HERO_DEFS[sel.kind].name}: tap USE ABILITY` : 'Pull back from your castle to aim, release to fire') : '');
    const destroyed = this.state.initialBlocks[1] - countBlocks(this.state.castles[1]);
    const alive = this.state.heroes.filter(h => h.side === 0 && h.alive).length;
    const progress = this.challenge.id === 'swift' ? `${this.state.turnCount}/8 turns` : this.challenge.id === 'guardian' ? `${alive}/3 heroes alive` : `${destroyed}/12 blocks destroyed`;
    this.challengeText.setText(`CHALLENGE: ${this.challenge.title} — ${this.challenge.description}  [${progress}]`);
    this.useBtn.container.setVisible(this.phase === 'aim' && !!support && sel.alive);
    this.state.heroes.filter(h => h.side === 0).forEach((h, i) => {
      this.chipTexts[i].setText(`${HERO_DEFS[h.kind].name}\n${Math.ceil(h.hp)} HP`).setAlpha(h.alive ? 1 : 0.35);
    });
  }

  // ---------- drawing ----------
  private drawBackground() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x2f6fa8, 0x2f6fa8, 0xf2c78a, 0xf2c78a, 1);
    g.fillRect(0, 0, WORLD_W, GROUND_Y);
    g.fillStyle(0xffffff, 0.35);
    for (const [x, y, r] of [[150, 110, 34], [190, 100, 28], [520, 80, 36], [560, 92, 26], [800, 130, 32]]) g.fillCircle(x, y, r);
    g.fillStyle(0x6c9a5f).fillCircle(240, GROUND_Y + 30, 150).fillCircle(700, GROUND_Y + 40, 200);
    g.fillStyle(0x4a7c3f).fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
    g.fillStyle(0x3b6332).fillRect(0, GROUND_Y, WORLD_W, 8);
    g.fillStyle(0x1b2a41, 0.85).fillRect(0, 484, WORLD_W, 56);
    g.setDepth(-10);
  }

  private draw() {
    const g = this.gfx;
    g.clear();
    const e = 1 - Math.pow(1 - this.introT, 3);
    const offs = [-(1 - e) * 460, (1 - e) * 460];

    const used = new Set<Block>();
    this.state.castles.forEach((_c, i) => this.drawCastle(g, i, offs[i], used));
    for (const [blk, img] of this.blockImgs) if (!used.has(blk)) { img.destroy(); this.blockImgs.delete(blk); }
    for (const h of this.state.heroes) if (h.alive) this.drawHero(g, h, offs[h.side]);

    // selection marker
    if (this.phase === 'aim') {
      const h = this.selectedHero();
      if (h.alive) {
        const p = heroPos(this.state, h);
        g.lineStyle(3, 0xfff7e0, 0.9).strokeCircle(p.x, p.y + (this.heroFall.get(h.id)?.off ?? 0), 17);
      }
    }

    // aim preview
    if (this.phase === 'aim' && this.dragging && this.aim) {
      const h = this.selectedHero();
      const hp = heroPos(this.state, h);
      g.lineStyle(4, 0xfff7e0, 0.7).lineBetween(hp.x, hp.y, this.pointer.x, this.pointer.y);
      const shot: Shot = { heroId: h.id, angle: this.aim.angle, power: this.aim.power };
      const { path } = traceShot(this.state, shot, 140);
      path.forEach((pt, i) => { if (i % 2 === 0) g.fillStyle(0xffffff, 1 - i / path.length * 0.8).fillCircle(pt.x, pt.y, 3); });
      g.lineStyle(3, 0xf3a712, 1).strokeCircle(hp.x, hp.y, 20 + this.aim.power * 16);
    }

    // projectile + trail
    this.trail.forEach((pt, i) => g.fillStyle(0xffe08a, i / this.trail.length * 0.6).fillCircle(pt.x, pt.y, 2 + i / 8));
    if (this.proj && this.projImg) {
      this.projImg.setPosition(this.proj.x, this.proj.y);
      this.projImg.rotation += 0.25 * Math.sign(this.proj.vx || 1);
    } else if (this.projImg) {
      this.projImg.destroy(); this.projImg = null;
    }

    for (const p of this.particles) {
      g.fillStyle(p.color, Math.max(0, p.life / p.max)).fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    this.drawChips(g);
    this.drawProgress(g);
  }

  private drawCastle(g: Phaser.GameObjects.Graphics, i: number, ox: number, used: Set<Block>) {
    const c = this.state.castles[i];
    const top = castleTop();
    const width = CASTLE_COLS * CELL;
    for (let r = 0; r < CASTLE_ROWS; r++) {
      for (let col = 0; col < CASTLE_COLS; col++) {
        const b = c.cells[r][col];
        if (!b) continue;
        used.add(b);
        const ratio = Math.max(0, b.hp / b.maxHp);
        const key = (b.material === 'stone' ? 'stone' : 'crate') + (ratio < 0.5 ? (b.material === 'stone' ? '_cracked' : '_broken') : '');
        let img = this.blockImgs.get(b);
        if (!img) { img = this.add.image(0, 0, key).setDepth(1); this.blockImgs.set(b, img); }
        if (img.texture.key !== key) img.setTexture(key);
        img.setDisplaySize(CELL + 2, CELL + 2);
        img.setPosition(c.x + col * CELL + ox + CELL / 2, top + r * CELL + (this.blockFall.get(b)?.off ?? 0) + CELL / 2);
        img.setTint(ratio < 0.25 ? 0xb8b8b8 : 0xffffff);
      }
    }
    // chassis + wheels
    const cx = c.x + ox;
    g.fillStyle(0x3a3a46).fillRect(cx - 6, top + CASTLE_ROWS * CELL, width + 12, 14);
    const spin = ox / 15;
    [cx + 28, cx + width - 28].forEach((wx, k) => {
      const w = this.wheelImgs[i * 2 + k];
      w.setPosition(wx, GROUND_Y - 14).setRotation(spin);
    });
    // banner pole
    g.lineStyle(3, 0x4a3a2a).lineBetween(cx + width / 2, top - 6, cx + width / 2, top - 34);
    g.fillStyle(i === 0 ? 0x4c8fd6 : 0xe4572e).fillTriangle(cx + width / 2, top - 34, cx + width / 2 + (i === 0 ? 22 : -22), top - 27, cx + width / 2, top - 20);
  }

  private drawHero(g: Phaser.GameObjects.Graphics, h: Hero, ox: number) {
    const p = heroPos(this.state, h);
    const def = HERO_DEFS[h.kind];
    const x = p.x + ox, y = p.y + (this.heroFall.get(h.id)?.off ?? 0);
    g.fillStyle(def.color).fillCircle(x, y, 11);
    g.lineStyle(2, 0xffffff, 0.8).strokeCircle(x, y, 11);
    // face toward enemy
    const dir = h.side === 0 ? 1 : -1;
    g.fillStyle(0xffffff).fillCircle(x + 3 * dir, y - 2, 3);
    g.fillStyle(0x111111).fillCircle(x + 4 * dir, y - 2, 1.5);
    if (h.buff > 1) g.lineStyle(2, 0xf3a712).strokeCircle(x, y, 15);
    // hp bar
    const w = 26, ratio = Math.max(0, h.hp / h.maxHp);
    g.fillStyle(0x000000, 0.6).fillRect(x - w / 2, y - 22, w, 5);
    g.fillStyle(ratio > 0.5 ? 0x58b368 : ratio > 0.25 ? 0xf3a712 : 0xe4572e).fillRect(x - w / 2 + 1, y - 21, (w - 2) * ratio, 3);
  }

  private drawChips(g: Phaser.GameObjects.Graphics) {
    this.state.heroes.filter(h => h.side === 0).forEach((h, i) => {
      const x = 24 + i * 132, y = 487;
      const sel = h.id === this.selected && this.phase === 'aim';
      g.fillStyle(sel ? 0x3a5a86 : 0x2a3f5f).fillRoundedRect(x, y, 124, 36, 6);
      g.lineStyle(2, sel ? 0xf3a712 : 0x44566f).strokeRoundedRect(x, y, 124, 36, 6);
      g.fillStyle(HERO_DEFS[h.kind].color, h.alive ? 1 : 0.3).fillRoundedRect(x + 4, y + 4, 22, 28, 4);
    });
  }

  private drawProgress(g: Phaser.GameObjects.Graphics) {
    // castle integrity bars at the top corners
    const bars: [number, number][] = [[24, 0], [WORLD_W - 24 - 200, 1]];
    for (const [x, side] of bars) {
      const left = countBlocks(this.state.castles[side]) / this.state.initialBlocks[side];
      g.fillStyle(0x000000, 0.5).fillRect(x, 14, 200, 12);
      g.fillStyle(side === 0 ? 0x4c8fd6 : 0xe4572e).fillRect(x + 2, 16, 196 * Math.min(1, left), 8);
    }
  }
}
