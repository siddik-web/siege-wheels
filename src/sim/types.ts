export const CELL = 26;
export const GRAVITY = 900;
export const GROUND_Y = 450;
export const WORLD_W = 960;
export const WORLD_H = 540;
export const CASTLE_COLS = 8;
export const CASTLE_ROWS = 7;
export const MAX_SPEED = 900; // lets every hero, lobbed bombs included, reach the far castle
/** Farthest a block may reach sideways from a column that stands on the chassis. */
export const MAX_SPAN = 3;
export const CHARGE_FULL = 100;

export type Side = 0 | 1;
export type Material = 'wood' | 'stone' | 'tnt';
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
  super?: boolean; // spend a full charge meter for a bigger hit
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
  wind: number; // horizontal acceleration in px/s^2, positive = rightwards
  windMax: number;
  charge: [number, number]; // super meter per side, 0..CHARGE_FULL
}

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heroId: number;
  pierceLeft: number;
  bored: string[]; // blocks already drilled through
  super: boolean;
}

export interface ImpactEvent {
  x: number;
  y: number;
  radius: number;
  kind: 'explosion' | 'bore' | 'heal' | 'rally' | 'miss';
}
