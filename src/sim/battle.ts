import {
  BattleState, Block, Castle, CASTLE_COLS, CASTLE_ROWS, CELL, GRAVITY, GROUND_Y, Hero, HeroKind,
  ImpactEvent, MAX_SPEED, Projectile, Shot, Side, WORLD_W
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

function makeBlock(m: 'wood' | 'stone', hpMul = 1): Block {
  const hp = Math.round((m === 'stone' ? 90 : 45) * hpMul);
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

export function createBattle(seed: number, crews: [CrewSpec[], CrewSpec[]], playerLayout?: string[], opts: { armor?: number; budget?: number } = {}): BattleState {
  const rng = mulberry32(seed);
  const enemyLayout = LAYOUTS[Math.floor(rng() * LAYOUTS.length)];
  const useMine = !!playerLayout && validateLayout(playerLayout, crews[0].length, opts.budget).ok;
  const heroes: Hero[] = [];
  const castles: Castle[] = [] as unknown as Castle[];
  let id = 0;
  for (const side of [0, 1] as Side[]) {
    const { castle, slots } = buildCastle(side, side === 0 && useMine ? playerLayout! : enemyLayout, side === 0 ? (opts.armor ?? 1) : 1);
    castles.push(castle);
    crews[side].forEach((spec, i) => {
      const slot = slots[i % slots.length];
      const def = HERO_DEFS[spec.kind];
      const hp = Math.round(def.hp * levelMul(spec.level));
      heroes.push({ id: id++, kind: spec.kind, side, col: slot.col, row: slot.row, hp, maxHp: hp, level: spec.level, buff: 1, alive: true });
    });
  }
  const c = castles as [Castle, Castle];
  return {
    seed, castles: c, heroes, turn: 0, turnCount: 0, winner: null,
    initialBlocks: [countBlocks(c[0]), countBlocks(c[1])], rngState: seed
  };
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

function blockAt(state: BattleState, x: number, y: number, ignoreSide: Side): { castle: Castle; col: number; row: number } | null {
  for (const castle of state.castles) {
    if (castle.side === ignoreSide) continue; // shots fly through the shooter's own walls
    const col = Math.floor((x - castle.x) / CELL);
    const row = Math.floor((y - castleTop()) / CELL);
    if (col < 0 || col >= CASTLE_COLS || row < 0 || row >= CASTLE_ROWS) continue;
    if (castle.cells[row][col]) return { castle, col, row };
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
  if (!hero || !hero.alive) return null;
  const def = HERO_DEFS[hero.kind];
  const p = heroPos(state, hero);
  const v = launchVelocity(hero.side, shot.angle, shot.power);
  return { x: p.x, y: p.y - 6, vx: v.vx, vy: v.vy, heroId: hero.id, pierceLeft: def.pierce };
}

/** Advance one projectile by dt. Mutates state when it impacts. */
export function stepProjectile(state: BattleState, p: Projectile, dt: number): StepResult {
  const hero = state.heroes.find(h => h.id === p.heroId)!;
  const def = HERO_DEFS[hero.kind];
  const impacts: ImpactEvent[] = [];
  const sub = 4;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    p.vy += GRAVITY * def.gravityMul * h;
    p.x += p.vx * h;
    p.y += p.vy * h;
    if (p.x < -200 || p.x > WORLD_W + 200) { impacts.push({ x: p.x, y: p.y, radius: 0, kind: 'miss' }); finishShot(state, hero.side); return { done: true, impacts }; }
    if (p.y >= GROUND_Y) {
      explode(state, p, hero, p.x, GROUND_Y, impacts);
      finishShot(state, hero.side);
      return { done: true, impacts };
    }
    const target = heroAt(state, p.x, p.y, p.heroId);
    const hit = blockAt(state, p.x, p.y, hero.side);
    if (target && target.side !== hero.side) {
      explode(state, p, hero, p.x, p.y, impacts);
      finishShot(state, hero.side);
      return { done: true, impacts };
    }
    if (hit) {
      if (def.pierce > 0 && p.pierceLeft > 0) {
        const b = hit.castle.cells[hit.row][hit.col]!;
        const dmg = damageFor(hero, def.damage);
        b.hp -= dmg;
        if (b.hp <= 0) hit.castle.cells[hit.row][hit.col] = null;
        p.pierceLeft--;
        p.vx *= 0.9; p.vy *= 0.9;
        impacts.push({ x: p.x, y: p.y, radius: 14, kind: 'bore' });
        if (p.pierceLeft === 0 && hit.castle.cells[hit.row][hit.col]) {
          explode(state, p, hero, p.x, p.y, impacts);
          finishShot(state, hero.side);
          return { done: true, impacts };
        }
        continue;
      }
      explode(state, p, hero, p.x, p.y, impacts);
      finishShot(state, hero.side);
      return { done: true, impacts };
    }
  }
  return { done: false, impacts };
}

function damageFor(hero: Hero, base: number): number {
  return base * levelMul(hero.level) * hero.buff;
}

export function explode(state: BattleState, _p: Projectile, hero: Hero, x: number, y: number, out: ImpactEvent[]) {
  const def = HERO_DEFS[hero.kind];
  const dmg = damageFor(hero, def.damage);
  const r = def.radius;
  out.push({ x, y, radius: r, kind: 'explosion' });
  // Explosions are faction-safe: a shot only damages the opposing castle.
  for (const castle of state.castles) {
    if (castle.side === hero.side) continue;
    for (let row = 0; row < CASTLE_ROWS; row++) {
      for (let col = 0; col < CASTLE_COLS; col++) {
        const b = castle.cells[row][col];
        if (!b) continue;
        const rect = { x: castle.x + col * CELL + CELL / 2, y: castleTop() + row * CELL + CELL / 2 };
        const d = Math.hypot(rect.x - x, rect.y - y);
        if (d > r + CELL / 2) continue;
        const falloff = 1 - Math.min(1, d / (r + CELL / 2)) * 0.5;
        b.hp -= dmg * falloff * (b.material === 'wood' ? 1.2 : 0.9);
        if (b.hp <= 0) castle.cells[row][col] = null;
      }
    }
  }
  // Friendly heroes are protected from splash damage as well.
  for (const t of state.heroes) {
    if (!t.alive || t.side === hero.side) continue;
    const tp = heroPos(state, t);
    const d = Math.hypot(tp.x - x, tp.y - y);
    if (d > r + 10) continue;
    const falloff = 1 - Math.min(1, d / (r + 10)) * 0.4;
    t.hp -= dmg * falloff * 0.9;
    if (t.hp <= 0) { t.hp = 0; t.alive = false; }
  }
  hero.buff = 1;
}

function finishShot(state: BattleState, attackerSide: Side) {
  const targetSide: Side = attackerSide === 0 ? 1 : 0;
  settle(state, targetSide);
  checkWinner(state);
  if (state.winner === null) { state.turn = state.turn === 0 ? 1 : 0; state.turnCount++; }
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

/** Collapse: unsupported blocks fall one row; heroes fall. Returns true if anything moved. */
export function settleStep(state: BattleState, onlySide?: Side): boolean {
  let moved = false;
  for (const castle of state.castles) {
    if (onlySide !== undefined && castle.side !== onlySide) continue;
    for (let r = CASTLE_ROWS - 2; r >= 0; r--) {
      for (let c = 0; c < CASTLE_COLS; c++) {
        const b = castle.cells[r][c];
        if (b && !castle.cells[r + 1][c]) {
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
  const def = HERO_DEFS[hero.kind];
  const pos = heroPos(state, hero);
  const v = launchVelocity(hero.side, shot.angle, shot.power);
  let x = pos.x, y = pos.y - 6, vx = v.vx, vy = v.vy;
  const path: { x: number; y: number }[] = [];
  const dt = 1 / 120;
  let pierce = def.pierce;
  for (let i = 0; i < maxPoints * 3; i++) {
    vy += GRAVITY * def.gravityMul * dt;
    x += vx * dt; y += vy * dt;
    if (i % 3 === 0) path.push({ x, y });
    if (x < -200 || x > WORLD_W + 200 || y >= GROUND_Y) return { path, end: { x, y: Math.min(y, GROUND_Y) } };
    const target = heroAt(state, x, y, hero.id);
    if (target && target.side !== hero.side) return { path, end: { x, y } };
    const hit = blockAt(state, x, y, hero.side);
    if (hit) {
      if (pierce > 0) { pierce--; vx *= 0.9; vy *= 0.9; if (pierce === 0) return { path, end: { x, y } }; continue; }
      return { path, end: { x, y } };
    }
  }
  return { path, end: { x, y } };
}
