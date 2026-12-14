import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, CHAPTER_SIZE, addBattle, chapterBonuses, EMPTY_STATS, newAchievements, rankFor, rankProgress, xpForBattle, xpForRank } from './progress';
import { CHAPTERS, LEVELS } from './campaign';

describe('ranks', () => {
  it('rises with xp', () => {
    expect([0, 99, 100, 299, 300].map(rankFor)).toEqual([1, 1, 2, 2, 3]);
    expect(xpForRank(2)).toBe(100);
    expect(rankProgress(150)).toEqual({ rank: 2, into: 50, need: 200 });
  });
  it('pays more for wins and skill', () => {
    const base = { won: true, stars: 0, kos: 0, blocks: 0, bestCombo: 0, supers: 0 };
    expect(xpForBattle({ ...base, won: false })).toBeLessThan(xpForBattle(base));
    expect(xpForBattle({ ...base, kos: 2, stars: 3 })).toBeGreaterThan(xpForBattle(base));
  });
});

describe('achievements', () => {
  const snap = (over = {}) => ({ stats: { ...EMPTY_STATS }, stars: [] as number[], levelsTotal: LEVELS.length, maxHeroLevel: 1, ...over });
  it('unlock once and only once', () => {
    const stats = addBattle(EMPTY_STATS, 1, { won: true, stars: 0, kos: 0, blocks: 0, bestCombo: 0, supers: 0 });
    const got = newAchievements([], snap({ stats })).map(a => a.id);
    expect(got).toEqual(['first_win']);
    expect(newAchievements(got, snap({ stats }))).toEqual([]);
  });
  it('have unique ids', () => {
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});

describe('campaign chapters', () => {
  it('fill every chapter exactly', () => {
    expect(LEVELS.length).toBe(CHAPTERS.length * CHAPTER_SIZE);
  });
  it('pay clear and master rewards once', () => {
    const stars = [...Array(CHAPTER_SIZE).fill(1)];
    expect(chapterBonuses(stars, CHAPTERS, []).map(b => b.id)).toEqual(['clear0']);
    expect(chapterBonuses(stars, CHAPTERS, ['clear0'])).toEqual([]);
    expect(chapterBonuses(Array(CHAPTER_SIZE).fill(3), CHAPTERS, ['clear0']).map(b => b.id)).toEqual(['master0']);
  });
});
