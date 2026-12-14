import type { HeroKind } from './sim/types';
import type { Daily } from './sim/rewards';
import { EMPTY_STATS, type Stats } from './sim/progress';
import { BUILD_BUDGET, DEFAULT_LAYOUT, validateLayout } from './sim/layouts';

export interface SaveData {
  trophies: number;
  coins: number;
  levels: Record<HeroKind, number>;
  crew: HeroKind[];
  layout: string[];
  upgrades: { armor: number; budget: number };
  stars: number[]; // best star rating per campaign level
  daily: Daily;
  winStreak: number;
  xp: number;
  stats: Stats;
  achievements: string[];
  claims: string[]; // chapter rewards already paid
}

const KEY = 'siege-wheels-save-v1';

const DEFAULT: SaveData = {
  trophies: 0,
  coins: 100,
  levels: { cannoneer: 1, bomber: 1, driller: 1, medic: 1, rallier: 1 },
  crew: ['cannoneer', 'bomber', 'medic'],
  layout: DEFAULT_LAYOUT,
  upgrades: { armor: 0, budget: 0 },
  stars: [],
  daily: { last: '', streak: 0 },
  winStreak: 0,
  xp: 0,
  stats: EMPTY_STATS,
  achievements: [],
  claims: []
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<SaveData>;
      const upgrades = { ...DEFAULT.upgrades, ...(d.upgrades ?? {}) };
      const budget = BUILD_BUDGET + BUDGET_PER_LEVEL * upgrades.budget;
      return {
        ...DEFAULT, ...d, upgrades,
        stars: [...(d.stars ?? [])],
        stats: { ...EMPTY_STATS, ...(d.stats ?? {}) },
        achievements: [...(d.achievements ?? [])],
        claims: [...(d.claims ?? [])],
        daily: { ...DEFAULT.daily, ...(d.daily ?? {}) },
        levels: { ...DEFAULT.levels, ...(d.levels ?? {}) },
        crew: d.crew?.length === 3 ? d.crew : DEFAULT.crew,
        layout: d.layout && validateLayout(d.layout, 3, budget).ok ? d.layout : DEFAULT.layout
      };
    }
  } catch { /* storage unavailable */ }
  return structuredClone(DEFAULT);
}

export function writeSave(s: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function upgradeCost(level: number): number {
  return 40 * level;
}

export const MAX_UPGRADE = 5;
export const ARMOR_PER_LEVEL = 0.12;
export const BUDGET_PER_LEVEL = 8;

export function castleUpgradeCost(level: number): number {
  return 60 * (level + 1);
}
export function armorMul(s: SaveData): number {
  return 1 + ARMOR_PER_LEVEL * s.upgrades.armor;
}
export function budgetFor(s: SaveData): number {
  return BUILD_BUDGET + BUDGET_PER_LEVEL * s.upgrades.budget;
}
