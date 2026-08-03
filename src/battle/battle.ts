import { clamp, dist, rotateToward } from '../core/math';
import { Rng } from '../core/rng';
import { ABILITY_INFO, getCard } from '../data/cards';
import type { Opponent } from '../data/opponents';
import { levelMultiplier } from '../data/rarity';
import { resolveDashHits, useAbility } from './abilities';
import { commanderDecision, commanderThinkDelay, DETOUR_TIME, unitAiIntent } from './ai';
import {
  addFx,
  addStatus,
  attackSpeedMultiplier,
  coreOf,
  damageCore,
  damageUnit,
  enemyCoreOf,
  enemyTeam,
  gapToCore,
  nearestEnemyUnit,
  pushEvent,
  spawnProjectile,
  speedMultiplier,
  splashDamage,
  unitById,
  unitsInCone,
} from './combat';
import {
  BASE_REGEN,
  HAND_SIZE,
  MATCH_DURATION,
  MAX_ENERGY,
  RAMP_AT,
  START_ENERGY,
  type BattleSettings,
  type BattleState,
  type Commander,
  type Core,
  type Obstacle,
  type Team,
  type Unit,
} from './types';

export const ARENA_W = 1760;
export const ARENA_H = 1000;
const CORE_RADIUS = 46;
const DEPLOY_MARGIN = 70;
/** Fraction of the arena each side may deploy into. */
const DEPLOY_SHARE = 0.44;
/** Seconds a corpse lingers before it is removed from the array. */
const CORPSE_TIME = 0.65;
/** How often a unit checks whether it is actually getting anywhere. */
const PROGRESS_WINDOW = 0.5;
/**
 * Fraction of the distance a unit should have covered in a progress window
 * before we call it jammed. Generous, because crowds legitimately slow units.
 */
const PROGRESS_RATIO = 0.32;

export interface ControlFrame {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  attack: boolean;
  /** Edge-triggered by the caller — true only on the frame the key went down. */
  ability: boolean;
}

export const NEUTRAL_FRAME: ControlFrame = {
  moveX: 0,
  moveY: 0,
  aimX: 0,
  aimY: 0,
  attack: false,
  ability: false,
};

export interface BattleOptions {
  playerDeck: string[];
  playerLevels: Record<string, number>;
  opponent: Opponent;
  opponentIndex: number;
  settings: BattleSettings;
  seed?: number;
  /** Overrides the match clock — the training battle has no time pressure. */
  duration?: number;
  /** Deals your hand in a fixed cheapest-first order instead of shuffling. */
  orderedHand?: boolean;
  /** The enemy commander banks energy but never deploys until released. */
  holdEnemyCommander?: boolean;
}

// ---------------------------------------------------------------------------
// construction

function makeObstacles(): Obstacle[] {
  const raw: [number, number, number, number][] = [
    [498, 168, 128, 132],
    [498, 700, 128, 132],
    [1134, 168, 128, 132],
    [1134, 700, 128, 132],
    [820, 428, 120, 144],
    [300, 452, 96, 96],
    [1364, 452, 96, 96],
  ];
  return raw.map(([x, y, w, h], i) => ({ x, y, w, h, seed: i * 97 + 13 }));
}

function makeCore(team: Team, hp: number): Core {
  return {
    team,
    x: team === 0 ? 148 : ARENA_W - 148,
    y: ARENA_H / 2,
    hp,
    maxHp: hp,
    radius: CORE_RADIUS,
    damage: 32,
    range: 250,
    fireTimer: 1.4,
    flash: 0,
    spin: 0,
  };
}

function makeCommander(
  team: Team,
  isPlayer: boolean,
  deck: string[],
  levels: Record<string, number>,
  power: number,
  aggression: number,
  regenRate: number,
  rng: Rng,
  ordered = false,
): Commander {
  return {
    team,
    isPlayer,
    deck: deck.slice(),
    levels,
    queue: ordered ? deck.slice().sort((a, b) => getCard(a).cost - getCard(b).cost) : rng.shuffle(deck),
    energy: START_ENERGY,
    maxEnergy: MAX_ENERGY,
    regen: BASE_REGEN * regenRate,
    power,
    aggression,
    playTimer: isPlayer ? Infinity : 1.2,
  };
}

export function createBattle(o: BattleOptions): BattleState {
  const rng = new Rng(o.seed ?? ((Math.random() * 0xffffffff) >>> 0));
  const enemyLevels: Record<string, number> = {};
  for (const id of o.opponent.deck) enemyLevels[id] = 1;

  const state: BattleState = {
    time: 0,
    phase: 'countdown',
    countdown: 2.4,
    duration: o.duration ?? MATCH_DURATION,
    arena: { w: ARENA_W, h: ARENA_H },
    obstacles: makeObstacles(),
    units: [],
    projectiles: [],
    fx: [],
    cores: [makeCore(0, 3200), makeCore(1, o.opponent.coreHp)],
    commanders: [
      makeCommander(0, true, o.playerDeck, o.playerLevels, 1, 0.5, 1, rng, o.orderedHand),
      makeCommander(1, false, o.opponent.deck, enemyLevels, o.opponent.skill, o.opponent.aggression, o.opponent.energyRate, rng),
    ],
    controlledId: null,
    nextId: 1,
    rng,
    result: null,
    settings: o.settings,
    shake: 0,
    opponentIndex: o.opponentIndex,
    telemetry: { playerDeploys: 0, playerAttacks: 0, playerAbilities: 0, switches: 0 },
    events: [],
    regenRamp: 1,
  };
  if (o.holdEnemyCommander) state.commanders[1].playTimer = Infinity;
  return state;
}

/** Lets the trainer start deploying once the drill is finished. */
export function releaseCommander(s: BattleState, team: Team): void {
  s.commanders[team].playTimer = 0.6;
}

/** Unfreezes every training dummy so the sparring match can begin for real. */
export function thawAll(s: BattleState): void {
  for (const u of s.units) u.frozen = false;
}

// ---------------------------------------------------------------------------
// spawning & deployment

export function spawnUnit(s: BattleState, team: Team, cardId: string, level: number, x: number, y: number): Unit {
  const card = getCard(cardId);
  const c = s.commanders[team];
  const power = c.isPlayer ? levelMultiplier(level) : c.power;
  const hp = Math.round(card.stats.hp * power);
  const damage = card.stats.damage * power;

  const u: Unit = {
    id: s.nextId++,
    team,
    cardId,
    level,
    stats: card.stats,
    x: clamp(x, card.stats.radius, s.arena.w - card.stats.radius),
    y: clamp(y, card.stats.radius, s.arena.h - card.stats.radius),
    kx: 0,
    ky: 0,
    facing: team === 0 ? 0 : Math.PI,
    gait: 0,
    bob: s.rng.float(0, Math.PI * 2),
    hp,
    maxHp: hp,
    baseDamage: damage,
    damage,
    attackTimer: 0.35,
    abilityTimer: 0,
    abilityCooldown: ABILITY_INFO[card.abilityId]?.cooldown ?? 8,
    swing: 0,
    statuses: [],
    targetId: null,
    targetIsCore: true,
    retargetTimer: 0,
    alive: true,
    spawnAt: s.time,
    deadAt: 0,
    flash: 0,
    controlled: false,
    controlGlow: 0,
    dash: null,
    channel: null,
    frozen: false,
    avoidSide: 0,
    avoidTimer: 0,
    nudgeX: 0,
    nudgeY: 0,
    nudgeTimer: 0,
    stuckCooldown: 0,
    progressX: x,
    progressY: y,
    progressTimer: PROGRESS_WINDOW,
    faceLeft: team === 1,
    moveX: 0,
    moveY: 0,
  };
  s.units.push(u);

  addFx(s, 'ring', u.x, u.y, {
    life: 0.45,
    size: 4,
    size2: card.stats.radius * 4.2,
    color: card.palette.accent,
  });
  addFx(s, 'burst', u.x, u.y - card.stats.radius, {
    life: 0.3,
    size: 6,
    size2: card.stats.radius * 2,
    color: '#ffffff',
  });
  return u;
}

/** Horizontal bounds of a team's deploy zone. */
export function deployZone(s: BattleState, team: Team): { x0: number; x1: number } {
  return team === 0
    ? { x0: DEPLOY_MARGIN, x1: s.arena.w * DEPLOY_SHARE }
    : { x0: s.arena.w * (1 - DEPLOY_SHARE), x1: s.arena.w - DEPLOY_MARGIN };
}

export function canDeployAt(s: BattleState, team: Team, x: number, y: number, radius: number): boolean {
  const zone = deployZone(s, team);
  if (x < zone.x0 || x > zone.x1) return false;
  if (y < DEPLOY_MARGIN || y > s.arena.h - DEPLOY_MARGIN) return false;
  for (const o of s.obstacles) {
    if (x > o.x - radius && x < o.x + o.w + radius && y > o.y - radius && y < o.y + o.h + radius) return false;
  }
  const enemy = enemyCoreOf(s, team);
  if (dist(x, y, enemy.x, enemy.y) < enemy.radius + radius + 40) return false;
  const own = coreOf(s, team);
  if (dist(x, y, own.x, own.y) < own.radius + radius + 6) return false;
  return true;
}

export function handOf(c: Commander): string[] {
  return c.queue.slice(0, HAND_SIZE);
}

export function nextCard(c: Commander): string {
  return c.queue[HAND_SIZE] ?? c.queue[0];
}

export type DeployFailure = 'phase' | 'index' | 'energy' | 'placement';

export function deployCard(
  s: BattleState,
  team: Team,
  handIndex: number,
  x: number,
  y: number,
): { ok: true; unit: Unit } | { ok: false; reason: DeployFailure } {
  if (s.phase !== 'playing') return { ok: false, reason: 'phase' };
  const c = s.commanders[team];
  const cardId = c.queue[handIndex];
  if (handIndex < 0 || handIndex >= HAND_SIZE || !cardId) return { ok: false, reason: 'index' };
  const card = getCard(cardId);
  if (c.energy < card.cost) return { ok: false, reason: 'energy' };
  if (!canDeployAt(s, team, x, y, card.stats.radius)) return { ok: false, reason: 'placement' };

  c.energy -= card.cost;
  c.queue.splice(handIndex, 1);
  c.queue.push(cardId);

  const unit = spawnUnit(s, team, cardId, c.levels[cardId] ?? 1, x, y);
  if (team === 0) s.telemetry.playerDeploys++;
  pushEvent(s, 'deploy');
  if (team === 0 && s.settings.autoControlOnDeploy) setControl(s, unit.id);
  return { ok: true, unit };
}

// ---------------------------------------------------------------------------
// control

export function controlledUnit(s: BattleState): Unit | null {
  return unitById(s, s.controlledId);
}

export function controllableUnits(s: BattleState): Unit[] {
  return s.units.filter((u) => u.alive && u.team === 0).sort((a, b) => a.id - b.id);
}

export function setControl(s: BattleState, unitId: number | null): void {
  const target = unitById(s, unitId);
  for (const u of s.units) u.controlled = false;
  s.controlledId = target ? target.id : null;
  if (target) {
    target.controlled = true;
    target.controlGlow = 1;
    addFx(s, 'marker', target.x, target.y, {
      life: 0.5,
      size: target.stats.radius * 3.4,
      size2: target.stats.radius * 1.3,
      color: '#7ee6ff',
    });
    pushEvent(s, 'switch');
  }
}

/** LEGO-style cycle through your own troops. `dir` is +1 or -1. */
export function switchControl(s: BattleState, dir: 1 | -1): boolean {
  const list = controllableUnits(s);
  if (list.length === 0) return false;
  const current = list.findIndex((u) => u.id === s.controlledId);
  const next = current < 0 ? (dir > 0 ? 0 : list.length - 1) : (current + dir + list.length) % list.length;
  if (list[next].id === s.controlledId) return false;
  setControl(s, list[next].id);
  s.telemetry.switches++;
  return true;
}

/** How much damage a unit actually deals — idle friendlies hit softer than the one you drive. */
function controlEfficiency(s: BattleState, u: Unit): number {
  if (u.team !== 0 || u.controlled) return 1;
  return clamp(s.settings.inactiveEfficiency, 0.1, 1);
}

// ---------------------------------------------------------------------------
// attacks

function performAttack(s: BattleState, u: Unit, aimX: number, aimY: number): void {
  if (!u.alive || u.attackTimer > 0 || u.channel || u.dash || u.frozen) return;
  const card = getCard(u.cardId);
  u.attackTimer = u.stats.attackCooldown / attackSpeedMultiplier(u);
  u.swing = 0.2;
  if (u.controlled) s.telemetry.playerAttacks++;

  if (u.stats.attackType === 'projectile') {
    const dx = aimX - u.x;
    const dy = aimY - u.y;
    const angle = Math.hypot(dx, dy) < 1 ? u.facing : Math.atan2(dy, dx);
    const kind = card.id === 'dragon' ? 'dragonfire' : card.id === 'frostsprite' ? 'ice' : card.id === 'pyromancer' ? 'fire' : 'stone';
    spawnProjectile(s, {
      team: u.team,
      ownerId: u.id,
      kind,
      x: u.x + Math.cos(angle) * (u.stats.radius + 6),
      y: u.y - u.stats.radius * 0.55 + Math.sin(angle) * (u.stats.radius + 6),
      angle,
      speed: u.stats.projectileSpeed ?? 300,
      damage: u.damage,
      color: card.palette.accent,
      radius: u.stats.splashRadius ? 12 : 7,
      splash: u.stats.splashRadius ?? 0,
      slow: card.id === 'frostsprite' ? 0.25 : 0,
      slowTime: card.id === 'frostsprite' ? 1.6 : 0,
      burn: card.id === 'dragon' ? 12 : 0,
      burnTime: card.id === 'dragon' ? 2 : 0,
      overTerrain: !!u.stats.flying,
      ttl: 3,
    });
    addFx(s, 'burst', u.x + Math.cos(angle) * u.stats.radius, u.y - u.stats.radius * 0.55 + Math.sin(angle) * u.stats.radius, {
      life: 0.16,
      size: 3,
      size2: 22,
      color: card.palette.accent,
    });
    return;
  }

  const reach = u.stats.radius + u.stats.attackRange;
  addFx(s, 'slash', u.x, u.y - u.stats.radius * 0.5, {
    life: 0.18,
    size: reach,
    size2: 0.85,
    rot: u.facing,
    color: card.palette.trim,
    overhead: true,
  });

  const targets = unitsInCone(s, u.team, u.x, u.y, u.facing, reach, 0.75);
  if (targets.length > 0) {
    if (u.stats.cleave) {
      for (const t of targets) {
        damageUnit(s, t, u.damage, { color: card.palette.accent });
        applyMeleeShove(u, t);
      }
    } else {
      let best = targets[0];
      let bestD = Infinity;
      for (const t of targets) {
        const d = dist(u.x, u.y, t.x, t.y) - t.stats.radius;
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      damageUnit(s, best, u.damage, { color: card.palette.accent });
      applyMeleeShove(u, best);
    }
  }

  const core = enemyCoreOf(s, u.team);
  if (gapToCore(u, core) <= u.stats.attackRange) {
    const dx = core.x - u.x;
    const dy = core.y - u.y;
    let diff = Math.abs(Math.atan2(dy, dx) - u.facing) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 1.1) damageCore(s, core, u.damage, card.palette.accent);
  }
}

function applyMeleeShove(u: Unit, t: Unit): void {
  const heavy = u.stats.radius > 24;
  if (!heavy) return;
  const dx = t.x - u.x;
  const dy = t.y - u.y;
  const l = Math.hypot(dx, dy) || 1;
  t.kx += (dx / l) * 90;
  t.ky += (dy / l) * 90;
}

// ---------------------------------------------------------------------------
// per-frame update

function updateStatuses(s: BattleState, u: Unit, dt: number): void {
  if (u.statuses.length === 0) return;
  for (let i = u.statuses.length - 1; i >= 0; i--) {
    const st = u.statuses[i];
    if (st.kind === 'burn') damageUnit(s, u, st.magnitude * dt, { quiet: true, color: '#ff9a4d', ignoreArmor: true });
    if (s.time >= st.until) u.statuses.splice(i, 1);
  }
}

function integrate(s: BattleState, u: Unit, dt: number): void {
  const mul = speedMultiplier(u);
  const channelMul = u.channel ? u.channel.moveMul : 1;
  const speed = u.stats.speed * mul * channelMul;

  if (u.dash) {
    u.x += u.dash.dx * u.dash.speed * dt;
    u.y += u.dash.dy * u.dash.speed * dt;
    resolveDashHits(s, u);
    addFx(s, 'spark', u.x, u.y - u.stats.radius * 0.4, {
      life: 0.24,
      size: u.stats.radius * 0.8,
      color: u.dash.trail,
    });
  } else {
    const len = Math.hypot(u.moveX, u.moveY);
    const nx = len > 1 ? u.moveX / len : u.moveX;
    const ny = len > 1 ? u.moveY / len : u.moveY;
    u.x += nx * speed * dt;
    u.y += ny * speed * dt;
    u.gait += (Math.min(1, len) * (mul > 0 ? 1 : 0) - u.gait) * Math.min(1, dt * 10);
  }

  u.x += u.kx * dt;
  u.y += u.ky * dt;
  const decay = Math.exp(-7 * dt);
  u.kx *= decay;
  u.ky *= decay;
  u.bob += dt * (3.4 + u.gait * 7);
}

function resolveCollisions(s: BattleState): void {
  const units = s.units;
  for (let i = 0; i < units.length; i++) {
    const a = units[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j];
      if (!b.alive) continue;
      // Flyers occupy their own layer, so they never jostle with ground troops.
      if (!!a.stats.flying !== !!b.stats.flying) continue;
      const min = a.stats.radius + b.stats.radius;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.001) {
        dx = s.rng.float(-1, 1);
        dy = s.rng.float(-1, 1);
        d = Math.hypot(dx, dy) || 1;
      }
      const overlap = min - d;
      const ma = a.stats.radius * a.stats.radius;
      const mb = b.stats.radius * b.stats.radius;
      const total = ma + mb;
      const pushA = (overlap * mb) / total;
      const pushB = (overlap * ma) / total;
      a.x -= (dx / d) * pushA;
      a.y -= (dy / d) * pushA;
      b.x += (dx / d) * pushB;
      b.y += (dy / d) * pushB;
    }
  }

  for (const u of units) {
    if (!u.alive) continue;
    if (!u.stats.flying) {
      for (const o of s.obstacles) {
        const r = u.stats.radius;
        if (u.x + r < o.x || u.x - r > o.x + o.w || u.y + r < o.y || u.y - r > o.y + o.h) continue;
        const left = u.x + r - o.x;
        const right = o.x + o.w - (u.x - r);
        const top = u.y + r - o.y;
        const bottom = o.y + o.h - (u.y - r);
        const m = Math.min(left, right, top, bottom);
        if (m === left) u.x = o.x - r;
        else if (m === right) u.x = o.x + o.w + r;
        else if (m === top) u.y = o.y - r;
        else u.y = o.y + o.h + r;
      }
    }
    for (const core of s.cores) {
      const min = u.stats.radius + core.radius;
      const dx = u.x - core.x;
      const dy = u.y - core.y;
      const d = Math.hypot(dx, dy);
      if (d < min && d > 0.001) {
        u.x = core.x + (dx / d) * min;
        u.y = core.y + (dy / d) * min;
      }
    }
    u.x = clamp(u.x, u.stats.radius, s.arena.w - u.stats.radius);
    u.y = clamp(u.y, u.stats.radius, s.arena.h - u.stats.radius);
  }
}

/**
 * Runs after collision resolution, which is the only place we can see whether a
 * unit's steering actually moved it. A unit that wants to move but is going
 * nowhere is wedged — against terrain, a core, or a crowd — so we commit it to a
 * detour rather than let it vibrate against the obstruction.
 */
function updateSteeringState(s: BattleState, dt: number): void {
  for (const u of s.units) {
    if (!u.alive) continue;
    u.avoidTimer = Math.max(0, u.avoidTimer - dt);
    u.nudgeTimer = Math.max(0, u.nudgeTimer - dt);
    u.stuckCooldown = Math.max(0, u.stuckCooldown - dt);

    // Sprite facing flips only past a dead zone, so aiming near vertical is stable.
    const cf = Math.cos(u.facing);
    if (cf < -0.1) u.faceLeft = true;
    else if (cf > 0.1) u.faceLeft = false;

    u.progressTimer -= dt;
    if (u.progressTimer > 0) continue;

    const travelled = dist(u.x, u.y, u.progressX, u.progressY);
    // speedMultiplier is 0 while rooted, which makes `expected` 0 and skips the check.
    const expected = u.stats.speed * speedMultiplier(u) * PROGRESS_WINDOW * PROGRESS_RATIO;
    const trying = Math.hypot(u.moveX, u.moveY) > 0.1 && !u.dash && !u.channel && !u.controlled;
    if (trying && travelled < expected && u.stuckCooldown <= 0) {
      // Try the other way round whatever we are stuck on...
      u.avoidSide = u.avoidSide === 0 ? (s.rng.next() < 0.5 ? -1 : 1) : -u.avoidSide;
      u.avoidTimer = DETOUR_TIME;
      // ...and sidestep perpendicular to the blocked heading for a moment.
      const len = Math.hypot(u.moveX, u.moveY) || 1;
      u.nudgeX = (-u.moveY / len) * u.avoidSide;
      u.nudgeY = (u.moveX / len) * u.avoidSide;
      u.nudgeTimer = 0.8;
      u.stuckCooldown = 1.6;
    }
    u.progressX = u.x;
    u.progressY = u.y;
    u.progressTimer = PROGRESS_WINDOW;
  }
}

function updateProjectiles(s: BattleState, dt: number): void {
  for (let i = s.projectiles.length - 1; i >= 0; i--) {
    const p = s.projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.ttl -= dt;
    p.spin += dt * 9;

    let dead = p.ttl <= 0 || p.x < -60 || p.x > s.arena.w + 60 || p.y < -60 || p.y > s.arena.h + 60;

    if (!dead && !p.overTerrain) {
      for (const o of s.obstacles) {
        if (p.x > o.x && p.x < o.x + o.w && p.y > o.y && p.y < o.y + o.h) {
          dead = true;
          addFx(s, 'burst', p.x, p.y, { life: 0.2, size: 4, size2: 20, color: p.color });
          break;
        }
      }
    }

    if (!dead) {
      for (const u of s.units) {
        if (!u.alive || u.team === p.team || p.hits.has(u.id)) continue;
        if (dist(p.x, p.y, u.x, u.y) > p.radius + u.stats.radius) continue;
        p.hits.add(u.id);
        if (p.splash > 0) {
          addFx(s, 'ring', p.x, p.y, { life: 0.34, size: 8, size2: p.splash, color: p.color });
          splashDamage(s, p.x, p.y, p.splash, p.damage, p.team, { color: p.color, knockback: 90 });
          if (p.burn > 0) {
            for (const o of s.units) {
              if (o.alive && o.team !== p.team && dist(p.x, p.y, o.x, o.y) <= p.splash + o.stats.radius) {
                addStatus(s, o, 'burn', p.burnTime, p.burn, p.team);
              }
            }
          }
          dead = true;
        } else {
          damageUnit(s, u, p.damage, { color: p.color });
          if (p.slow > 0) addStatus(s, u, 'slow', p.slowTime, p.slow, p.team);
          if (p.burn > 0) addStatus(s, u, 'burn', p.burnTime, p.burn, p.team);
          if (p.pierce > 0) p.pierce--;
          else dead = true;
        }
        if (dead) break;
      }
    }

    if (!dead) {
      const core = s.cores[enemyTeam(p.team)];
      if (dist(p.x, p.y, core.x, core.y) <= p.radius + core.radius) {
        if (p.splash > 0) {
          addFx(s, 'ring', p.x, p.y, { life: 0.34, size: 8, size2: p.splash, color: p.color });
          splashDamage(s, p.x, p.y, p.splash, p.damage, p.team, { color: p.color });
        } else {
          damageCore(s, core, p.damage, p.color);
        }
        dead = true;
      }
    }

    if (dead) s.projectiles.splice(i, 1);
  }
}

function updateCores(s: BattleState, dt: number): void {
  for (const core of s.cores) {
    core.flash = Math.max(0, core.flash - dt * 4);
    core.spin += dt * 0.7;
    if (core.hp <= 0) continue;
    core.fireTimer -= dt;
    if (core.fireTimer > 0) continue;

    let best: Unit | null = null;
    let bestD = Infinity;
    for (const u of s.units) {
      if (!u.alive || u.team === core.team) continue;
      const d = dist(core.x, core.y, u.x, u.y);
      if (d < bestD && d <= core.range) {
        bestD = d;
        best = u;
      }
    }
    if (!best) {
      core.fireTimer = 0.25;
      continue;
    }
    core.fireTimer = 1.15;
    const angle = Math.atan2(best.y - core.y, best.x - core.x);
    spawnProjectile(s, {
      team: core.team,
      ownerId: -1 - core.team,
      kind: 'ice',
      x: core.x + Math.cos(angle) * core.radius,
      y: core.y + Math.sin(angle) * core.radius,
      angle,
      speed: 420,
      damage: core.damage,
      color: core.team === 0 ? '#6ad4ff' : '#ff8a6a',
      radius: 8,
      overTerrain: true,
      ttl: 1.6,
    });
  }
}

function updateFx(s: BattleState, dt: number): void {
  for (let i = s.fx.length - 1; i >= 0; i--) {
    const f = s.fx[i];
    f.t += dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.kind === 'smoke' || f.kind === 'flame') {
      f.vx *= Math.exp(-2.4 * dt);
      f.vy = f.vy * Math.exp(-2.4 * dt) - 34 * dt;
    }
    if (f.t >= f.life) s.fx.splice(i, 1);
  }
}

function checkVictory(s: BattleState): void {
  if (s.result) return;
  if (s.cores[0].hp <= 0 || s.cores[1].hp <= 0) {
    const winner: Team | null =
      s.cores[0].hp <= 0 && s.cores[1].hp <= 0 ? null : s.cores[0].hp <= 0 ? 1 : 0;
    finish(s, winner, 'core');
    return;
  }
  if (s.time >= s.duration) {
    const a = s.cores[0].hp / s.cores[0].maxHp;
    const b = s.cores[1].hp / s.cores[1].maxHp;
    const winner: Team | null = Math.abs(a - b) < 0.005 ? null : a > b ? 0 : 1;
    finish(s, winner, 'time');
  }
}

function finish(s: BattleState, winner: Team | null, reason: 'core' | 'time'): void {
  s.phase = 'over';
  s.result = { winner, reason };
  pushEvent(s, winner === 0 ? 'win' : 'lose');
}

export function stepBattle(s: BattleState, dt: number, frame: ControlFrame): void {
  if (s.phase === 'over') {
    updateFx(s, dt);
    s.shake = Math.max(0, s.shake - dt * 2.4);
    return;
  }

  if (s.phase === 'countdown') {
    s.countdown -= dt;
    updateFx(s, dt);
    if (s.countdown <= 0) s.phase = 'playing';
    return;
  }

  s.time += dt;
  s.regenRamp = s.time >= RAMP_AT ? 2 : 1;

  for (const c of s.commanders) {
    c.energy = Math.min(c.maxEnergy, c.energy + c.regen * s.regenRamp * dt);
    if (c.isPlayer) continue;
    c.playTimer -= dt;
    if (c.playTimer <= 0) {
      c.playTimer = commanderThinkDelay(s, c);
      const decision = commanderDecision(s, c);
      if (decision) deployCard(s, c.team, decision.handIndex, decision.x, decision.y);
    }
  }

  const controlled = controlledUnit(s);

  for (const u of s.units) {
    if (!u.alive) continue;

    u.attackTimer = Math.max(0, u.attackTimer - dt);
    u.abilityTimer = Math.max(0, u.abilityTimer - dt);
    u.swing = Math.max(0, u.swing - dt);
    u.flash = Math.max(0, u.flash - dt * 5);
    u.controlGlow = Math.max(0, u.controlGlow - dt * 1.6);
    u.retargetTimer -= dt;
    u.damage = u.baseDamage * controlEfficiency(s, u);

    updateStatuses(s, u, dt);
    if (!u.alive) continue;

    if (u.dash) {
      u.dash.time -= dt;
      if (u.dash.time <= 0) u.dash = null;
    }
    if (u.channel) {
      u.channel.time -= dt;
      u.channel.tickTimer -= dt;
      if (u.channel.tickTimer <= 0) {
        u.channel.tickTimer = u.channel.interval;
        u.channel.onTick(s, u);
      }
      if (u.channel.time <= 0) u.channel = null;
    }

    let aimX: number;
    let aimY: number;
    let wantAttack: boolean;
    let wantAbility: boolean;

    if (u === controlled) {
      aimX = frame.aimX;
      aimY = frame.aimY;
      wantAttack = frame.attack;
      wantAbility = frame.ability;
      u.moveX = frame.moveX;
      u.moveY = frame.moveY;
      u.facing = rotateToward(u.facing, Math.atan2(aimY - u.y, aimX - u.x), dt * 22);
    } else {
      const intent = unitAiIntent(s, u);
      aimX = intent.aimX;
      aimY = intent.aimY;
      wantAttack = intent.wantAttack;
      wantAbility = intent.wantAbility;
      u.moveX = intent.moveX;
      u.moveY = intent.moveY;
      const facingTarget = Math.hypot(aimX - u.x, aimY - u.y) > 1 ? Math.atan2(aimY - u.y, aimX - u.x) : u.facing;
      u.facing = rotateToward(u.facing, facingTarget, dt * 9);
    }

    if (u.channel || u.dash) {
      u.moveX = u.channel ? u.moveX : 0;
      u.moveY = u.channel ? u.moveY : 0;
    }

    if (wantAbility) useAbility(s, u, aimX, aimY);
    if (wantAttack) performAttack(s, u, aimX, aimY);

    integrate(s, u, dt);
  }

  resolveCollisions(s);
  updateSteeringState(s, dt);
  updateProjectiles(s, dt);
  updateCores(s, dt);
  updateFx(s, dt);

  // Remove corpses once their fade-out has played.
  for (let i = s.units.length - 1; i >= 0; i--) {
    const u = s.units[i];
    if (!u.alive && s.time - u.deadAt > CORPSE_TIME) s.units.splice(i, 1);
  }

  // Control handoff when the troop you were driving dies.
  if (s.controlledId !== null && !unitById(s, s.controlledId)) {
    s.controlledId = null;
    const next = controllableUnits(s)[0];
    if (next) setControl(s, next.id);
  }

  s.shake = Math.max(0, s.shake - dt * 2.4);
  checkVictory(s);
}

/** Convenience for the HUD: the enemy unit currently closest to your core. */
export function biggestThreat(s: BattleState): Unit | null {
  const core = coreOf(s, 0);
  let best: Unit | null = null;
  let bestD = Infinity;
  for (const u of s.units) {
    if (!u.alive || u.team === 0) continue;
    const d = dist(u.x, u.y, core.x, core.y);
    if (d < bestD) {
      bestD = d;
      best = u;
    }
  }
  return best;
}

export { nearestEnemyUnit };
