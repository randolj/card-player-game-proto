import type { Rng } from '../core/rng';
import type { CardStats } from '../data/cards';
import type { InactiveMode } from '../meta/store';

export type Team = 0 | 1;

export type StatusKind = 'slow' | 'root' | 'haste' | 'burn';

export interface StatusEffect {
  kind: StatusKind;
  /** Battle time at which this expires. */
  until: number;
  /** Slow/haste: fraction. Burn: damage per second. */
  magnitude: number;
  sourceTeam: Team;
}

export interface Dash {
  time: number;
  dx: number;
  dy: number;
  speed: number;
  damage: number;
  radius: number;
  /** Units already hit by this dash, so each is struck once. */
  hits: Set<number>;
  trail: string;
}

export interface Channel {
  id: string;
  time: number;
  tickTimer: number;
  interval: number;
  onTick: (s: BattleState, u: Unit) => void;
  /** Movement multiplier while channelling. */
  moveMul: number;
}

export interface Unit {
  id: number;
  team: Team;
  cardId: string;
  level: number;
  stats: CardStats;

  x: number;
  y: number;
  /** Knockback / impulse velocity, decays each frame. */
  kx: number;
  ky: number;
  facing: number;
  /** Smoothed movement magnitude 0-1, drives the walk animation. */
  gait: number;
  bob: number;

  hp: number;
  maxHp: number;
  /** Level/power-scaled damage before control modifiers. */
  baseDamage: number;
  /** `baseDamage` after the inactive-troop efficiency penalty; what actually lands. */
  damage: number;

  attackTimer: number;
  abilityTimer: number;
  abilityCooldown: number;
  /** Counts down during an attack swing; drives the lunge animation. */
  swing: number;

  statuses: StatusEffect[];
  targetId: number | null;
  /** true when the current target is the enemy core rather than a unit. */
  targetIsCore: boolean;
  retargetTimer: number;

  alive: boolean;
  spawnAt: number;
  /** Battle time of death, for the fade-out. */
  deadAt: number;
  flash: number;
  controlled: boolean;
  /** Fades the "you are here" marker in when control lands on this unit. */
  controlGlow: number;

  dash: Dash | null;
  channel: Channel | null;

  /** Training dummies: never move, never attack, regardless of team behaviour. */
  frozen: boolean;

  /**
   * Which way round the obstacle in front of us (+1 / -1, 0 for none). Held for
   * `avoidTimer` so a unit cannot swap sides every frame and vibrate in place.
   */
  avoidSide: number;
  avoidTimer: number;
  /** Short sidestep used to peel a wedged unit off whatever it is grinding. */
  nudgeX: number;
  nudgeY: number;
  nudgeTimer: number;
  /** Blocks the stuck detector from re-triggering while a sidestep is running. */
  stuckCooldown: number;
  /** Position sampled at the start of the current progress window. */
  progressX: number;
  progressY: number;
  progressTimer: number;

  /** Sprite facing, with hysteresis so a unit aiming near vertical does not flicker. */
  faceLeft: boolean;

  /** Steering output for this frame, written by player input or the AI. */
  moveX: number;
  moveY: number;
}

export type ProjectileKind = 'stone' | 'ice' | 'fire' | 'dragonfire' | 'ember';

export interface Projectile {
  id: number;
  team: Team;
  ownerId: number;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  splash: number;
  ttl: number;
  pierce: number;
  hits: Set<number>;
  slow: number;
  slowTime: number;
  burn: number;
  burnTime: number;
  color: string;
  spin: number;
  /** Flying projectiles pass over obstacles. */
  overTerrain: boolean;
}

export type FxKind = 'ring' | 'burst' | 'spark' | 'text' | 'slash' | 'smoke' | 'flame' | 'marker' | 'shock';

export interface Fx {
  kind: FxKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  size: number;
  size2: number;
  color: string;
  text: string;
  rot: number;
  /** Draw above units instead of on the ground. */
  overhead: boolean;
}

export interface Core {
  team: Team;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  damage: number;
  range: number;
  fireTimer: number;
  flash: number;
  spin: number;
}

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Stable per-rock randomness for the renderer. */
  seed: number;
}

export interface Commander {
  team: Team;
  isPlayer: boolean;
  deck: string[];
  levels: Record<string, number>;
  /** Cycling draw queue; the first `handSize` entries are the hand. */
  queue: string[];
  energy: number;
  maxEnergy: number;
  /** Energy per second, before the late-game ramp. */
  regen: number;
  /** Multiplier on unit HP and damage for this side. */
  power: number;
  aggression: number;
  /** AI think timer. */
  playTimer: number;
}

export type Phase = 'countdown' | 'playing' | 'over';

export interface BattleResult {
  winner: Team | null;
  reason: 'core' | 'time';
}

export interface BattleSettings {
  inactiveMode: InactiveMode;
  inactiveEfficiency: number;
  damageNumbers: boolean;
  autoControlOnDeploy: boolean;
}

export type BattleEvent =
  | 'hit'
  | 'crit'
  | 'death'
  | 'deploy'
  | 'ability'
  | 'switch'
  | 'coreHit'
  | 'win'
  | 'lose';

/** Counters for things the player personally did — drives the tutorial and post-match stats. */
export interface BattleTelemetry {
  playerDeploys: number;
  playerAttacks: number;
  playerAbilities: number;
  switches: number;
}

export interface BattleState {
  time: number;
  phase: Phase;
  countdown: number;
  duration: number;
  arena: { w: number; h: number };
  obstacles: Obstacle[];
  units: Unit[];
  projectiles: Projectile[];
  fx: Fx[];
  cores: [Core, Core];
  commanders: [Commander, Commander];
  controlledId: number | null;
  nextId: number;
  rng: Rng;
  result: BattleResult | null;
  settings: BattleSettings;
  /** Screen-shake energy, decays. */
  shake: number;
  opponentIndex: number;
  telemetry: BattleTelemetry;
  /** Drained by the presentation layer each frame to fire sounds. */
  events: BattleEvent[];
  /** Energy regen multiplier that ramps up late in the match. */
  regenRamp: number;
}

export const HAND_SIZE = 4;
export const MAX_ENERGY = 10;
export const START_ENERGY = 5;
export const BASE_REGEN = 1 / 1.15;
/** Seconds after which energy flows twice as fast. */
export const RAMP_AT = 70;
export const MATCH_DURATION = 180;
