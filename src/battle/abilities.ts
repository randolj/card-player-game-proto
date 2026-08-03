import { dist } from '../core/math';
import { getCard } from '../data/cards';
import {
  addFx,
  addStatus,
  applyKnockback,
  damageUnit,
  deathHooks,
  killUnit,
  pushEvent,
  spawnProjectile,
  splashDamage,
  unitsInCone,
} from './combat';
import type { BattleState, Unit } from './types';

export interface AbilityImpl {
  /** Returns false if the ability could not be used right now. */
  use(s: BattleState, u: Unit, aimX: number, aimY: number): boolean;
  /** Whether an AI-driven unit should fire it this instant. */
  ai(s: BattleState, u: Unit): boolean;
}

function aimAngle(u: Unit, aimX: number, aimY: number): number {
  const dx = aimX - u.x;
  const dy = aimY - u.y;
  return Math.hypot(dx, dy) < 1 ? u.facing : Math.atan2(dy, dx);
}

function enemiesWithin(s: BattleState, u: Unit, radius: number): Unit[] {
  return s.units.filter((o) => o.alive && o.team !== u.team && dist(u.x, u.y, o.x, o.y) <= radius + o.stats.radius);
}

function nearestEnemyDistance(s: BattleState, u: Unit): number {
  let best = Infinity;
  for (const o of s.units) {
    if (!o.alive || o.team === u.team) continue;
    best = Math.min(best, dist(u.x, u.y, o.x, o.y) - o.stats.radius);
  }
  return best;
}

// ---------------------------------------------------------------------------

const frenzy: AbilityImpl = {
  use(s, u) {
    addStatus(s, u, 'haste', 4, 0.7, u.team);
    addFx(s, 'ring', u.x, u.y, { life: 0.5, size: 6, size2: 62, color: '#ff8f5a' });
    return true;
  },
  ai: (s, u) => nearestEnemyDistance(s, u) < 140,
};

const volley: AbilityImpl = {
  use(s, u, aimX, aimY) {
    const base = aimAngle(u, aimX, aimY);
    const card = getCard(u.cardId);
    for (let i = -2; i <= 2; i++) {
      spawnProjectile(s, {
        team: u.team,
        ownerId: u.id,
        kind: 'stone',
        x: u.x + Math.cos(base) * (u.stats.radius + 6),
        y: u.y - u.stats.radius * 0.5 + Math.sin(base) * (u.stats.radius + 6),
        angle: base + i * 0.17,
        speed: (u.stats.projectileSpeed ?? 320) * 1.15,
        damage: u.damage * 0.5,
        color: card.palette.trim,
        pierce: 1,
        radius: 6,
      });
    }
    addFx(s, 'burst', u.x, u.y - u.stats.radius, { life: 0.2, size: 4, size2: 34, color: card.palette.trim });
    return true;
  },
  ai: (s, u) => {
    const d = nearestEnemyDistance(s, u);
    return d < u.stats.attackRange * 1.1 && d > 40;
  },
};

/** Fire Beetle: the explosion lives in the death hook so dying always detonates. */
const detonate: AbilityImpl = {
  use(s, u) {
    killUnit(s, u);
    return true;
  },
  ai(s, u) {
    if (u.hp < u.maxHp * 0.28 && enemiesWithin(s, u, 90).length >= 1) return true;
    return enemiesWithin(s, u, 85).length >= 2;
  },
};

deathHooks['firebeetle'] = (s, u) => {
  const card = getCard(u.cardId);
  addFx(s, 'ring', u.x, u.y, { life: 0.42, size: 10, size2: 100, color: card.palette.accent });
  addFx(s, 'burst', u.x, u.y - 10, { life: 0.35, size: 20, size2: 72, color: '#ffd27a' });
  for (let i = 0; i < 12; i++) {
    const a = s.rng.next() * Math.PI * 2;
    addFx(s, 'flame', u.x, u.y - 6, {
      vx: Math.cos(a) * s.rng.float(90, 240),
      vy: Math.sin(a) * s.rng.float(90, 240),
      life: s.rng.float(0.25, 0.55),
      size: s.rng.float(7, 16),
      color: i % 2 ? card.palette.accent : '#ff6a2a',
    });
  }
  splashDamage(s, u.x, u.y, 100, u.damage * 3.0, u.team, { knockback: 240, color: '#ffb03a' });
  s.shake = Math.min(1.8, s.shake + 0.5);
  pushEvent(s, 'ability');
};

const pounce: AbilityImpl = {
  use(_s, u, aimX, aimY) {
    const a = aimAngle(u, aimX, aimY);
    u.facing = a;
    u.dash = {
      time: 0.3,
      dx: Math.cos(a),
      dy: Math.sin(a),
      speed: 660,
      damage: u.damage * 1.6,
      radius: u.stats.radius + 8,
      hits: new Set<number>(),
      trail: getCard(u.cardId).palette.accent,
    };
    return true;
  },
  ai(s, u) {
    const d = nearestEnemyDistance(s, u);
    return d > 110 && d < 420;
  },
};

const frostNova: AbilityImpl = {
  use(s, u) {
    const card = getCard(u.cardId);
    addFx(s, 'ring', u.x, u.y, { life: 0.55, size: 10, size2: 170, color: card.palette.accent });
    for (const o of enemiesWithin(s, u, 170)) {
      addStatus(s, o, 'slow', 3, 0.45, u.team);
      damageUnit(s, o, u.damage * 0.6, { color: card.palette.accent });
      addFx(s, 'spark', o.x, o.y - o.stats.radius, { life: 0.5, size: 9, color: card.palette.accent, overhead: true });
    }
    return true;
  },
  ai: (s, u) => enemiesWithin(s, u, 165).length >= 2 || (enemiesWithin(s, u, 120).length >= 1 && u.hp < u.maxHp * 0.6),
};

const quake: AbilityImpl = {
  use(s, u) {
    const card = getCard(u.cardId);
    addFx(s, 'shock', u.x, u.y, { life: 0.5, size: 20, size2: 155, color: card.palette.accent });
    splashDamage(s, u.x, u.y, 155, u.damage * 1.6, u.team, { knockback: 430, color: card.palette.accent });
    s.shake = Math.min(2, s.shake + 0.7);
    return true;
  },
  ai: (s, u) => enemiesWithin(s, u, 150).length >= 1,
};

const dive: AbilityImpl = {
  use(_s, u, aimX, aimY) {
    const a = aimAngle(u, aimX, aimY);
    u.facing = a;
    u.dash = {
      time: 0.45,
      dx: Math.cos(a),
      dy: Math.sin(a),
      speed: 720,
      damage: u.damage * 1.3,
      radius: u.stats.radius + 12,
      hits: new Set<number>(),
      trail: getCard(u.cardId).palette.accent,
    };
    return true;
  },
  ai(s, u) {
    const d = nearestEnemyDistance(s, u);
    return d > 140 && d < 520;
  },
};

const emberNova: AbilityImpl = {
  use(s, u, aimX, aimY) {
    const a = aimAngle(u, aimX, aimY);
    const card = getCard(u.cardId);
    spawnProjectile(s, {
      team: u.team,
      ownerId: u.id,
      kind: 'ember',
      x: u.x + Math.cos(a) * (u.stats.radius + 8),
      y: u.y - u.stats.radius * 0.6 + Math.sin(a) * (u.stats.radius + 8),
      angle: a,
      speed: 195,
      damage: u.damage * 1.15,
      color: card.palette.accent,
      radius: 16,
      splash: 96,
      burn: 20,
      burnTime: 3,
      ttl: 3.2,
    });
    return true;
  },
  ai: (s, u) => nearestEnemyDistance(s, u) < 300,
};

const rootgrasp: AbilityImpl = {
  use(s, u) {
    const card = getCard(u.cardId);
    addFx(s, 'ring', u.x, u.y, { life: 0.7, size: 20, size2: 230, color: card.palette.trim });
    for (const o of enemiesWithin(s, u, 230)) {
      addStatus(s, o, 'root', 2.5, 1, u.team);
      damageUnit(s, o, u.damage * 0.35, { color: card.palette.trim });
      addFx(s, 'spark', o.x, o.y, { life: 0.6, size: 14, color: card.palette.accent });
    }
    return true;
  },
  ai: (s, u) => enemiesWithin(s, u, 225).length >= 2,
};

const inferno: AbilityImpl = {
  use(_s, u, aimX, aimY) {
    const card = getCard(u.cardId);
    u.facing = aimAngle(u, aimX, aimY);
    u.channel = {
      id: 'inferno',
      time: 1.6,
      tickTimer: 0,
      interval: 0.1,
      moveMul: 0.35,
      onTick(state, self) {
        const range = 300;
        const half = 0.4;
        for (let i = 0; i < 3; i++) {
          const spread = (state.rng.next() - 0.5) * half * 2;
          const d = state.rng.float(40, range);
          addFx(state, 'flame', self.x + Math.cos(self.facing + spread) * d, self.y - 8 + Math.sin(self.facing + spread) * d, {
            vx: Math.cos(self.facing) * 90,
            vy: Math.sin(self.facing) * 90,
            life: state.rng.float(0.2, 0.42),
            size: state.rng.float(9, 22),
            color: i % 2 ? card.palette.accent : '#ff6a2a',
          });
        }
        for (const o of unitsInCone(state, self.team, self.x, self.y, self.facing, range, half)) {
          damageUnit(state, o, self.damage * 0.26, { color: '#ffb03a', quiet: true });
          addStatus(state, o, 'burn', 2.5, 18, self.team);
        }
      },
    };
    return true;
  },
  ai: (s, u) => nearestEnemyDistance(s, u) < 290,
};

export const ABILITIES: Record<string, AbilityImpl> = {
  frenzy,
  volley,
  detonate,
  pounce,
  frostNova,
  quake,
  dive,
  emberNova,
  rootgrasp,
  inferno,
};

export function abilityReady(u: Unit): boolean {
  return u.alive && u.abilityTimer <= 0 && !u.dash && !u.channel && !u.frozen;
}

/** Entry point used by both player input and unit AI. */
export function useAbility(s: BattleState, u: Unit, aimX: number, aimY: number): boolean {
  if (!abilityReady(u)) return false;
  const impl = ABILITIES[getCard(u.cardId).abilityId];
  if (!impl || !impl.use(s, u, aimX, aimY)) return false;
  u.abilityTimer = u.abilityCooldown;
  if (u.controlled) s.telemetry.playerAbilities++;
  pushEvent(s, 'ability');
  return true;
}

export function aiWantsAbility(s: BattleState, u: Unit): boolean {
  const impl = ABILITIES[getCard(u.cardId).abilityId];
  return !!impl && impl.ai(s, u);
}

/** Resolves one frame of an active dash: movement is handled by the caller. */
export function resolveDashHits(s: BattleState, u: Unit): void {
  const d = u.dash;
  if (!d) return;
  for (const o of s.units) {
    if (!o.alive || o.team === u.team || d.hits.has(o.id)) continue;
    if (dist(u.x, u.y, o.x, o.y) > d.radius + o.stats.radius) continue;
    d.hits.add(o.id);
    damageUnit(s, o, d.damage, { color: d.trail });
    applyKnockback(o, u.x, u.y, 260);
  }
}
