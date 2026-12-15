/** Player progression: XP and ranks, lifetime stats, achievements and chapter rewards. */

export interface Stats {
  wins: number;
  losses: number;
  kos: number;
  blocks: number;
  supers: number;
  bestCombo: number;
  bestStreak: number;
}

export const EMPTY_STATS: Stats = { wins: 0, losses: 0, kos: 0, blocks: 0, supers: 0, bestCombo: 0, bestStreak: 0 };

export const RANK_TITLES = ['Recruit', 'Squire', 'Gunner', 'Sapper', 'Captain', 'Knight', 'Marshal', 'Warlord', 'Siege Master', 'Legend'];
export const RANK_COINS = 50;

/** Total XP needed to reach `rank` (rank 1 = 0). Each rank costs 100 more than the one before. */
export function xpForRank(rank: number): number {
  return 50 * rank * (rank - 1);
}

export function rankFor(xp: number): number {
  let r = 1;
  while (xp >= xpForRank(r + 1)) r++;
  return r;
}

export const rankTitle = (rank: number) => RANK_TITLES[Math.min(rank, RANK_TITLES.length) - 1];

export function rankProgress(xp: number): { rank: number; into: number; need: number } {
  const rank = rankFor(xp);
  return { rank, into: xp - xpForRank(rank), need: xpForRank(rank + 1) - xpForRank(rank) };
}

export interface BattleSummary {
  won: boolean;
  stars: number; // newly earned stars only
  kos: number;
  blocks: number;
  bestCombo: number;
  supers: number;
}

export function xpForBattle(b: BattleSummary): number {
  return (b.won ? 50 : 15) + b.stars * 10 + b.kos * 8 + Math.min(b.bestCombo, 5) * 2 + b.supers * 5;
}

export function addBattle(stats: Stats, streak: number, b: BattleSummary): Stats {
  return {
    wins: stats.wins + (b.won ? 1 : 0),
    losses: stats.losses + (b.won ? 0 : 1),
    kos: stats.kos + b.kos,
    blocks: stats.blocks + b.blocks,
    supers: stats.supers + b.supers,
    bestCombo: Math.max(stats.bestCombo, b.bestCombo),
    bestStreak: Math.max(stats.bestStreak, streak)
  };
}

export interface Snapshot { stats: Stats; stars: number[]; levelsTotal: number; maxHeroLevel: number }

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  coins: number;
  /** [current, target] for the progress bar */
  progress(s: Snapshot): [number, number];
}

const count = (n: number, target: number): [number, number] => [Math.min(n, target), target];
const totalStars = (s: Snapshot) => s.stars.reduce((n, v) => n + (v ?? 0), 0);
const cleared = (s: Snapshot) => s.stars.filter(v => v > 0).length;
const perfect = (s: Snapshot) => s.stars.filter(v => v >= 3).length;

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_win', name: 'First Blood', desc: 'Win a battle', coins: 20, progress: s => count(s.stats.wins, 1) },
  { id: 'wins_10', name: 'Veteran', desc: 'Win 10 battles', coins: 60, progress: s => count(s.stats.wins, 10) },
  { id: 'wins_50', name: 'Warlord', desc: 'Win 50 battles', coins: 200, progress: s => count(s.stats.wins, 50) },
  { id: 'kos_25', name: 'Sharpshooter', desc: 'Knock out 25 enemy heroes', coins: 80, progress: s => count(s.stats.kos, 25) },
  { id: 'blocks_500', name: 'Wrecking Crew', desc: 'Smash 500 blocks', coins: 80, progress: s => count(s.stats.blocks, 500) },
  { id: 'combo_5', name: 'Combo King', desc: 'Land 5 damaging shots in a row', coins: 60, progress: s => count(s.stats.bestCombo, 5) },
  { id: 'supers_10', name: 'Supercharged', desc: 'Fire 10 super shots', coins: 60, progress: s => count(s.stats.supers, 10) },
  { id: 'streak_5', name: 'Unstoppable', desc: 'Win 5 battles in a row', coins: 100, progress: s => count(s.stats.bestStreak, 5) },
  { id: 'stars_30', name: 'Star Collector', desc: 'Earn 30 campaign stars', coins: 100, progress: s => count(totalStars(s), 30) },
  { id: 'perfect_5', name: 'Perfectionist', desc: 'Earn 3 stars on 5 sieges', coins: 120, progress: s => count(perfect(s), 5) },
  { id: 'hero_5', name: 'Master Gunner', desc: 'Train a hero to level 5', coins: 80, progress: s => count(s.maxHeroLevel, 5) },
  { id: 'campaign', name: 'Conqueror', desc: 'Clear every siege', coins: 300, progress: s => count(cleared(s), s.levelsTotal) }
];

export const isDone = (a: Achievement, s: Snapshot) => { const [v, t] = a.progress(s); return v >= t; };

/** Achievements that are done in `s` but not yet in `owned`. */
export function newAchievements(owned: string[], s: Snapshot): Achievement[] {
  return ACHIEVEMENTS.filter(a => !owned.includes(a.id) && isDone(a, s));
}

export const CHAPTER_SIZE = 6;
export const CHAPTER_CLEAR_COINS = 100;
export const CHAPTER_MASTER_COINS = 200;

export interface ChapterBonus { id: string; label: string; coins: number }

/** Chapter rewards earned by `stars` that are not in `claimed`. Clear = a star on every siege; master = 3 on every siege. */
export function chapterBonuses(stars: number[], chapters: { name: string }[], claimed: string[]): ChapterBonus[] {
  const out: ChapterBonus[] = [];
  chapters.forEach((ch, c) => {
    const rows = Array.from({ length: CHAPTER_SIZE }, (_, i) => stars[c * CHAPTER_SIZE + i] ?? 0);
    if (rows.every(v => v > 0) && !claimed.includes(`clear${c}`)) out.push({ id: `clear${c}`, label: `${ch.name} CLEARED`, coins: CHAPTER_CLEAR_COINS });
    if (rows.every(v => v >= 3) && !claimed.includes(`master${c}`)) out.push({ id: `master${c}`, label: `${ch.name} MASTERED`, coins: CHAPTER_MASTER_COINS });
  });
  return out;
}
