import { clamp, dist } from '../core/math';
import { getCard } from '../data/cards';
import { aiWantsAbility } from './abilities';
import { coreOf, enemyCoreOf, gap, gapToCore, nearestEnemyUnit, unitById } from './combat';
import { HAND_SIZE, type BattleState, type Commander, type Obstacle, type Unit } from './types';

export interface UnitIntent {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  wantAttack: boolean;
  wantAbility: boolean;
}

const IDLE: UnitIntent = { moveX: 0, moveY: 0, aimX: 0, aimY: 0, wantAttack: false, wantAbility: false };

/** Which behaviour a non-player-driven unit uses this frame. */
function behaviourFor(s: BattleState, u: Unit): 'ai' | 'guard' | 'statue' {
  // Only the player's own idle troops honour the inactive-mode setting.
  if (u.team !== 0) return 'ai';
  return s.settings.inactiveMode;
}

/** How long a unit commits to one way around a rock before reconsidering. */
export const AVOID_HOLD = 0.9;
/** How long an unstick detour runs once a unit is detected as jammed. */
export const DETOUR_TIME = 1.4;

function normalize(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y);
  return l < 1e-4 ? [0, 0] : [x / l, y / l];
}

/** How far ahead a unit plans its path around terrain. */
const LOOK_AHEAD = 150;

/**
 * Segment-vs-AABB test (slab method). Only reports a hit when the unit's actual
 * path passes through the rock — a rock merely *near* the unit is not a reason
 * to steer, which is what made units swerve around obstacles they would have
 * walked cleanly past.
 */
function segmentHitsBox(
  px: number,
  py: number,
  dx: number,
  dy: number,
  maxT: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  let tMin = 0;
  let tMax = maxT;
  if (Math.abs(dx) < 1e-6) {
    if (px < x0 || px > x1) return false;
  } else {
    let ta = (x0 - px) / dx;
    let tb = (x1 - px) / dx;
    if (ta > tb) [ta, tb] = [tb, ta];
    tMin = Math.max(tMin, ta);
    tMax = Math.min(tMax, tb);
    if (tMin > tMax) return false;
  }
  if (Math.abs(dy) < 1e-6) {
    if (py < y0 || py > y1) return false;
  } else {
    let ta = (y0 - py) / dy;
    let tb = (y1 - py) / dy;
    if (ta > tb) [ta, tb] = [tb, ta];
    tMin = Math.max(tMin, ta);
    tMax = Math.min(tMax, tb);
    if (tMin > tMax) return false;
  }
  return tMax >= 0 && tMin <= maxT;
}

function rockOnPath(s: BattleState, u: Unit, dx: number, dy: number): Obstacle | null {
  const m = u.stats.radius + 8;
  for (const o of s.obstacles) {
    if (segmentHitsBox(u.x, u.y, dx, dy, LOOK_AHEAD, o.x - m, o.y - m, o.x + o.w + m, o.y + o.h + m)) {
      return o;
    }
  }
  return null;
}

/**
 * Aims at the corner of the rock that gets us past it with the least deviation,
 * and commits to that side. Steering at a fixed corner is stable and
 * self-terminating: once the unit rounds it, the path is clear and it resumes.
 */
function roundCorner(u: Unit, o: Obstacle, dx: number, dy: number): [number, number] {
  const m = u.stats.radius + 12;
  const corners: Array<[number, number]> = [
    [o.x - m, o.y - m],
    [o.x + o.w + m, o.y - m],
    [o.x + o.w + m, o.y + o.h + m],
    [o.x - m, o.y + o.h + m],
  ];
  // Lateral offset of each corner relative to the straight-line path.
  const px = -dy;
  const py = dx;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minC = corners[0];
  let maxC = corners[0];
  for (const c of corners) {
    const lat = (c[0] - u.x) * px + (c[1] - u.y) * py;
    if (lat < minLat) {
      minLat = lat;
      minC = c;
    }
    if (lat > maxLat) {
      maxLat = lat;
      maxC = c;
    }
  }

  if (u.avoidTimer <= 0 || u.avoidSide === 0) {
    u.avoidSide = Math.abs(minLat) <= Math.abs(maxLat) ? -1 : 1;
  }
  // Refresh the hold every frame we remain blocked, so the choice cannot flip
  // halfway around the rock.
  u.avoidTimer = AVOID_HOLD;

  const c = u.avoidSide < 0 ? minC : maxC;
  // Bias toward the goal so rounding a corner can never turn into a reversal.
  return normalize((c[0] - u.x) * 0.8 + dx * 40, (c[1] - u.y) * 0.8 + dy * 40);
}

/** Steers a ground unit around terrain, and applies any active unstick sidestep. */
function steerAround(s: BattleState, u: Unit, dx: number, dy: number): [number, number] {
  let ox = dx;
  let oy = dy;
  if (!u.stats.flying) {
    const rock = rockOnPath(s, u, dx, dy);
    if (rock) [ox, oy] = roundCorner(u, rock, dx, dy);
    else if (u.avoidTimer <= 0) u.avoidSide = 0;
  }
  if (u.nudgeTimer > 0) {
    // The goal still leads; the sidestep only peels us off what we were grinding.
    return normalize(ox + u.nudgeX * 0.6, oy + u.nudgeY * 0.6);
  }
  return [ox, oy];
}

export function unitAiIntent(s: BattleState, u: Unit): UnitIntent {
  const mode = behaviourFor(s, u);
  if (u.frozen || mode === 'statue') {
    return { ...IDLE, aimX: u.x + Math.cos(u.facing), aimY: u.y + Math.sin(u.facing) };
  }

  // --- pick a target ---
  if (u.retargetTimer <= 0) {
    u.retargetTimer = 0.28 + s.rng.next() * 0.18;
    const current = u.targetIsCore ? null : unitById(s, u.targetId);
    const stillGood = current && gap(u, current) <= u.stats.aggroRange * 1.5;
    if (!stillGood) {
      const next = nearestEnemyUnit(s, u, u.stats.aggroRange);
      if (next) {
        u.targetId = next.id;
        u.targetIsCore = false;
      } else {
        u.targetId = null;
        u.targetIsCore = true;
      }
    }
  }

  const core = enemyCoreOf(s, u.team);
  const target = u.targetIsCore ? null : unitById(s, u.targetId);
  if (!target && !u.targetIsCore) {
    u.targetIsCore = true;
    u.targetId = null;
  }

  const tx = target ? target.x : core.x;
  const ty = target ? target.y : core.y;
  const reach = target ? gap(u, target) : gapToCore(u, core);
  const inRange = reach <= u.stats.attackRange;

  const intent: UnitIntent = {
    moveX: 0,
    moveY: 0,
    aimX: tx,
    aimY: ty,
    wantAttack: inRange,
    wantAbility: false,
  };

  if (mode === 'guard') {
    // Hold the ground you were left on, but do not stand there being shot at.
    intent.wantAttack = inRange;
    intent.wantAbility = inRange && aiWantsAbility(s, u);
    return intent;
  }

  if (!inRange) {
    let [dx, dy] = normalize(tx - u.x, ty - u.y);
    [dx, dy] = steerAround(s, u, dx, dy);
    intent.moveX = dx;
    intent.moveY = dy;
  } else if (target && reach < u.stats.attackRange * 0.35 && u.stats.attackType === 'projectile') {
    // Shooters back away when something closes the distance.
    const [dx, dy] = normalize(u.x - tx, u.y - ty);
    intent.moveX = dx * 0.85;
    intent.moveY = dy * 0.85;
  }

  intent.wantAbility = aiWantsAbility(s, u);
  return intent;
}

// ---------------------------------------------------------------------------

export interface DeployDecision {
  handIndex: number;
  x: number;
  y: number;
}

/** Distance from `c`'s core at which an approaching enemy counts as a threat. */
const THREAT_RANGE = 560;

export function commanderDecision(s: BattleState, c: Commander): DeployDecision | null {
  const hand = c.queue.slice(0, HAND_SIZE);
  const affordable: number[] = [];
  for (let i = 0; i < hand.length; i++) {
    if (getCard(hand[i]).cost <= c.energy) affordable.push(i);
  }
  if (affordable.length === 0) return null;

  const own = coreOf(s, c.team);
  let threat: Unit | null = null;
  let threatD = Infinity;
  for (const u of s.units) {
    if (!u.alive || u.team === c.team) continue;
    const d = dist(u.x, u.y, own.x, own.y);
    if (d < threatD) {
      threatD = d;
      threat = u;
    }
  }
  const defending = !!threat && threatD < THREAT_RANGE;

  // Bank energy for a bigger play unless something needs answering now.
  const reserve = defending ? 0 : (1 - c.aggression) * 4;
  const playable = affordable.filter((i) => getCard(hand[i]).cost + reserve <= c.energy);
  if (playable.length === 0) return null;

  // Spend the largest thing available; ties broken toward the cheaper card.
  let pick = playable[0];
  for (const i of playable) if (getCard(hand[i]).cost > getCard(hand[pick]).cost) pick = i;

  const dir = c.team === 0 ? 1 : -1;
  const rearX = c.team === 0 ? s.arena.w * 0.16 : s.arena.w * 0.84;
  const frontX = c.team === 0 ? s.arena.w * 0.4 : s.arena.w * 0.6;

  let x: number;
  let y: number;
  if (defending && threat) {
    // Drop between the threat and the core, slightly behind the threat's approach.
    x = clamp(threat.x - dir * 120, Math.min(rearX, frontX), Math.max(rearX, frontX));
    y = clamp(threat.y + s.rng.float(-70, 70), 90, s.arena.h - 90);
  } else {
    x = frontX + s.rng.float(-70, 70);
    y = clamp(s.arena.h / 2 + s.rng.float(-1, 1) * s.arena.h * 0.32, 90, s.arena.h - 90);
  }

  return { handIndex: pick, x, y };
}

/** Seconds until the commander thinks again. Aggressive commanders deploy faster. */
export function commanderThinkDelay(s: BattleState, c: Commander): number {
  return s.rng.float(0.9, 2.2) / (0.55 + c.aggression);
}
