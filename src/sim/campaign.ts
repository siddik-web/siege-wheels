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
  level('The Iron Citadel', CITADEL, ['bomber', 'driller', 'rallier'], 6, 'hard', 90, 0, 1.5, 12)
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
