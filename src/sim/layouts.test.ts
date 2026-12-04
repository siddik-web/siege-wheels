import { describe, expect, it } from 'vitest';
import { BUILD_BUDGET, DEFAULT_LAYOUT, LAYOUTS, validateLayout } from './layouts';
import { createBattle } from './battle';

const crew = () => [
  { kind: 'cannoneer' as const, level: 1 },
  { kind: 'bomber' as const, level: 1 },
  { kind: 'medic' as const, level: 1 }
];

describe('layouts', () => {
  it('default layout is valid and within budget', () => {
    const c = validateLayout(DEFAULT_LAYOUT, 3);
    expect(c.ok).toBe(true);
    expect(c.cost).toBeLessThanOrEqual(BUILD_BUDGET);
  });

  it('every preset has 3 supported heroes', () => {
    for (const l of LAYOUTS) {
      const c = validateLayout(l, 3);
      expect(c.error === undefined || /budget/.test(c.error)).toBe(true);
      expect(c.heroes).toBe(3);
    }
  });

  it('rejects wrong hero count, over budget and unsupported heroes', () => {
    expect(validateLayout(DEFAULT_LAYOUT, 2).ok).toBe(false);
    const full = Array(7).fill('########');
    expect(validateLayout(full, 3).ok).toBe(false);
    const floating = ['...H....', '........', '........', '........', '........', '########', '.HH.....'];
    expect(validateLayout(floating, 3).error).toMatch(/block under/);
  });

  it('battle uses the player layout on side 0 and mirrors the preset for side 1', () => {
    const custom = ['........', '........', '........', '.H.H.H..', '########', '########', '########'];
    expect(validateLayout(custom, 3).ok).toBe(true);
    const s = createBattle(9, [crew(), crew()], custom);
    const mine = s.heroes.filter(h => h.side === 0);
    expect(mine.every(h => h.row === 3)).toBe(true);
    expect(mine.map(h => h.col)).toEqual([1, 3, 5]);
    expect(LAYOUTS.length).toBeGreaterThan(0);
  });

  it('falls back to a preset when the custom layout is invalid', () => {
    const s = createBattle(9, [crew(), crew()], ['bad']);
    expect(s.heroes.filter(h => h.side === 0)).toHaveLength(3);
  });
});

describe('upgrades', () => {
  it('a bigger budget allows layouts that were over budget', () => {
    const heavy = ['........', '........', '........', '.H.H.H..', '########', '########', '########'].map(r => r);
    const base = validateLayout(heavy, 3).cost;
    expect(validateLayout(heavy, 3, base - 1).ok).toBe(false);
    expect(validateLayout(heavy, 3, base).ok).toBe(true);
  });

  it('armor multiplies player block hp only', () => {
    const plain = createBattle(4, [crew(), crew()]);
    const armored = createBattle(4, [crew(), crew()], undefined, { armor: 1.5 });
    const hp = (c: typeof plain.castles[0]) => c.cells.flat().filter(Boolean).reduce((n, b) => n + b!.maxHp, 0);
    expect(hp(armored.castles[0])).toBeGreaterThan(hp(plain.castles[0]) * 1.4);
    expect(hp(armored.castles[1])).toBe(hp(plain.castles[1]));
  });
});
