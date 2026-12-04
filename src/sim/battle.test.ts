import { describe, expect, it } from 'vitest';
import { checkWinner, countBlocks, createBattle, explode, settle, spawnProjectile, stepProjectile, traceShot, useSupport } from './battle';
import { chooseAction } from './ai';
import type { Projectile } from './types';

const crew = () => [
  { kind: 'cannoneer' as const, level: 1 },
  { kind: 'bomber' as const, level: 1 },
  { kind: 'medic' as const, level: 1 }
];

function fire(state: ReturnType<typeof createBattle>, heroId: number, angle: number, power: number) {
  const p = spawnProjectile(state, { heroId, angle, power }) as Projectile;
  for (let i = 0; i < 5000; i++) if (stepProjectile(state, p, 1 / 60).done) return;
  throw new Error('projectile never landed');
}

describe('battle sim', () => {
  it('creates two castles and heroes for each side', () => {
    const s = createBattle(1, [crew(), crew()]);
    expect(s.heroes.filter(h => h.side === 0)).toHaveLength(3);
    expect(s.heroes.filter(h => h.side === 1)).toHaveLength(3);
    expect(countBlocks(s.castles[0])).toBe(countBlocks(s.castles[1]));
  });

  it('is deterministic for the same seed', () => {
    const a = createBattle(7, [crew(), crew()]);
    const b = createBattle(7, [crew(), crew()]);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('a shot ends the turn and can destroy blocks', () => {
    const s = createBattle(3, [crew(), crew()]);
    const wallHp = () => s.castles[1].cells.flat().reduce((n, b) => n + (b?.hp ?? 0), 0);
    const before = wallHp() + s.heroes.filter(h => h.side === 1).reduce((n, h) => n + h.hp, 0);
    const friendlyBefore = JSON.stringify({ castle: s.castles[0], heroes: s.heroes.filter(h => h.side === 0) });
    // search for a shot that reaches the enemy castle
    let landed = false;
    for (let a = 15; a < 80 && !landed; a += 5) {
      for (let pw = 0.5; pw <= 1 && !landed; pw += 0.1) {
        const t = traceShot(s, { heroId: 0, angle: (a * Math.PI) / 180, power: pw });
        if (t.end.x > s.castles[1].x && t.end.x < s.castles[1].x + 200) {
          fire(s, 0, (a * Math.PI) / 180, pw);
          landed = true;
        }
      }
    }
    expect(landed).toBe(true);
    expect(s.turn).toBe(1);
    const after = wallHp() + s.heroes.filter(h => h.side === 1).reduce((n, h) => n + h.hp, 0);
    expect(after).toBeLessThan(before);
    expect(JSON.stringify({ castle: s.castles[0], heroes: s.heroes.filter(h => h.side === 0) })).toBe(friendlyBefore);
  });

  it('explosions never damage the firing side castle', () => {
    const s = createBattle(19, [crew(), crew()]);
    const friendlyBefore = s.castles[0].cells.flat().reduce((n, b) => n + (b?.hp ?? 0), 0);
    const p = spawnProjectile(s, { heroId: 0, angle: 0.5, power: 1 }) as Projectile;
    const enemyCastle = s.castles[1];
    explode(s, p, s.heroes[0], enemyCastle.x, 250, []);
    const friendlyAfter = s.castles[0].cells.flat().reduce((n, b) => n + (b?.hp ?? 0), 0);
    expect(friendlyAfter).toBe(friendlyBefore);
  });

  it('unsupported blocks collapse and heroes fall', () => {
    const s = createBattle(5, [crew(), crew()]);
    const c = s.castles[0];
    for (let col = 0; col < 8; col++) c.cells[6][col] = null; // remove bottom row
    settle(s);
    for (let col = 0; col < 8; col++) expect(c.cells[0][col]).toBeNull();
  });

  it('medic heals the crew and ends the turn', () => {
    const s = createBattle(2, [crew(), crew()]);
    s.heroes[0].hp = 10;
    useSupport(s, 2);
    expect(s.heroes[0].hp).toBeGreaterThan(10);
    expect(s.turn).toBe(1);
  });

  it('winner is declared when a crew is dead', () => {
    const s = createBattle(2, [crew(), crew()]);
    for (const h of s.heroes) if (h.side === 1) h.alive = false;
    checkWinner(s);
    expect(s.winner).toBe(0);
  });

  it('AI vs AI finishes within a reasonable number of turns', () => {
    const s = createBattle(11, [crew(), crew()]);
    let guard = 120;
    while (s.winner === null && guard-- > 0) {
      const act = chooseAction(s, s.turn, 'hard', 42);
      if (act.support !== undefined) useSupport(s, act.support);
      else if (act.shot) fire(s, act.shot.heroId, act.shot.angle, act.shot.power);
      else break;
    }
    expect(s.winner).not.toBeNull();
  });
});
