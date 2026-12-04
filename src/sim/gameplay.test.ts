import { describe, expect, it } from 'vitest';
import { canShoot, countBlocks, createBattle, settle, spawnProjectile, stepProjectile, traceShot, useSupport } from './battle';
import { chooseAction } from './ai';
import { LEVELS, starsFor } from './campaign';
import { LAYOUTS, validateLayout } from './layouts';
import { CHARGE_FULL, Projectile, Shot } from './types';
import type { BattleState, HeroKind } from './types';

const crew = (...kinds: HeroKind[]) => (kinds.length ? kinds : ['cannoneer', 'driller', 'medic'] as HeroKind[]).map(kind => ({ kind, level: 1 }));

function run(state: BattleState, p: Projectile) {
  const kinds: string[] = [];
  for (let i = 0; i < 5000; i++) {
    const r = stepProjectile(state, p, 1 / 60);
    kinds.push(...r.impacts.map(e => e.kind));
    if (r.done) return kinds;
  }
  throw new Error('projectile never landed');
}

const miss = (s: BattleState, extra: Partial<Shot> = {}) => {
  const p = spawnProjectile(s, { heroId: 0, angle: 1.5, power: 0, ...extra })!;
  p.vx = -2000;
  return p;
};

const everyLayout = [...LAYOUTS, ...LEVELS.map(l => l.layout)];

describe('structure', () => {
  it('every enemy castle stands still until it is hit', () => {
    for (const layout of everyLayout) {
      const s = createBattle(1, [crew(), crew()], undefined, { enemyLayout: layout });
      const before = JSON.stringify([s.castles, s.heroes]);
      settle(s);
      expect(JSON.stringify([s.castles, s.heroes])).toBe(before);
    }
  });

  it('a complete miss damages nothing', () => {
    const s = createBattle(1, [crew(), crew()]);
    const before = JSON.stringify([s.castles, s.heroes]);
    run(s, miss(s));
    expect(JSON.stringify([s.castles, s.heroes])).toBe(before);
  });

  it('campaign castles seat all three heroes on support', () => {
    for (const l of LEVELS) {
      const check = validateLayout(l.layout, 3, 999);
      expect(check.error).toBeUndefined();
    }
  });
});

describe('combat', () => {
  it('every shooter can lob past the far side of the enemy castle', () => {
    const s = createBattle(1, [crew('cannoneer', 'bomber', 'driller'), crew()]);
    for (const heroId of [0, 1, 2]) {
      const h = s.heroes[heroId];
      s.castles[1].cells.forEach(r => r.fill(null));
      s.heroes.forEach(o => { if (o.side === 1) o.alive = false; });
      const { end } = traceShot(s, { heroId: h.id, angle: Math.PI / 4, power: 1 });
      expect(end.x).toBeGreaterThan(s.castles[1].x + 150);
    }
  });

  it('the driller damages three different blocks', () => {
    const s = createBattle(1, [crew(), crew()], undefined, { enemyLayout: LAYOUTS[0] });
    const c = s.castles[1];
    const p = spawnProjectile(s, { heroId: 1, angle: 0, power: 1 })!;
    p.x = c.x - 5; p.y = 450 - 14 - 13; p.vx = 600; p.vy = 0;
    run(s, p);
    expect(c.cells[6].slice(0, 3).every(b => b!.hp < b!.maxHp)).toBe(true);
  });

  it('powder kegs explode and damage their own castle', () => {
    const s = createBattle(1, [crew(), crew()], undefined, { barrels: 3 });
    const kegs = s.castles[1].cells.flat().filter(b => b?.material === 'tnt');
    expect(kegs).toHaveLength(3);
    const row = s.castles[1].cells.findIndex(r => r.some(b => b?.material === 'tnt'));
    const col = s.castles[1].cells[row].findIndex(b => b?.material === 'tnt');
    const before = countBlocks(s.castles[1]);
    const p = spawnProjectile(s, { heroId: 0, angle: 0, power: 1 })!;
    p.x = s.castles[1].x + col * 26 + 13; p.y = 450 - 14 - 7 * 26 + row * 26 + 13; p.vx = 0; p.vy = 0;
    const impacts = run(s, p);
    expect(impacts.filter(k => k === 'explosion').length).toBeGreaterThan(1);
    expect(countBlocks(s.castles[1])).toBeLessThan(before);
  });

  it('wind pushes shots and changes each turn', () => {
    const s = createBattle(5, [crew(), crew()], undefined, { windMax: 100 });
    const shot: Shot = { heroId: 0, angle: 1.2, power: 0.5 };
    s.wind = -100; const left = traceShot(s, shot).end.x;
    s.wind = 100; const right = traceShot(s, shot).end.x;
    expect(right).toBeGreaterThan(left);
    const seen = new Set<number>();
    for (let i = 0; i < 5; i++) { run(s, miss(s)); seen.add(s.wind); }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('super shot needs a full meter and spends it', () => {
    const s = createBattle(1, [crew(), crew()]);
    expect(miss(s, { super: true }).super).toBe(false);
    s.charge[0] = CHARGE_FULL;
    expect(miss(s, { super: true }).super).toBe(true);
    expect(s.charge[0]).toBe(0);
  });

  it('a rally is spent by one shot', () => {
    const s = createBattle(1, [crew(), crew()]);
    s.heroes[0].buff = s.heroes[1].buff = 1.6;
    run(s, miss(s));
    expect(s.heroes[1].buff).toBe(1);
  });

  it('support heroes can fire once no shooter is left', () => {
    const s = createBattle(1, [crew(), crew()]);
    expect(canShoot(s, s.heroes[2])).toBe(false);
    s.heroes[0].alive = s.heroes[1].alive = false;
    expect(canShoot(s, s.heroes[2])).toBe(true);
  });
});

describe('campaign', () => {
  it('awards stars for winning, survival and speed', () => {
    expect(starsFor(false, 3, 0, 6)).toBe(0);
    expect(starsFor(true, 1, 30, 6)).toBe(1);
    expect(starsFor(true, 2, 10, 6)).toBe(3);
    expect(starsFor(true, 3, 12, 6)).toBe(2);
  });

  it('every level can be played to a finish', () => {
    LEVELS.forEach((l, i) => {
      const s = createBattle(100 + i, [crew('cannoneer', 'bomber', 'driller'), l.crew.map(kind => ({ kind, level: l.enemyLevel }))],
        undefined, { windMax: l.wind, barrels: l.barrels, enemyLayout: l.layout, enemyArmor: l.armor });
      for (let t = 0; t < 200 && s.winner === null; t++) {
        const act = chooseAction(s, s.turn, 'hard', 7);
        if (act.shot) run(s, spawnProjectile(s, act.shot)!);
        else useSupport(s, act.support!);
      }
      expect(s.winner, l.name).not.toBeNull();
    });
  });
});
