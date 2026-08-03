import { clamp, dist } from '../core/math';
import { getCard } from '../data/cards';
import type {
  BattleEvent,
  BattleState,
  Core,
  Fx,
  Projectile,
  ProjectileKind,
  StatusKind,
  Team,
  Unit,
} from './types';

export function enemyTeam(t: Team): Team {
  return t === 0 ? 1 : 0;
}

export function unitById(s: BattleState, id: number | null): Unit | null {
  if (id === null) return null;
  const u = s.units.find((x) => x.id === id);
  return u && u.alive ? u : null;
}

export function coreOf(s: BattleState, team: Team): Core {
  return s.cores[team];
}

export function enemyCoreOf(s: BattleState, team: Team): Core {
  return s.cores[enemyTeam(team)];
}

export function pushEvent(s: BattleState, e: BattleEvent): void {
  if (s.events.length < 24) s.events.push(e);
}

/**
 * Death-time behaviour keyed by card id. Populated by `abilities.ts` at import
 * time so combat can trigger it without importing abilities (which imports combat).
 */
export const deathHooks: Record<string, (s: BattleState, u: Unit) => void> = {};

// --- effects ---------------------------------------------------------------

export function addFx(s: BattleState, kind: Fx['kind'], x: number, y: number, opts: Partial<Fx> = {}): void {
  // Hard cap so a big fight can never spiral into a frame-rate problem.
  if (s.fx.length > 420) return;
  s.fx.push({
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    t: 0,
    life: 0.4,
    size: 20,
    size2: 40,
    color: '#ffffff',
    text: '',
    rot: 0,
    overhead: false,
    ...opts,
  });
}

export function damageNumber(s: BattleState, x: number, y: number, amount: number, color: string): void {
  if (!s.settings.damageNumbers || amount <= 0) return;
  addFx(s, 'text', x + (s.rng.next() - 0.5) * 16, y, {
    text: String(Math.round(amount)),
    color,
    life: 0.75,
    vy: -46,
    size: 15,
    overhead: true,
  });
}

// --- statuses --------------------------------------------------------------

export function addStatus(
  s: BattleState,
  u: Unit,
  kind: StatusKind,
  duration: number,
  magnitude: number,
  sourceTeam: Team,
): void {
  const until = s.time + duration;
  const existing = u.statuses.find((st) => st.kind === kind && st.sourceTeam === sourceTeam);
  if (existing) {
    existing.until = Math.max(existing.until, until);
    existing.magnitude = Math.max(existing.magnitude, magnitude);
    return;
  }
  u.statuses.push({ kind, until, magnitude, sourceTeam });
}

export function hasStatus(u: Unit, kind: StatusKind): boolean {
  return u.statuses.some((st) => st.kind === kind);
}

export function statusMagnitude(u: Unit, kind: StatusKind): number {
  let m = 0;
  for (const st of u.statuses) if (st.kind === kind) m = Math.max(m, st.magnitude);
  return m;
}

/** Combined slow/haste/root multiplier applied to move speed. */
export function speedMultiplier(u: Unit): number {
  if (hasStatus(u, 'root')) return 0;
  const mul = (1 - statusMagnitude(u, 'slow')) * (1 + statusMagnitude(u, 'haste'));
  return clamp(mul, 0, 3);
}

/** Haste also speeds up attacks. */
export function attackSpeedMultiplier(u: Unit): number {
  return clamp(1 + statusMagnitude(u, 'haste'), 0.2, 3);
}

export function applyKnockback(u: Unit, fromX: number, fromY: number, force: number): void {
  const dx = u.x - fromX;
  const dy = u.y - fromY;
  const len = Math.hypot(dx, dy) || 1;
  // Heavier units shrug off more of the impulse.
  const mass = clamp(u.stats.radius / 16, 0.7, 2.6);
  u.kx += (dx / len) * (force / mass);
  u.ky += (dy / len) * (force / mass);
}

// --- damage ----------------------------------------------------------------

export interface DamageOpts {
  source?: Unit | null;
  /** Skips the hit spark and sound — used for damage-over-time ticks. */
  quiet?: boolean;
  color?: string;
  ignoreArmor?: boolean;
}

export function damageUnit(s: BattleState, target: Unit, amount: number, opts: DamageOpts = {}): number {
  if (!target.alive || amount <= 0) return 0;
  const armor = opts.ignoreArmor ? 0 : target.stats.armor;
  const dealt = Math.max(1, amount - armor);
  target.hp -= dealt;
  target.flash = Math.max(target.flash, opts.quiet ? 0.06 : 0.14);

  if (!opts.quiet) {
    addFx(s, 'burst', target.x, target.y - target.stats.radius * 0.6, {
      life: 0.22,
      size: 6,
      size2: target.stats.radius * 0.9,
      color: opts.color ?? '#fff2c8',
    });
    pushEvent(s, dealt > 90 ? 'crit' : 'hit');
  }
  damageNumber(s, target.x, target.y - target.stats.radius - 12, dealt, opts.color ?? '#ffe9a8');

  if (target.hp <= 0) killUnit(s, target);
  return dealt;
}

export function killUnit(s: BattleState, u: Unit): void {
  if (!u.alive) return;
  u.alive = false;
  u.hp = 0;
  u.deadAt = s.time;
  u.controlled = false;
  const card = getCard(u.cardId);
  addFx(s, 'ring', u.x, u.y, {
    life: 0.45,
    size: u.stats.radius * 0.5,
    size2: u.stats.radius * 2.4,
    color: card.palette.accent,
  });
  for (let i = 0; i < 7; i++) {
    const a = s.rng.next() * Math.PI * 2;
    const sp = s.rng.float(40, 150);
    addFx(s, 'smoke', u.x, u.y - u.stats.radius * 0.5, {
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      life: s.rng.float(0.4, 0.8),
      size: s.rng.float(5, 12),
      color: card.palette.shade,
    });
  }
  pushEvent(s, 'death');
  s.shake = Math.min(1.4, s.shake + u.stats.radius / 90);
  deathHooks[u.cardId]?.(s, u);
}

export function damageCore(s: BattleState, core: Core, amount: number, color = '#ffd6a0'): void {
  if (core.hp <= 0 || amount <= 0) return;
  core.hp = Math.max(0, core.hp - amount);
  core.flash = 0.2;
  addFx(s, 'burst', core.x, core.y - core.radius * 0.4, {
    life: 0.26,
    size: 8,
    size2: core.radius,
    color,
  });
  damageNumber(s, core.x, core.y - core.radius - 20, amount, color);
  pushEvent(s, 'coreHit');
  s.shake = Math.min(1.6, s.shake + 0.28);
}

/** Area damage against everything hostile to `team`, with linear falloff to 50% at the edge. */
export function splashDamage(
  s: BattleState,
  x: number,
  y: number,
  radius: number,
  amount: number,
  team: Team,
  opts: DamageOpts & { knockback?: number; exclude?: Set<number> } = {},
): void {
  for (const u of s.units) {
    if (!u.alive || u.team === team) continue;
    if (opts.exclude?.has(u.id)) continue;
    const d = dist(x, y, u.x, u.y);
    if (d > radius + u.stats.radius) continue;
    const falloff = 1 - 0.5 * clamp(d / radius, 0, 1);
    damageUnit(s, u, amount * falloff, opts);
    if (opts.knockback) applyKnockback(u, x, y, opts.knockback * falloff);
  }
  const core = enemyCoreOf(s, team);
  if (dist(x, y, core.x, core.y) <= radius + core.radius) {
    damageCore(s, core, amount * 0.6);
  }
}

// --- projectiles -----------------------------------------------------------

export interface ProjectileOpts {
  team: Team;
  ownerId: number;
  kind: ProjectileKind;
  x: number;
  y: number;
  angle: number;
  speed: number;
  damage: number;
  color: string;
  radius?: number;
  splash?: number;
  ttl?: number;
  pierce?: number;
  slow?: number;
  slowTime?: number;
  burn?: number;
  burnTime?: number;
  overTerrain?: boolean;
}

export function spawnProjectile(s: BattleState, o: ProjectileOpts): Projectile {
  const p: Projectile = {
    id: s.nextId++,
    team: o.team,
    ownerId: o.ownerId,
    kind: o.kind,
    x: o.x,
    y: o.y,
    vx: Math.cos(o.angle) * o.speed,
    vy: Math.sin(o.angle) * o.speed,
    damage: o.damage,
    radius: o.radius ?? 7,
    splash: o.splash ?? 0,
    ttl: o.ttl ?? 2.6,
    pierce: o.pierce ?? 0,
    hits: new Set<number>(),
    slow: o.slow ?? 0,
    slowTime: o.slowTime ?? 0,
    burn: o.burn ?? 0,
    burnTime: o.burnTime ?? 0,
    color: o.color,
    spin: s.rng.float(0, Math.PI * 2),
    overTerrain: o.overTerrain ?? false,
  };
  s.projectiles.push(p);
  return p;
}

// --- targeting -------------------------------------------------------------

/** Nearest living enemy unit within `maxDist` of `u` (centre to centre, minus radii). */
export function nearestEnemyUnit(s: BattleState, u: Unit, maxDist: number): Unit | null {
  let best: Unit | null = null;
  let bestD = Infinity;
  for (const o of s.units) {
    if (!o.alive || o.team === u.team) continue;
    const d = dist(u.x, u.y, o.x, o.y) - o.stats.radius;
    if (d < bestD && d <= maxDist) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

/** Gap between two units' edges. */
export function gap(a: Unit, b: Unit): number {
  return dist(a.x, a.y, b.x, b.y) - a.stats.radius - b.stats.radius;
}

export function gapToCore(u: Unit, c: Core): number {
  return dist(u.x, u.y, c.x, c.y) - u.stats.radius - c.radius;
}

/** Every living enemy of `team` whose body overlaps the cone at (x,y). */
export function unitsInCone(
  s: BattleState,
  team: Team,
  x: number,
  y: number,
  facing: number,
  range: number,
  halfAngle: number,
): Unit[] {
  const out: Unit[] = [];
  for (const o of s.units) {
    if (!o.alive || o.team === team) continue;
    const dx = o.x - x;
    const dy = o.y - y;
    const d = Math.hypot(dx, dy);
    if (d > range + o.stats.radius) continue;
    if (d > 1) {
      let diff = Math.abs(Math.atan2(dy, dx) - facing) % (Math.PI * 2);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      // Nearby targets are forgiving on angle so melee never feels like it whiffed.
      const slack = halfAngle + Math.atan2(o.stats.radius, Math.max(d, 1));
      if (diff > slack) continue;
    }
    out.push(o);
  }
  return out;
}
