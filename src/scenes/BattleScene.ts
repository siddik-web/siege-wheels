import Phaser from 'phaser';
import { Music } from '../music';
import { shotCallout, winStreakBonus } from '../sim/rewards';
import { drawBackdrop, heroKey } from '../art';
import { addButton, addFullscreenButton, addMusicButton, addMuteButton, addPanel, addStat, addText, addTitle, GOLD } from '../ui';
import { BattleHud, HudModel } from '../hud';
import { setupCamera } from '../view';
import { Sfx } from '../audio';
import { armorMul, budgetFor, loadSave, writeSave } from '../save';
import { ALL_KINDS, HERO_DEFS } from '../sim/heroes';
import {
  canShoot, createBattle, heroPos, spawnProjectile, stepProjectile, traceShot, useSupport, castleTop, countBlocks
} from '../sim/battle';
import { chooseAction, Difficulty } from '../sim/ai';
import { CampaignLevel, CHAPTERS, LEVELS, playerShots, STAR_REWARD, starsFor } from '../sim/campaign';
import { addBattle, chapterBonuses, newAchievements, rankFor, rankTitle, RANK_COINS, xpForBattle } from '../sim/progress';
import {
  Block, BattleState, CHARGE_FULL, CASTLE_COLS, CASTLE_ROWS, CELL, GROUND_Y, Hero, HeroKind, ImpactEvent, Projectile, Shot,
  WORLD_H, WORLD_W
} from '../sim/types';

type Phase = 'intro' | 'aim' | 'flying' | 'enemyWait' | 'paused' | 'over';

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number; grav: number }

const PULL_MAX = 150;
const PULL_DEAD = 22;
const GUIDE_LONG = 40; // trajectory preview points while learning
const GUIDE_SHORT = 22;
const QUICK_WIND = 60;
const QUICK_BARRELS = 2;
const HUD_Y = 474; // top of the bottom command bar (the DOM HUD in hud.ts draws it)
const ROLES: Record<HeroKind, string> = { cannoneer: 'BLAST', bomber: 'BOMB', driller: 'PIERCE', medic: 'HEAL', rallier: 'BUFF' };
const PORTRAITS = new Map<HeroKind, string>();
const HERO_SIZE = 31;
const SLOWMO_SECONDS = 0.9;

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
  private hudUi!: BattleHud;
  private heroImgs = new Map<number, Phaser.GameObjects.Image>();
  private overGfx!: Phaser.GameObjects.Graphics;
  private aimText!: Phaser.GameObjects.Text;
  private shot: { alive: number; blocks: number; health: number } | null = null; // enemy before the player's shot
  private combo = 0;
  private skillCoins = 0;
  private koTotal = 0;
  private bestCombo = 0;
  private supersUsed = 0;
  private slowT = 0;
  private difficulty: Difficulty = 'easy';
  private aiSeed = 1;
  private snap: { blocks: Map<Block, { ci: number; col: number; row: number }>; heroRows: Map<number, number>; heroHp: Map<number, number>; alive: Set<number> } | null = null;
  private levelIndex = -1; // -1 = quick battle
  private level: CampaignLevel | null = null;
  private superArmed = false;
  private pausedFrom: Phase = 'aim';
  private blockFall = new Map<Block, { off: number; v: number; ci: number; col: number; row: number }>();
  private heroFall = new Map<number, { off: number; v: number }>();
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private blockImgs = new Map<Block, Phaser.GameObjects.Image>();
  private wheelImgs: Phaser.GameObjects.Image[] = [];
  private projImg: Phaser.GameObjects.Image | null = null;
  private lastDust = 0;
  private challenge!: { id: 'swift' | 'guardian' | 'demolition'; title: string; description: string; reward: number };

  constructor() { super('Battle'); }

  init(data: { level?: number }) {
    this.levelIndex = data.level ?? -1;
    this.level = LEVELS[this.levelIndex] ?? null;
  }

  create() {
    this.superArmed = false;
    this.particles = [];
    this.blockFall = new Map();
    this.heroFall = new Map();
    this.snap = null;
    this.overlay = [];
    this.blockImgs = new Map();
    this.wheelImgs = [];
    this.projImg = null;
    this.lastDust = 0;
    this.heroImgs = new Map();
    this.shot = null;
    this.combo = 0;
    this.skillCoins = 0;
    this.koTotal = 0;
    this.bestCombo = 0;
    this.supersUsed = 0;
    this.slowT = 0;
    this.tweens.timeScale = 1;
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
    const lv = this.level;
    if (lv) this.difficulty = lv.difficulty;
    const enemy = lv
      ? lv.crew.map(kind => ({ kind, level: lv.enemyLevel }))
      : enemyKinds.map(kind => ({ kind, level: avg }));
    this.state = createBattle(seed, [save.crew.map(kind => ({ kind, level: save.levels[kind] })), enemy], save.layout, {
      armor: armorMul(save), budget: budgetFor(save),
      windMax: lv ? lv.wind : QUICK_WIND, barrels: lv ? lv.barrels : QUICK_BARRELS,
      enemyLayout: lv?.layout, enemyArmor: lv?.armor
    });
    this.selected = this.state.heroes.find(h => h.side === 0 && !HERO_DEFS[h.kind].support)?.id ?? 0;
    this.phase = 'intro';

    setupCamera(this);
    Music.play('battle');
    drawBackdrop(this);
    this.gfx = this.add.graphics().setDepth(2);
    for (let i = 0; i < 4; i++) this.wheelImgs.push(this.add.image(0, 0, 'wheel').setDisplaySize(30, 31).setDepth(3));
    for (const h of this.state.heroes) {
      this.heroImgs.set(h.id, this.add.image(0, 0, heroKey(h.kind)).setDisplaySize(HERO_SIZE, HERO_SIZE).setFlipX(h.side === 1).setDepth(2.5));
    }
    this.overGfx = this.add.graphics().setDepth(2.8);

    this.aimText = addText(this, 0, 0, '', 14, '#fff', true).setStroke('#16233b', 5).setDepth(6);

    // DOM HUD (see hud.ts / hud.css): status bar on top, crew + super on the bottom
    const mine = this.state.heroes.filter(h => h.side === 0);
    this.hudUi = new BattleHud({
      select: i => { const h = mine[i]; if (h) this.select(h); },
      use: () => this.useAbility(),
      toggleSuper: () => { this.superArmed = !this.superArmed; },
      pause: () => this.pause()
    }, mine.map(h => ({
      name: HERO_DEFS[h.kind].name, role: ROLES[h.kind], portrait: this.portrait(h.kind),
      color: '#' + HERO_DEFS[h.kind].color.toString(16).padStart(6, '0')
    })));
    if (this.level) this.hudUi.showObjective(`SIEGE ${this.levelIndex + 1}`, this.level.name, `Win \u00b7 keep 2 alive \u00b7 within ${this.level.par} shots`);
    else this.hudUi.showObjective('TODAY\u2019S MISSION', this.challenge.title, this.challenge.description);

    const keys = this.input.keyboard;
    keys?.on('keydown-ESC', () => { if (this.phase === 'paused') this.resume(); else this.pause(); });
    ['ONE', 'TWO', 'THREE'].forEach((name, i) => keys?.on(`keydown-${name}`, () => this.select(this.state.heroes.filter(h => h.side === 0)[i])));

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.events.once('shutdown', () => {
      keys?.removeAllListeners();
      this.hudUi.destroy();
      this.input.off('pointerdown', this.onDown, this);
      this.input.off('pointermove', this.onMove, this);
      this.input.off('pointerup', this.onUp, this);
      this.input.off('pointerupoutside', this.onUp, this);
    });
  }

  // ---------- input ----------
  private selectedHero(): Hero {
    return this.state.heroes.find(h => h.id === this.selected)!;
  }

  private select(h: Hero) {
    if (this.phase === 'aim' && h.alive) this.selected = h.id;
  }

  private onDown(p: Phaser.Input.Pointer) {
    if (this.phase !== 'aim') return;
    if (p.worldY > HUD_Y) return; // command bar
    const h = this.selectedHero();
    if (!canShoot(this.state, h)) return;
    this.dragging = true;
    this.updateAim(p);
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (this.dragging) this.updateAim(p);
  }

  private onUp() {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.phase === 'aim' && this.aim) this.fire({ heroId: this.selected, angle: this.aim.angle, power: this.aim.power, super: this.superArmed });
    this.aim = null;
  }

  private updateAim(p: Phaser.Input.Pointer) {
    const h = this.selectedHero();
    const hp = heroPos(this.state, h);
    this.pointer = { x: p.worldX, y: p.worldY };
    const fwd = hp.x - p.worldX; // pull back = away from enemy
    const up = p.worldY - hp.y; // pull down = shoot up
    const rawDist = Math.hypot(fwd, up);
    // inside the dead zone = cancel zone: releasing there fires nothing
    if (rawDist < PULL_DEAD) { this.aim = null; this.pointer = { x: hp.x, y: hp.y }; return; }
    // keep the aim when the finger drifts past straight-down instead of dropping it
    const angle = Phaser.Math.Clamp(Math.atan2(up, Math.max(fwd, 0)), 0.08, 1.5);
    const dist = Math.min(rawDist, PULL_MAX);
    // eased power so small pulls give fine control; dead zone is excluded from the range
    const t = (dist - PULL_DEAD) / (PULL_MAX - PULL_DEAD);
    const power = Math.min(1, Math.pow(t, 0.85));
    // pull handle is clamped to the max radius so the drawn line matches the shot
    this.pointer = { x: p.worldX, y: p.worldY };
    if (rawDist > PULL_MAX) {
      const k = PULL_MAX / rawDist;
      this.pointer = { x: hp.x + (p.worldX - hp.x) * k, y: hp.y + (p.worldY - hp.y) * k };
    }
    this.aim = { angle, power };
  }

  private useAbility() {
    if (this.phase !== 'aim') return;
    const h = this.selectedHero();
    if (!h.alive || !HERO_DEFS[h.kind].support) return;
    this.snapshotBlocks();
    const events = useSupport(this.state, h.id);
    this.spawnImpacts(events);
    this.afterAction();
  }

  // ---------- pause ----------
  private pause() {
    if (this.phase === 'paused' || this.phase === 'over') return;
    this.pausedFrom = this.phase;
    this.phase = 'paused';
    this.hudUi.setMode('paused');
    this.dragging = false;
    this.aim = null;
    this.tweens.pauseAll();
    const forfeit = !this.level && this.state.turnCount > 0;
    const dim = this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x000000, 0.65).setInteractive();
    const card = addPanel(this, WORLD_W / 2, 276, 380, 320, { radius: 22 });
    const title = addTitle(this, WORLD_W / 2, 160, 'PAUSED', 44);
    const resume = addButton(this, WORLD_W / 2, 232, 280, 54, 'RESUME', () => this.resume(), 0x58b368);
    const quit = addButton(this, WORLD_W / 2, this.sys.game.device.fullscreen.available ? 408 : 356, 280, 46, forfeit ? 'FORFEIT  (-15)' : 'QUIT', () => {
      if (forfeit) {
        const s = loadSave();
        s.winStreak = 0;
        s.trophies = Math.max(0, s.trophies - 15);
        writeSave(s);
      }
      this.scene.start(this.level ? 'Campaign' : 'Menu');
    }, 0x44566f);
    const sound = addMuteButton(this, WORLD_W / 2 - 72, 296, 136, 46);
    const music = addMusicButton(this, WORLD_W / 2 + 72, 296, 136, 46);
    const full = addFullscreenButton(this, WORLD_W / 2, 356, 280, 40);
    this.overlay = [dim, card, title, resume.container, sound.container, music.container, quit.container, ...(full ? [full.container] : [])];
    this.overlay.forEach((o, i) => (o as Phaser.GameObjects.Container).setDepth(i === 0 ? 100 : 101));
  }

  private resume() {
    this.overlay.forEach(o => o.destroy());
    this.overlay = [];
    this.tweens.resumeAll();
    this.phase = this.pausedFrom;
    this.hudUi.setMode('play');
  }

  // ---------- turn flow ----------
  private enemyTally() {
    const crew = this.state.heroes.filter(h => h.side === 1);
    const walls = this.state.castles[1].cells.flat().reduce((n, b) => n + (b?.hp ?? 0), 0);
    return { alive: crew.filter(h => h.alive).length, blocks: countBlocks(this.state.castles[1]), health: walls + crew.reduce((n, h) => n + h.hp, 0) };
  }

  /** Praise and pay for the player's shot once it has fully resolved. */
  private scoreShot() {
    if (!this.shot) return;
    const before = this.shot, after = this.enemyTally();
    this.shot = null;
    this.combo = after.health < before.health ? this.combo + 1 : 0;
    const kos = before.alive - after.alive;
    this.koTotal += kos;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const call = shotCallout({ kos, blocks: before.blocks - after.blocks, combo: this.combo });
    if (!call) return;
    this.skillCoins += call.bonus;
    Sfx.cheer(kos + Math.min(2, this.combo - 1));
    const t = addTitle(this, WORLD_W / 2, 182, call.text, 40, GOLD).setDepth(7);
    const sub = addText(this, WORLD_W / 2, 220, `+${call.bonus} coins`, 18, '#fff', true).setStroke('#16233b', 5).setDepth(7);
    this.tweens.add({ targets: t, scale: { from: 0.3, to: 1 }, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: [t, sub], alpha: 0, y: '-=26', delay: 1000, duration: 400, onComplete: () => { t.destroy(); sub.destroy(); } });
  }

  private fire(shot: Shot) {
    const mine = this.state.heroes.find(h => h.id === shot.heroId)?.side === 0;
    const before = mine ? this.enemyTally() : null;
    const p = spawnProjectile(this.state, shot);
    if (!p) return;
    this.shot = before;
    if (mine) this.hudUi.completeFirstShot();
    this.proj = p;
    this.trail = [];
    const kind = this.state.heroes.find(h => h.id === shot.heroId)!.kind;
    this.projImg?.destroy();
    this.projImg = kind === 'bomber'
      ? this.add.image(p.x, p.y, 'barrel').setDisplaySize(21, 26)
      : this.add.image(p.x, p.y, 'cannonball').setDisplaySize(15, 15);
    this.projImg.setDepth(3);
    if (p.super) {
      if (mine) this.supersUsed++;
      this.projImg.setScale(this.projImg.scaleX * 1.6, this.projImg.scaleY * 1.6).setTint(0xffd36a);
      this.superArmed = false;
    }
    Sfx.fire();
    this.snapshotBlocks();
    this.phase = 'flying';
  }

  private afterAction() {
    const knockedOut = this.snap && this.state.heroes.some(h => !h.alive && this.snap!.alive.has(h.id));
    this.diffDebris();
    this.scoreShot();
    if (knockedOut) {
      this.slowT = SLOWMO_SECONDS;
      this.cameras.main.flash(180, 255, 240, 200);
    }
    if (this.state.winner !== null) { this.endBattle(); return; }
    if (this.state.turn === 1) { this.phase = 'enemyWait'; this.wait = knockedOut ? 1700 : 1100; }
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
    this.hudUi.setMode('over');
    const won = this.state.winner === 0;
    const save = loadSave();
    const enemyBlocksDestroyed = this.state.initialBlocks[1] - countBlocks(this.state.castles[1]);
    const survivors = this.state.heroes.filter(h => h.side === 0 && h.alive).length;
    let trophyDelta = 0;
    let coins = won ? 60 : 20;
    let note: string;
    let good = false;
    let stars = 0;
    let oldBest = 0;
    if (this.level) {
      stars = starsFor(won, survivors, this.state.turnCount, this.level.par);
      const best = save.stars[this.levelIndex] ?? 0;
      oldBest = best;
      const bonus = Math.max(0, stars - best) * STAR_REWARD;
      if (stars > best) save.stars[this.levelIndex] = stars;
      coins += bonus;
      good = bonus > 0;
      note = !won ? 'WIN TO UNLOCK THE NEXT SIEGE'
        : bonus ? `NEW STARS  +${bonus} COINS` : `Stars: win, keep 2 heroes alive, win within ${this.level.par} shots`;
    } else {
      trophyDelta = won ? 30 : -15;
      good = won && (
        (this.challenge.id === 'swift' && this.state.turnCount <= 8) ||
        (this.challenge.id === 'guardian' && survivors >= 2) ||
        (this.challenge.id === 'demolition' && enemyBlocksDestroyed >= 12)
      );
      if (good) coins += this.challenge.reward;
      note = good ? `CHALLENGE COMPLETE  +${this.challenge.reward} COINS` : won ? 'CHALLENGE NOT COMPLETED' : 'TRY THE CHALLENGE NEXT TIME';
    }
    save.winStreak = won ? save.winStreak + 1 : 0;
    const streakCoins = won ? winStreakBonus(save.winStreak) : 0;
    coins += streakCoins + this.skillCoins;
    save.trophies = Math.max(0, save.trophies + trophyDelta);

    // progression: xp, stats, chapter rewards and achievements
    const newStars = this.level ? Math.max(0, stars - (oldBest)) : 0;
    const summary = { won, stars: newStars, kos: this.koTotal, blocks: enemyBlocksDestroyed, bestCombo: this.bestCombo, supers: this.supersUsed };
    const oldRank = rankFor(save.xp);
    const xp = xpForBattle(summary);
    save.xp += xp;
    save.stats = addBattle(save.stats, save.winStreak, summary);
    const rankCoins = (rankFor(save.xp) - oldRank) * RANK_COINS;
    const bonuses = chapterBonuses(save.stars, CHAPTERS, save.claims);
    save.claims.push(...bonuses.map(b => b.id));
    const bonusCoins = bonuses.reduce((n, b) => n + b.coins, 0);
    const earned = newAchievements(save.achievements, {
      stats: save.stats, stars: save.stars, levelsTotal: LEVELS.length,
      maxHeroLevel: Math.max(...Object.values(save.levels))
    });
    save.achievements.push(...earned.map(a => a.id));
    const prizeCoins = earned.reduce((n, a) => n + a.coins, 0);
    coins += rankCoins + bonusCoins + prizeCoins;
    save.coins += coins;
    writeSave(save);
    const extras = [
      `XP +${xp}`,
      this.skillCoins ? `Skill shots +${this.skillCoins}` : '',
      streakCoins ? `Win streak x${save.winStreak} +${streakCoins}` : ''
    ].filter(Boolean).join('     ');
    const banners = [
      ...(rankFor(save.xp) > oldRank ? [`RANK UP!  ${rankTitle(rankFor(save.xp)).toUpperCase()}  +${rankCoins}`] : []),
      ...bonuses.map(b => `${b.label}  +${b.coins}`),
      ...earned.map(a => `ACHIEVEMENT: ${a.name.toUpperCase()}  +${a.coins}`)
    ];

    Music.stop();
    this.tweens.timeScale = 1;
    this.slowT = 0;
    if (won) Sfx.win(); else Sfx.lose();
    const dim = this.add.rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0x0b1426, 0.7);
    const card = addPanel(this, WORLD_W / 2, 296, 620, 400, { radius: 24 });
    const emblem = this.add.image(WORLD_W / 2, 78, won ? 'medal' : 'stone_cracked').setDisplaySize(won ? 108 : 96, won ? 106 : 90);
    const title = addTitle(this, WORLD_W / 2, 180, won ? 'VICTORY!' : 'DEFEAT', 66, won ? GOLD : '#ff7b5c');
    const reward = this.level
      ? addText(this, WORLD_W / 2 - 110, 252, '\u2605'.repeat(stars) + '\u2606'.repeat(3 - stars), 40, '#f3a712', true)
      : addStat(this, WORLD_W / 2 - 110, 252, 'medal', `${trophyDelta >= 0 ? '+' : ''}${trophyDelta}`, '#fff', 28, 36);
    const coinStat = addStat(this, WORLD_W / 2 + 110, 252, 'coins', `+${coins}`, '#fff', 28, 36);
    const result = addText(this, WORLD_W / 2, 302, note, 18, good ? '#7be495' : '#ffe08a', true);
    const detail = addText(this, WORLD_W / 2, 326, extras, 14, '#cdd9f0', true);
    this.countUp(coinStat.list[1] as Phaser.GameObjects.Text, coins);
    const next = this.level && won && this.levelIndex + 1 < LEVELS.length;
    const again = addButton(this, WORLD_W / 2 - 130, 370, 220, 54, next ? 'NEXT SIEGE' : 'REMATCH',
      () => this.scene.restart({ level: next ? this.levelIndex + 1 : this.levelIndex }), 0xe4572e);
    const crew = addButton(this, WORLD_W / 2 + 130, 370, 220, 54, this.level ? 'MAP' : 'CREW',
      () => this.scene.start(this.level ? 'Campaign' : 'Crew'), 0x4c8fd6);
    const menu = addButton(this, WORLD_W / 2, 448, 220, 44, 'MENU', () => this.scene.start('Menu'), 0x44566f);
    [dim, card, emblem, title, reward, coinStat, result, detail, again.container, crew.container, menu.container]
      .forEach((o, i) => { o.setDepth(i === 0 ? 100 : 101); this.overlay.push(o); });
    emblem.setDepth(102);
    this.showBanners(banners);
    this.tweens.add({ targets: emblem, scale: { from: 0, to: emblem.scale }, duration: 450, ease: 'Back.easeOut' });
  }

  /** Slide achievement / rank-up banners in one after another. */
  private showBanners(lines: string[]) {
    lines.forEach((line, i) => {
      const y = 28 + i * 40;
      const bg = addPanel(this, WORLD_W / 2, y, 460, 34, { fill: 0x7a4a12, border: 0xffe27a, radius: 17 });
      const t = addText(this, WORLD_W / 2, y, line, 16, '#fff', true);
      const parts = [bg, t];
      parts.forEach(o => { o.setDepth(120).setAlpha(0); this.overlay.push(o); });
      this.tweens.add({
        targets: parts, alpha: 1, delay: 1100 + i * 600, duration: 250,
        onStart: () => Sfx.cheer(2)
      });
    });
  }

  private countUp(label: Phaser.GameObjects.Text, total: number) {
    let shown = -1;
    label.setText('+0');
    this.tweens.addCounter({
      from: 0, to: total, duration: 900, delay: 350, ease: 'Quad.easeOut',
      onUpdate: tween => {
        const v = Math.round(tween.getValue() ?? 0);
        if (Math.floor(v / 12) !== Math.floor(shown / 12)) Sfx.coin();
        shown = v;
        label.setText(`+${v}`);
      },
      onComplete: () => label.setText(`+${total}`)
    });
  }

  // ---------- effects ----------
  private snapshotBlocks() {
    const blocks = new Map<Block, { ci: number; col: number; row: number }>();
    this.state.castles.forEach((c, ci) => c.cells.forEach((r, row) => r.forEach((b, col) => { if (b) blocks.set(b, { ci, col, row }); })));
    this.snap = {
      blocks,
      heroRows: new Map(this.state.heroes.map(h => [h.id, h.row])),
      heroHp: new Map(this.state.heroes.map(h => [h.id, h.hp])),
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
        this.burst(c.x + old.col * CELL + CELL / 2, castleTop() + old.row * CELL + CELL / 2, 5, blk.material === 'stone' ? 0x8d90a6 : blk.material === 'tnt' ? 0xe4572e : 0xb4793c, 140);
      } else if (cur.row > old.row) {
        this.blockFall.set(blk, { off: -(cur.row - old.row) * CELL, v: 0, ci: cur.ci, col: cur.col, row: cur.row });
      }
    }
    for (const h of this.state.heroes) {
      const old = snap.heroRows.get(h.id);
      if (old === undefined) continue;
      const delta = Math.round(h.hp - snap.heroHp.get(h.id)!);
      const at = heroPos(this.state, h);
      if (delta !== 0) this.floatText({ x: at.x, y: at.y - (h.id % 2) * 20 }, delta > 0 ? `+${delta}` : snap.alive.has(h.id) && !h.alive ? 'K.O.!' : `${delta}`, delta > 0 ? '#7be495' : '#ff8a7a');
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

  private floatText(at: { x: number; y: number }, text: string, color: string) {
    const t = addText(this, at.x, at.y - 30, text, 20, color, true).setStroke('#1b2a41', 5).setDepth(5);
    this.tweens.add({ targets: t, y: at.y - 74, alpha: 0, duration: 1100, ease: 'Quad.easeIn', onComplete: () => t.destroy() });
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
    if (this.phase === 'paused') return;
    let dt = Math.min(delta, 33) / 1000;
    if (this.slowT > 0) { this.slowT -= dt; dt *= 0.3; }
    this.tweens.timeScale = this.slowT > 0 ? 0.45 : 1;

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

  /** Portrait for the DOM HUD, taken from the generated hero texture. */
  private portrait(kind: HeroKind) {
    let url = PORTRAITS.get(kind);
    if (!url) {
      url = (this.textures.get(heroKey(kind)).getSourceImage() as HTMLCanvasElement).toDataURL();
      PORTRAITS.set(kind, url);
    }
    return url;
  }

  private updateUi() {
    const myTurn = this.phase === 'aim' || (this.phase === 'flying' && this.state.turn === 0);
    const label = this.phase === 'over' ? 'BATTLE OVER' : this.phase === 'intro' ? 'GET READY' : myTurn ? 'YOUR TURN' : 'ENEMY TURN';
    const sel = this.selectedHero();
    const support = HERO_DEFS[sel.kind].support;
    const shooting = canShoot(this.state, sel);
    const aiming = this.phase === 'aim';
    const alive = this.state.heroes.filter(h => h.side === 0 && h.alive).length;
    const turns = this.state.turnCount;

    let progress: string, info: string;
    if (this.level) {
      progress = `SHOTS ${playerShots(turns)}/${this.level.par}`;
      info = `SIEGE ${this.levelIndex + 1} ${this.level.name}: win, keep 2 heroes alive (${alive}), win within ${this.level.par} shots`;
    } else {
      const destroyed = this.state.initialBlocks[1] - countBlocks(this.state.castles[1]);
      progress = this.challenge.id === 'swift' ? `${turns}/8 TURNS` : this.challenge.id === 'guardian' ? `${alive}/3 ALIVE` : `${destroyed}/12 BLOCKS`;
      info = `${this.challenge.title}: ${this.challenge.description}`;
    }

    const charge = this.state.charge[0];
    const ready = charge >= CHARGE_FULL && aiming && shooting;
    if (charge < CHARGE_FULL) this.superArmed = false;

    const model: HudModel = {
      turn: { label, mine: myTurn || this.phase === 'intro', progress },
      wind: this.state.wind,
      castles: [0, 1].map(side => {
        const left = countBlocks(this.state.castles[side]), total = this.state.initialBlocks[side];
        return { frac: Math.min(1, left / total), left, total };
      }) as HudModel['castles'],
      crew: this.state.heroes.filter(h => h.side === 0).map(h => ({
        name: HERO_DEFS[h.kind].name, role: ROLES[h.kind], color: '', portrait: '',
        hp: h.hp, maxHp: h.maxHp, alive: h.alive, active: h.id === this.selected && aiming, selectable: aiming
      })),
      charge,
      superState: charge < CHARGE_FULL ? 'charging' : this.superArmed ? 'armed' : 'ready',
      superEnabled: ready,
      useVisible: aiming && !!support && sel.alive,
      hint: !aiming ? null
        : !support ? { text: 'Drag to aim \u00b7 Release to fire', progressive: true }
        : shooting ? { text: `${HERO_DEFS[sel.kind].name}: last stand! Use the ability or aim and fire`, progressive: false }
        : { text: `${HERO_DEFS[sel.kind].name}: tap USE ABILITY`, progressive: false },
      info
    };
    this.hudUi.update(model);
  }

  // ---------- drawing ----------
  private draw() {
    const g = this.gfx;
    g.clear();
    const e = 1 - Math.pow(1 - this.introT, 3);
    const offs = [-(1 - e) * 460, (1 - e) * 460];

    const used = new Set<Block>();
    this.state.castles.forEach((_c, i) => this.drawCastle(g, i, offs[i], used));
    for (const [blk, img] of this.blockImgs) if (!used.has(blk)) { img.destroy(); this.blockImgs.delete(blk); }
    this.overGfx.clear();
    for (const h of this.state.heroes) this.drawHero(h, offs[h.side]);

    // selection marker
    if (this.phase === 'aim') {
      const h = this.selectedHero();
      if (h.alive) {
        const p = heroPos(this.state, h);
        const pulse = Math.sin(this.time.now / 180) * 1.5;
        this.overGfx.lineStyle(2.5, 0xffe27a, 1).strokeCircle(p.x, p.y + (this.heroFall.get(h.id)?.off ?? 0), 18 + pulse);
        if (!this.dragging && this.state.turnCount === 0 && this.levelIndex <= 0 && canShoot(this.state, h)) this.drawPullHint(p);
      }
    }

    // aim preview
    let readout = '';
    if (this.phase === 'aim' && this.dragging && this.aim) {
      const h = this.selectedHero();
      const hp = heroPos(this.state, h);
      const o = this.overGfx;
      o.lineStyle(4, 0xfff7e0, 0.7).lineBetween(hp.x, hp.y, this.pointer.x, this.pointer.y);
      o.fillStyle(0xfff7e0, 0.9).fillCircle(this.pointer.x, this.pointer.y, 7);
      const shot: Shot = { heroId: h.id, angle: this.aim.angle, power: this.aim.power, super: this.superArmed };
      const guide = this.level && this.levelIndex < 3 ? GUIDE_LONG : GUIDE_SHORT;
      const path = traceShot(this.state, shot, 140).path.slice(0, guide);
      path.forEach((pt, i) => {
        if (i % 2) return;
        const a = 1 - i / path.length * 0.75;
        o.fillStyle(0x16233b, a * 0.6).fillCircle(pt.x, pt.y, 4.5);
        o.fillStyle(this.superArmed ? 0xffd36a : 0xffffff, a).fillCircle(pt.x, pt.y, 3);
      });
      const power = this.aim.power;
      o.lineStyle(4, power > 0.8 ? 0xff6a45 : 0xffc53d, 1).beginPath().arc(hp.x, hp.y, 25, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2).strokePath();
      readout = `${Math.round(Phaser.Math.RadToDeg(this.aim.angle))}\u00b0   ${Math.round(power * 100)}%`;
      this.aimText.setPosition(hp.x, hp.y - 46);
    }
    this.aimText.setText(readout);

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

  }

  /** Looping "drag backwards" gesture for the very first shot. */
  private drawPullHint(from: { x: number; y: number }) {
    const t = (this.time.now % 1400) / 1400;
    const k = Math.min(1, t * 1.4);
    const x = from.x - 70 * k, y = from.y + 56 * k;
    const a = t > 0.85 ? (1 - t) / 0.15 : 1;
    this.overGfx.lineStyle(3, 0xffffff, 0.5 * a).lineBetween(from.x, from.y, x, y);
    this.overGfx.fillStyle(0xffffff, 0.85 * a).fillCircle(x, y, 9);
    this.overGfx.lineStyle(2, 0x16233b, 0.8 * a).strokeCircle(x, y, 9);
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
        const key = b.material === 'tnt' ? 'barrel'
          : (b.material === 'stone' ? 'stone' : 'crate') + (ratio < 0.5 ? (b.material === 'stone' ? '_cracked' : '_broken') : '');
        let img = this.blockImgs.get(b);
        if (!img) { img = this.add.image(0, 0, key).setDepth(1); this.blockImgs.set(b, img); }
        if (img.texture.key !== key) img.setTexture(key);
        img.setDisplaySize(CELL + 2, CELL + 2);
        img.setPosition(c.x + col * CELL + ox + CELL / 2, top + r * CELL + (this.blockFall.get(b)?.off ?? 0) + CELL / 2);
        img.setTint(b.material === 'tnt' ? 0xff9a7a : ratio < 0.25 ? 0xb8b8b8 : 0xffffff);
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

  private drawHero(h: Hero, ox: number) {
    const img = this.heroImgs.get(h.id)!.setVisible(h.alive);
    if (!h.alive) return;
    const p = heroPos(this.state, h);
    const x = p.x + ox, y = p.y + (this.heroFall.get(h.id)?.off ?? 0);
    const bob = Math.sin(this.time.now / 320 + h.id) * 0.8;
    img.setPosition(x, y - 2 + bob);
    const g = this.overGfx;
    if (h.buff > 1) g.lineStyle(2.5, 0xffc53d).strokeCircle(x, y, 16);
    const w = 28, ratio = Math.max(0, h.hp / h.maxHp);
    g.fillStyle(0x0b1426, 0.85).fillRoundedRect(x - w / 2, y - 26, w, 6, 3);
    g.fillStyle(ratio > 0.5 ? 0x62d070 : ratio > 0.25 ? 0xffc53d : 0xff6a45).fillRoundedRect(x - w / 2 + 1, y - 25, Math.max(4, (w - 2) * ratio), 4, 2);
  }
}
