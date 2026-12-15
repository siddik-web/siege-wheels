import type { Difficulty } from './ai';
import { LAYOUTS } from './layouts';
import type { HeroKind } from './types';

export interface CampaignLevel {
  name: string;
  layout: string[];
  crew: HeroKind[];
  enemyLevel: number;
  difficulty: Difficulty;
  wind: number; // max wind strength
  barrels: number;
  armor: number; // enemy block HP multiplier
  par: number; // player shots allowed for the speed star
}

export const STAR_REWARD = 30;

const OUTPOST = [
  '........',
  '........',
  '..wHHw..',
  '.wwwwww.',
  '.w.H..w.',
  '.wwwwww.',
  '########'
];

const CITADEL = [
  '#.wwww.#',
  '##wHHw##',
  '########',
  '##.H..##',
  '########',
  '########',
  '########'
];

const [FORT, BASTION, TWINS] = LAYOUTS;

const DUNES = [
  '........',
  '..wHHw..',
  '.wwwwww.',
  '.wH..#w.',
  '.wwwwww.',
  '########',
  '#.####.#'
];

const EMBER = [
  '#.wwww.#',
  '#.wHHw.#',
  '#.####.#',
  '#.H..w.#',
  '########',
  '#.wwww.#',
  '########'
];

const CRAGS = [
  '.#....#.',
  '.#wHHw#.',
  '.######.',
  '.wH...w.',
  '.######.',
  '########',
  '########'
];

const SKYHOLD = [
  '#......#',
  '#.wHHw.#',
  '########',
  '#wwH..w#',
  '########',
  '#.####.#',
  '########'
];

const THRONE = [
  '#.#..#.#',
  '##wHHw##',
  '########',
  '#.wH.w.#',
  '########',
  '########',
  '########'
];

function level(
  name: string, layout: string[], crew: HeroKind[], enemyLevel: number, difficulty: Difficulty,
  wind: number, barrels: number, armor: number, par: number
): CampaignLevel {
  return { name, layout, crew, enemyLevel, difficulty, wind, barrels, armor, par };
}

export const LEVELS: CampaignLevel[] = [
  level('Wooden Outpost', OUTPOST, ['cannoneer', 'cannoneer', 'medic'], 1, 'easy', 0, 3, 0.8, 6),
  level('Breezy Border', OUTPOST, ['cannoneer', 'bomber', 'medic'], 1, 'easy', 30, 2, 1, 6),
  level('Powder Store', FORT, ['cannoneer', 'cannoneer', 'rallier'], 1, 'easy', 30, 4, 1, 7),
  level('The Old Fort', FORT, ['cannoneer', 'bomber', 'medic'], 2, 'easy', 50, 2, 1, 7),
  level('Twin Spires', TWINS, ['cannoneer', 'driller', 'rallier'], 2, 'normal', 50, 2, 1, 8),
  level('Bomber Ridge', TWINS, ['bomber', 'bomber', 'medic'], 2, 'normal', 60, 3, 1, 8),
  level('Iron Bastion', BASTION, ['cannoneer', 'driller', 'medic'], 3, 'normal', 60, 1, 1.15, 9),
  level('Gale Pass', BASTION, ['cannoneer', 'bomber', 'rallier'], 3, 'normal', 100, 2, 1.15, 9),
  level('Siege Engineers', FORT, ['driller', 'cannoneer', 'medic'], 4, 'normal', 70, 2, 1.2, 11),
  level('War Camp', TWINS, ['cannoneer', 'bomber', 'rallier'], 4, 'hard', 70, 2, 1.3, 9),
  level('Last Bridge', BASTION, ['bomber', 'driller', 'medic'], 5, 'hard', 90, 1, 1.4, 10),
  level('The Iron Citadel', CITADEL, ['bomber', 'driller', 'rallier'], 6, 'hard', 90, 0, 1.5, 12),

  // Chapter 3: Ember Dunes
  level('Dust Road', DUNES, ['cannoneer', 'cannoneer', 'medic'], 3, 'normal', 40, 2, 1.1, 8),
  level('Scorched Wall', DUNES, ['cannoneer', 'bomber', 'rallier'], 3, 'normal', 70, 3, 1.15, 8),
  level('Mirage Camp', EMBER, ['driller', 'cannoneer', 'medic'], 4, 'normal', 80, 2, 1.2, 9),
  level('Ember Gate', EMBER, ['bomber', 'cannoneer', 'rallier'], 4, 'normal', 90, 2, 1.25, 9),
  level('Sandstorm', TWINS, ['driller', 'bomber', 'medic'], 5, 'hard', 130, 2, 1.3, 9),
  level('The Furnace', EMBER, ['bomber', 'driller', 'rallier'], 5, 'hard', 100, 4, 1.35, 10),

  // Chapter 4: Storm Crags
  level('Rocky Climb', CRAGS, ['cannoneer', 'driller', 'medic'], 5, 'normal', 80, 1, 1.3, 10),
  level('Thunder Ledge', CRAGS, ['bomber', 'cannoneer', 'rallier'], 5, 'hard', 110, 2, 1.35, 10),
  level('Lightning Rod', FORT, ['cannoneer', 'driller', 'rallier'], 6, 'hard', 120, 3, 1.4, 10),
  level('Cliffside Keep', BASTION, ['driller', 'bomber', 'medic'], 6, 'hard', 110, 1, 1.5, 11),
  level('Hailstorm', CRAGS, ['bomber', 'bomber', 'rallier'], 7, 'hard', 140, 2, 1.5, 11),
  level('Eagle\'s Nest', CITADEL, ['cannoneer', 'bomber', 'driller'], 7, 'hard', 120, 1, 1.6, 12),

  // Chapter 5: Sky Citadel
  level('Cloud Bridge', SKYHOLD, ['cannoneer', 'bomber', 'medic'], 7, 'hard', 130, 2, 1.55, 10),
  level('Windbreak', SKYHOLD, ['driller', 'cannoneer', 'rallier'], 8, 'hard', 150, 2, 1.6, 10),
  level('Golden Gate', THRONE, ['bomber', 'driller', 'medic'], 8, 'hard', 130, 1, 1.7, 11),
  level('Storm Warden', THRONE, ['cannoneer', 'bomber', 'rallier'], 9, 'hard', 160, 2, 1.8, 11),
  level('Royal Guard', CITADEL, ['driller', 'bomber', 'rallier'], 9, 'hard', 140, 0, 1.9, 12),
  level('The Sky Throne', THRONE, ['bomber', 'driller', 'medic'], 10, 'hard', 160, 0, 2, 12)
];

/** Campaigns of CHAPTER_SIZE sieges each, unlocked in order. */
export const CHAPTERS = [
  { name: 'BORDER WARS', blurb: 'Learn the ropes' },
  { name: 'IRON HIGHLANDS', blurb: 'Stone walls and sharp winds' },
  { name: 'EMBER DUNES', blurb: 'Hot winds, hotter kegs' },
  { name: 'STORM CRAGS', blurb: 'Fight the gale' },
  { name: 'SKY CITADEL', blurb: 'The final ascent' }
];

/** turnCount counts both sides; the player moves first. */
export function playerShots(turnCount: number): number {
  return Math.ceil(turnCount / 2);
}

export function starsFor(won: boolean, survivors: number, turnCount: number, par: number): number {
  if (!won) return 0;
  // The winning shot does not advance turnCount, so count it here.
  return 1 + (survivors >= 2 ? 1 : 0) + (playerShots(turnCount + 1) <= par ? 1 : 0);
}
