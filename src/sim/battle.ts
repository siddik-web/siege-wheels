import {
  BattleState, Block, Castle, CASTLE_COLS, CASTLE_ROWS, CELL, GRAVITY, GROUND_Y, Hero, HeroKind,
  CHARGE_FULL, HeroDef, ImpactEvent, MAX_SPAN, MAX_SPEED, Material, Projectile, Shot, Side, WORLD_W
} from './types';
import { HERO_DEFS, levelMul } from './heroes';
import { LAYOUTS, validateLayout } from './layouts';

export function mulberry32(a: number): () => number {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CrewSpec { kind: HeroKind; level: number }

const BLOCK_HP: Record<Material, number> = { stone: 90, wood: 45, tnt: 20 };
const TNT_RADIUS = 48;
const TNT_DAMAGE = 40;
const SUPER_DAMAGE = 1.5;
const SUPER_RADIUS = 1.35;
const LAST_STAND = { damage: 20, radius: 26, pierce: 0, gravityMul: 1 };

function makeBlock(m: Material, hpMul = 1): Block {
  const hp = Math.round(BLOCK_HP[m] * hpMul);
  return { material: m, hp, maxHp: hp };
}

export function castleX(side: Side): number {
  return side === 0 ? 70 : WORLD_W - 70 - CASTLE_COLS * CELL;
}

function buildCastle(side: Side, layout: string[], hpMul = 1): { castle: Castle; slots: { col: number; row: number }[] } {
  const cells: (Block | null)[][] = [];
  const slots: { col: number; row: number }[] = [];
  for (let r = 0; r < CASTLE_ROWS; r++) {
    const row: (Block | null)[] = [];
    for (let c = 0; c < CASTLE_COLS; c++) {
      // mirror for side 1 so castles face each other
      const ch = layout[r][side === 0 ? c : CASTLE_COLS - 1 - c];
      if (ch === '#') row.push(makeBlock('stone', hpMul));
      else if (ch === 'w') row.push(makeBlock('wood', hpMul));
      else { row.push(null); if (ch === 'H') slots.push({ col: c, row: r }); }
    }
    cells.push(row);
  }
  return { castle: { side, x: castleX(side), cells }, slots };
}

export function countBlocks(c: Castle): number {
  let n = 0;
  for (const r of c.cells) for (const b of r) if (b) n++;
  return n;
}

export interface BattleOptions {
  armor?: number;
  budget?: number;
  windMax?: number;
  barrels?: number; // powder kegs swapped into the enemy castle
  enemyLayout?: string[];
  enemyArmor?: number;
}

export function createBattle(seed: number, crews: [CrewSpec[], CrewSpec[]], playerLayout?: string[], opts: BattleOptions = {}): BattleState {
  const rng = mulberry32(seed);
  const preset = LAYOUTS[Math.floor(rng() * LAYOUTS.length)];
  const enemyLayout = opts.enemyLayout ?? preset;
  const useMine = !!playerLayout && validateLayout(playerLayout, crews[0].length, opts.budget).ok;
  const heroes: Hero[] = [];
  const castles: Castle[] = [] as unknown as Castle[];
  let id = 0;
  for (const side of [0, 1] as Side[]) {
    const { castle, slots } = buildCastle(side, side === 0 && useMine ? playerLayout! : enemyLayout, (side === 0 ? opts.armor : opts.enemyArmor) ?? 1);
    castles.push(castle);
    crews[side].forEach((spec, i) => {
      const slot = slots[i % slots.length];
      const def = HERO_DEFS[spec.kind];
      const hp = Math.round(def.hp * levelMul(spec.level));
      heroes.push({ id: id++, kind: spec.kind, side, col: slot.col, row: slot.row, hp, maxHp: hp, level: spec.level, buff: 1, alive: true });
    });
  }
  const c = castles as [Castle, Castle];
  const wood: [number, number][] = [];
  c[1].cells.forEach((r, row) => r.forEach((b, col) => { if (b?.material === 'wood') wood.push([row, col]); }));
  for (let n = 0; n < (opts.barrels ?? 0) && wood.length; n++) {
    const [row, col] = wood.splice(Math.floor(rng() * wood.length), 1)[0];
    c[1].cells[row][col] = makeBlock('tnt');
  }
  const state: BattleState = {
    seed, castles: c, heroes, turn: 0, turnCount: 0, winner: null,
    initialBlocks: [countBlocks(c[0]), countBlocks(c[1])], rngState: seed,
    wind: 0, windMax: opts.windMax ?? 0, charge: [0, 0]
  };
  rollWind(state);
  return state;
}

function rollWind(state: BattleState) {
  state.rngState = (state.rngState + 0x6d2b79f5) | 0;
  state.wind = Math.round((mulberry32(state.rngState)() * 2 - 1) * state.windMax);
}

/** Support heroes only fire once no regular shooter is left, so a battle can always end. */
export function canShoot(state: BattleState, hero: Hero): boolean {
  if (!hero.alive) return false;
  if (!HERO_DEFS[hero.kind].support) return true;
  return !state.heroes.some(h => h.alive && h.side === hero.side && !HERO_DEFS[h.kind].support);
}

function shotDef(hero: Hero, isSuper: boolean): HeroDef {
  const base = HERO_DEFS[hero.kind];
  const def = base.support ? { ...base, ...LAST_STAND } : base;
  return isSuper ? { ...def, damage: def.damage * SUPER_DAMAGE, radius: def.radius * SUPER_RADIUS } : def;
}

export function heroPos(state: BattleState, h: Hero): { x: number; y: number } {
  const c = state.castles[h.side];
  return { x: c.x + h.col * CELL + CELL / 2, y: castleTop() + h.row * CELL + CELL / 2 };
}

export function castleTop(): number {
  return GROUND_Y - 14 - CASTLE_ROWS * CELL; // 14px for chassis/wheels
}

export function cellRect(c: Castle, col: number, row: number) {
  return { x: c.x + col * CELL, y: castleTop() + row * CELL, w: CELL, h: CELL };
}

export function launchVelocity(side: Side, angle: number, power: number, speedMul = 1) {
  const speed = (0.3 + 0.7 * Math.max(0, Math.min(1, power))) * MAX_SPEED * speedMul;
  const dir = side === 0 ? 1 : -1;
  return { vx: Math.cos(angle) * speed * dir, vy: -Math.sin(angle) * speed };
}

export interface StepResult {
  done: boolean;
  impacts: ImpactEvent[];
}

function blockAt(state: BattleState, x: number, y: number, ignoreSide: Side, bored: string[]): { castle: Castle; col: number; row: number } | null {
  for (const castle of state.castles) {
    if (castle.side === ignoreSide) continue; // shots fly through the shooter's own walls
    const col = Math.floor((x - castle.x) / CELL);
    const row = Math.floor((y - castleTop()) / CELL);
    if (col < 0 || col >= CASTLE_COLS || row < 0 || row >= CASTLE_ROWS) continue;
    if (castle.cells[row][col] && !bored.includes(`${col},${row}`)) return { castle, col, row };
  }
  return null;
}

function heroAt(state: BattleState, x: number, y: number, ignoreId: number): Hero | null {
  for (const h of state.heroes) {
    if (!h.alive || h.id === ignoreId) continue;
    const p = heroPos(state, h);
    if ((p.x - x) ** 2 + (p.y - y) ** 2 <= 12 * 12) return h;
  }
  return null;
}

export function spawnProjectile(state: BattleState, shot: Shot): Projectile | null {
  const hero = state.heroes.find(h => h.id === shot.heroId);
  if (!hero || !canShoot(state, hero)) return null;
  const isSuper = !!shot.super && state.charge[hero.side] >= CHARGE_FULL;
  if (isSuper) state.charge[hero.side] = 0;
  return makeProjectile(state, hero, shot, isSuper);
}

function makeProjectile(state: BattleState, hero: Hero, shot: Shot, isSuper: boolean): Projectile {
  const p = heroPos(state, hero);
  const v = launchVelocity(hero.side, shot.angle, shot.power);
  return { x: p.x, y: p.y - 6, vx: v.vx, vy: v.vy, heroId: hero.id, pierceLeft: shotDef(hero, isSuper).pierce, bored: [], super: isSuper };
}

function fly(state: BattleState, p: Projectile, gravityMul: number, dt: number) {
  p.vy += GRAVITY * gravityMul * dt;
  p.vx += state.wind * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

/** Advance one projectile by dt. Mutates state when it impacts. */
export function stepProjectile(state: BattleState, p: Projectile, dt: number): StepResult {
  const hero = state.heroes.find(h => h.id === p.heroId)!;
  const def = shotDef(hero, p.super);
  const impacts: ImpactEvent[] = [];
  const done = (): StepResult => { endShot(state, hero.side); return { done: true, impacts }; };
  const sub = 4;
  for (let i = 0; i < sub; i++) {
    fly(state, p, def.gravityMul, dt / sub);
    if (p.x < -200 || p.x > WORLD_W + 200) { impacts.push({ x: p.x, y: p.y, radius: 0, kind: 'miss' }); return done(); }
    if (p.y >= GROUND_Y) { explode(state, p, hero, p.x, GROUND_Y, impacts); return done(); }
    const target = heroAt(state, p.x, p.y, p.heroId);
    if (target && target.side !== hero.side) { explode(state, p, hero, p.x, p.y, impacts); return done(); }
    const hit = blockAt(state, p.x, p.y, hero.side, p.bored);
    if (!hit) continue;
    if (p.pierceLeft <= 0) { explode(state, p, hero, p.x, p.y, impacts); return done(); }
    p.bored.push(`${hit.col},${hit.row}`);
    p.pierceLeft--;
    p.vx *= 0.9; p.vy *= 0.9;
    impacts.push({ x: p.x, y: p.y, radius: 14, kind: 'bore' });
    damageBlock(state, hit.castle, hit.col, hit.row, damageFor(hero, def.damage), impacts, p.super ? null : hero.side);
    if (p.pierceLeft === 0 && hit.castle.cells[hit.row][hit.col]) { explode(state, p, hero, p.x, p.y, impacts); return done(); }
  }
  return { done: false, impacts };
}

function damageFor(hero: Hero, base: number): number {
  return base * levelMul(hero.level) * hero.buff;
}

function addCharge(state: BattleState, side: Side | null, damage: number) {
  if (side !== null) state.charge[side] = Math.min(CHARGE_FULL, state.charge[side] + damage / 4);
}

function damageBlock(state: BattleState, castle: Castle, col: number, row: number, dmg: number, out: ImpactEvent[], chargeSide: Side | null) {
  const b = castle.cells[row][col];
  if (!b) return;
  addCharge(state, chargeSide, Math.min(b.hp, dmg));
  b.hp -= dmg;
  if (b.hp > 0) return;
  castle.cells[row][col] = null;
  if (b.material !== 'tnt') return;
  const r = cellRect(castle, col, row);
  blast(state, castle.side, r.x + CELL / 2, r.y + CELL / 2, TNT_RADIUS, TNT_DAMAGE, out, chargeSide);
}

/** Damage the blocks and crew of one side around a point. Powder kegs chain through here. */
function blast(state: BattleState, side: Side, x: number, y: number, r: number, dmg: number, out: ImpactEvent[], chargeSide: Side | null) {
  out.push({ x, y, radius: r, kind: 'explosion' });
  const castle = state.castles[side];
  for (let row = 0; row < CASTLE_ROWS; row++) {
    for (let col = 0; col < CASTLE_COLS; col++) {
      const b = castle.cells[row][col];
      if (!b) continue;
      const rect = cellRect(castle, col, row);
      const d = Math.hypot(rect.x + CELL / 2 - x, rect.y + CELL / 2 - y);
      if (d > r + CELL / 2) continue;
      const falloff = 1 - Math.min(1, d / (r + CELL / 2)) * 0.5;
      damageBlock(state, castle, col, row, dmg * falloff * (b.material === 'wood' ? 1.2 : 0.9), out, chargeSide);
    }
  }
  for (const t of state.heroes) {
    if (!t.alive || t.side !== side) continue;
    const tp = heroPos(state, t);
    const d = Math.hypot(tp.x - x, tp.y - y);
    if (d > r + 10) continue;
    const hurt = dmg * (1 - Math.min(1, d / (r + 10)) * 0.4) * 0.9;
    addCharge(state, chargeSide, Math.min(t.hp, hurt));
    t.hp -= hurt;
    if (t.hp <= 0) { t.hp = 0; t.alive = false; }
  }
}

export function explode(state: BattleState, p: Projectile, hero: Hero, x: number, y: number, out: ImpactEvent[]) {
  const def = shotDef(hero, p.super);
  // Explosions are faction-safe: a shot only damages the opposing side.
  blast(state, hero.side === 0 ? 1 : 0, x, y, def.radius, damageFor(hero, def.damage), out, p.super ? null : hero.side);
}

/** A rally is spent by the next shot, whoever fires it. */
function endShot(state: BattleState, side: Side) {
  for (const h of state.heroes) if (h.side === side) h.buff = 1;
  finishShot(state, side);
}

function finishShot(state: BattleState, attackerSide: Side) {
  const targetSide: Side = attackerSide === 0 ? 1 : 0;
  settle(state, targetSide);
  checkWinner(state);
  if (state.winner === null) { state.turn = state.turn === 0 ? 1 : 0; state.turnCount++; rollWind(state); }
}

/** Apply a support ability (heal / rally). Ends the turn. */
export function useSupport(state: BattleState, heroId: number): ImpactEvent[] {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero || !hero.alive) return [];
  const def = HERO_DEFS[hero.kind];
  const out: ImpactEvent[] = [];
  if (def.support === 'heal') {
    for (const a of state.heroes) {
      if (a.side === hero.side && a.alive) {
        a.hp = Math.min(a.maxHp, a.hp + 22 * levelMul(hero.level));
        const p = heroPos(state, a);
        out.push({ x: p.x, y: p.y, radius: 20, kind: 'heal' });
      }
    }
  } else if (def.support === 'rally') {
    for (const a of state.heroes) {
      if (a.side === hero.side && a.alive && a.id !== hero.id) {
        a.buff = 1.6;
        const p = heroPos(state, a);
        out.push({ x: p.x, y: p.y, radius: 20, kind: 'rally' });
      }
    }
  }
  finishShot(state, hero.side);
  return out;
}

/**
 * A block holds if it stands on the chassis, rests on a block that holds, or bridges at most
 * MAX_SPAN cells sideways from one. This keeps hollow rooms standing until something is knocked out.
 */
export function supportedCells(filled: (r: number, c: number) => boolean): boolean[][] {
  const reach = Array.from({ length: CASTLE_ROWS }, () => Array<number>(CASTLE_COLS).fill(Infinity));
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = CASTLE_ROWS - 1; r >= 0; r--) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        if (!filled(r, c)) continue;
        const best = r === CASTLE_ROWS - 1 ? 0
          : Math.min(reach[r + 1][c], (reach[r][c - 1] ?? Infinity) + 1, (reach[r][c + 1] ?? Infinity) + 1);
        if (best < reach[r][c]) { reach[r][c] = best; changed = true; }
      }
    }
  }
  return reach.map(row => row.map(d => d <= MAX_SPAN));
}

/** Collapse: unsupported blocks fall one row; heroes fall. Returns true if anything moved. */
export function settleStep(state: BattleState, onlySide?: Side): boolean {
  let moved = false;
  for (const castle of state.castles) {
    if (onlySide !== undefined && castle.side !== onlySide) continue;
    const holds = supportedCells((r, c) => !!castle.cells[r][c]);
    for (let r = CASTLE_ROWS - 2; r >= 0; r--) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        const b = castle.cells[r][c];
        if (b && !holds[r][c] && !castle.cells[r + 1][c]) {
          const hero = state.heroes.find(h => h.alive && h.side === castle.side && h.col === c && h.row === r + 1);
          castle.cells[r][c] = null;
          if (hero) {
            hero.hp -= 18;
            if (hero.hp <= 0) { hero.hp = 0; hero.alive = false; }
          } else {
            castle.cells[r + 1][c] = b;
          }
          moved = true;
        }
      }
    }
  }
  for (const h of state.heroes) {
    if (!h.alive) continue;
    const castle = state.castles[h.side];
    if (h.row < CASTLE_ROWS - 1 && !castle.cells[h.row + 1][h.col]) {
      const occupied = state.heroes.some(o => o.alive && o !== h && o.side === h.side && o.col === h.col && o.row === h.row + 1);
      if (!occupied) {
        h.row++;
        h.hp -= 8;
        if (h.hp <= 0) { h.hp = 0; h.alive = false; }
        moved = true;
      }
    }
    // hero buried inside a block cell (block fell onto it handled above) - safety
    if (h.alive && castle.cells[h.row][h.col]) { castle.cells[h.row][h.col] = null; }
  }
  return moved;
}

export function settle(state: BattleState, onlySide?: Side) {
  let guard = 40;
  while (guard-- > 0 && settleStep(state, onlySide)) { /* loop until stable */ }
}

export function checkWinner(state: BattleState) {
  for (const side of [0, 1] as Side[]) {
    const alive = state.heroes.some(h => h.side === side && h.alive);
    const blocksLeft = countBlocks(state.castles[side]);
    if (!alive || blocksLeft < state.initialBlocks[side] * 0.2) {
      state.winner = side === 0 ? 1 : 0;
      return;
    }
  }
}

/** Trace a shot without mutating state. Returns path points and the impact point. */
export function traceShot(state: BattleState, shot: Shot, maxPoints = 400): { path: { x: number; y: number }[]; end: { x: number; y: number } } {
  const hero = state.heroes.find(h => h.id === shot.heroId)!;
  const p = makeProjectile(state, hero, shot, !!shot.super);
  const { gravityMul } = shotDef(hero, p.super);
  const path: { x: number; y: number }[] = [];
  const dt = 1 / 120;
  for (let i = 0; i < maxPoints * 3; i++) {
    fly(state, p, gravityMul, dt);
    if (i % 3 === 0) path.push({ x: p.x, y: p.y });
    if (p.x < -200 || p.x > WORLD_W + 200 || p.y >= GROUND_Y) return { path, end: { x: p.x, y: Math.min(p.y, GROUND_Y) } };
    const target = heroAt(state, p.x, p.y, hero.id);
    if (target && target.side !== hero.side) break;
    const hit = blockAt(state, p.x, p.y, hero.side, p.bored);
    if (!hit) continue;
    if (p.pierceLeft <= 0) break;
    p.bored.push(`${hit.col},${hit.row}`);
    p.pierceLeft--;
    p.vx *= 0.9; p.vy *= 0.9;
    if (p.pierceLeft === 0) break;
  }
  return { path, end: { x: p.x, y: p.y } };
}
