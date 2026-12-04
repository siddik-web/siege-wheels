import type { HeroDef, HeroKind } from './types';

export const HERO_DEFS: Record<HeroKind, HeroDef> = {
  cannoneer: {
    kind: 'cannoneer', name: 'Cannoneer', blurb: 'Reliable blast. Good all-rounder.',
    color: 0xe4572e, damage: 34, radius: 34, pierce: 0, gravityMul: 1, hp: 70
  },
  bomber: {
    kind: 'bomber', name: 'Bomber', blurb: 'Huge lobbed bomb. Wide blast.',
    color: 0xf3a712, damage: 46, radius: 58, pierce: 0, gravityMul: 1.25, hp: 60
  },
  driller: {
    kind: 'driller', name: 'Driller', blurb: 'Bores through 3 blocks to hit what hides inside.',
    color: 0x7a7a8c, damage: 30, radius: 22, pierce: 3, gravityMul: 0.85, hp: 65
  },
  medic: {
    kind: 'medic', name: 'Medic', blurb: 'Heals the whole crew instead of firing.',
    color: 0x58b368, damage: 0, radius: 0, pierce: 0, gravityMul: 1, support: 'heal', hp: 60
  },
  rallier: {
    kind: 'rallier', name: 'Rallier', blurb: 'Next shot by any ally deals +60%.',
    color: 0x4c8fd6, damage: 0, radius: 0, pierce: 0, gravityMul: 1, support: 'rally', hp: 60
  }
};

export const ALL_KINDS: HeroKind[] = ['cannoneer', 'bomber', 'driller', 'medic', 'rallier'];

export function levelMul(level: number): number {
  return 1 + 0.12 * (level - 1);
}
