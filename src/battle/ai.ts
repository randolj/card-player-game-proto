import { clamp, dist } from '../core/math';
import { getCard } from '../data/cards';
import { aiWantsAbility } from './abilities';
import { coreOf, enemyCoreOf, gap, gapToCore, nearestEnemyUnit, unitById } from './combat';
import { HAND_SIZE, type BattleState, type Commander, type Unit } from './types';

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

/**
 * Nudges a movement direction around a blocking rock. Ground units only —
 * flyers pass straight over terrain.
 */
function avoidObstacles(s: BattleState, u: Unit, dx: number, dy: number): [number, number] {
  if (u.stats.flying) return [dx, dy];
  const look = u.stats.radius + 34;
  const ax = u.x + dx * look;
  const ay = u.y + dy * look;
  for (const o of s.obstacles) {
    const pad = u.stats.radius * 0.7;
    if (ax < o.x - pad || ax > o.x + o.w + pad || ay < o.y - pad || ay > o.y + o.h + pad) continue;
    // Slide along whichever axis of the rock we are closer to escaping.
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    const nx = u.x - cx;
    const ny = u.y - cy;
    const side = Math.abs(nx) / (o.w / 2) > Math.abs(ny) / (o.h / 2);
    if (side) {
      const sign = Math.sign(ny) || 1;
      return normalize(dx * 0.35, dy * 0.35 + sign);
    }
    const sign = Math.sign(nx) || 1;
    return normalize(dx * 0.35 + sign, dy * 0.35);
  }
  return [dx, dy];
}

function normalize(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y);
  return l < 1e-4 ? [0, 0] : [x / l, y / l];
}

export function unitAiIntent(s: BattleState, u: Unit): UnitIntent {
  const mode = behaviourFor(s, u);
  if (mode === 'statue') return { ...IDLE, aimX: u.x + Math.cos(u.facing), aimY: u.y + Math.sin(u.facing) };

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
    [dx, dy] = avoidObstacles(s, u, dx, dy);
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
