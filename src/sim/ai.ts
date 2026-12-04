import { BattleState, CHARGE_FULL, Shot, Side } from './types';
import { HERO_DEFS } from './heroes';
import { canShoot, heroPos, mulberry32, traceShot } from './battle';

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface AIAction { shot?: Shot; support?: number }

/** Pick an action for `side`. Deterministic for a given state + seed. */
export function chooseAction(state: BattleState, side: Side, difficulty: Difficulty, seed: number): AIAction {
  const rng = mulberry32(seed + state.turnCount * 977);
  const mine = state.heroes.filter(h => h.side === side && h.alive);
  const foes = state.heroes.filter(h => h.side !== side && h.alive);
  if (mine.length === 0 || foes.length === 0) return {};

  // Occasionally use a support hero when it's useful.
  const supports = mine.filter(h => HERO_DEFS[h.kind].support);
  const shooters = mine.filter(h => canShoot(state, h));
  for (const s of supports) {
    const def = HERO_DEFS[s.kind];
    const hurt = mine.some(m => m.hp < m.maxHp * 0.6);
    if (def.support === 'heal' && hurt && rng() < 0.7) return { support: s.id };
    if (def.support === 'rally' && shooters.length > 0 && !shooters.some(m => m.buff > 1) && rng() < 0.4) return { support: s.id };
  }
  if (shooters.length === 0) return supports.length ? { support: supports[0].id } : {};

  const noise = difficulty === 'easy' ? 0.35 : difficulty === 'normal' ? 0.15 : 0.04;
  const target = foes.reduce((a, b) => (a.hp < b.hp ? a : b));
  const tp = heroPos(state, target);
  let best: { shot: Shot; err: number } | null = null;
  const trials = difficulty === 'easy' ? 25 : 70;
  for (let i = 0; i < trials; i++) {
    const shooter = shooters[Math.floor(rng() * shooters.length)];
    const angle = (15 + rng() * 65) * (Math.PI / 180);
    const power = 0.35 + rng() * 0.65;
    const shot: Shot = { heroId: shooter.id, angle, power, super: state.charge[side] >= CHARGE_FULL };
    const { end } = traceShot(state, shot);
    const err = Math.hypot(end.x - tp.x, end.y - tp.y);
    if (!best || err < best.err) best = { shot, err };
  }
  const b = best!.shot;
  return {
    shot: {
      heroId: b.heroId,
      super: b.super,
      angle: b.angle + (rng() - 0.5) * noise * 0.4,
      power: Math.max(0.3, Math.min(1, b.power + (rng() - 0.5) * noise * 0.5))
    }
  };
}
