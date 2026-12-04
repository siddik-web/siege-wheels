export const CELL = 26;
export const GRAVITY = 900;
export const GROUND_Y = 450;
export const WORLD_W = 960;
export const WORLD_H = 540;
export const CASTLE_COLS = 8;
export const CASTLE_ROWS = 7;
export const MAX_SPEED = 720;

export type Side = 0 | 1;
export type Material = 'wood' | 'stone';
export type HeroKind = 'cannoneer' | 'bomber' | 'driller' | 'medic' | 'rallier';

export interface Block {
  material: Material;
  hp: number;
  maxHp: number;
}

export interface Hero {
  id: number;
  kind: HeroKind;
  side: Side;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  level: number;
  buff: number; // damage multiplier for next shot (rallier)
  alive: boolean;
}

export interface Castle {
  side: Side;
  x: number; // left edge in world px
  cells: (Block | null)[][]; // [row][col], row 0 is top
}

export interface Shot {
  heroId: number;
  angle: number; // radians, 0 = toward enemy horizontally, positive = up
  power: number; // 0..1
}

export interface HeroDef {
  kind: HeroKind;
  name: string;
  blurb: string;
  color: number;
  damage: number;
  radius: number;
  pierce: number;
  gravityMul: number;
  support?: 'heal' | 'rally';
  hp: number;
}

export interface BattleState {
  seed: number;
  castles: [Castle, Castle];
  heroes: Hero[];
  turn: Side;
  turnCount: number;
  winner: Side | null;
  initialBlocks: [number, number];
  rngState: number;
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heroId: number;
  pierceLeft: number;
}

export interface ImpactEvent {
  x: number;
  y: number;
  radius: number;
  kind: 'explosion' | 'bore' | 'heal' | 'rally' | 'miss';
}
