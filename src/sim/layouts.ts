import { CASTLE_COLS, CASTLE_ROWS } from './types';

/** '#' stone, 'w' wood, '.' empty, 'H' hero slot (empty room, needs support below). */
export const LAYOUTS: string[][] = [
  [
    '..w..w..',
    '.wwwwww.',
    '.wH..Hw.',
    '##wwww##',
    '#.H....#',
    '########',
    '########'
  ],
  [
    '#......#',
    '#w.HH.w#',
    '#wwwwww#',
    '#.H....#',
    '#wwwwww#',
    '########',
    '#w####w#'
  ],
  [
    '..#..#..',
    '..w..w..',
    '.wwHHww.',
    '.#wwww#.',
    '##.H..##',
    '########',
    '########'
  ]
];

export const DEFAULT_LAYOUT = LAYOUTS[0];
export const BUILD_BUDGET = 70;
export const STONE_COST = 2;
export const WOOD_COST = 1;

export interface LayoutCheck { ok: boolean; cost: number; heroes: number; error?: string }

export function validateLayout(layout: string[], heroCount: number, budget = BUILD_BUDGET): LayoutCheck {
  let cost = 0, heroes = 0;
  if (layout.length !== CASTLE_ROWS || layout.some(r => r.length !== CASTLE_COLS)) {
    return { ok: false, cost: 0, heroes: 0, error: 'Bad layout size' };
  }
  for (let r = 0; r < CASTLE_ROWS; r++) {
    for (let c = 0; c < CASTLE_COLS; c++) {
      const ch = layout[r][c];
      if (ch === '#') cost += STONE_COST;
      else if (ch === 'w') cost += WOOD_COST;
      else if (ch === 'H') heroes++;
    }
  }
  if (heroes !== heroCount) return { ok: false, cost, heroes, error: `Place exactly ${heroCount} heroes (${heroes} placed)` };
  if (cost > budget) return { ok: false, cost, heroes, error: `Over budget by ${cost - budget}` };
  for (let r = 0; r < CASTLE_ROWS - 1; r++) {
    for (let c = 0; c < CASTLE_COLS; c++) {
      if (layout[r][c] === 'H' && layout[r + 1][c] !== '#' && layout[r + 1][c] !== 'w') {
        return { ok: false, cost, heroes, error: 'Every hero needs a block under them' };
      }
    }
  }
  return { ok: true, cost, heroes };
}
