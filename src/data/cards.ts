import type { Rarity } from './rarity';
import { rarityRank } from './rarity';

export interface Palette {
  /** Main body fill. */
  base: string;
  /** Darker shading / underside. */
  shade: string;
  /** Highlight or signature energy colour. */
  accent: string;
  /** Cloth, metal, or secondary material. */
  trim: string;
  /** Eye glow. */
  eye: string;
}

export type AttackType = 'melee' | 'projectile';

export interface CardStats {
  hp: number;
  damage: number;
  /** Seconds between attacks. */
  attackCooldown: number;
  /** World units from unit edge-to-edge that an attack can reach. */
  attackRange: number;
  /** World units per second. */
  speed: number;
  /** Collision radius. */
  radius: number;
  /** How far the unit will notice and chase an enemy. */
  aggroRange: number;
  /** Flat damage reduction per hit. */
  armor: number;
  attackType: AttackType;
  /** Only for `projectile`. */
  projectileSpeed?: number;
  /** Damage falls off to 50% at the edge of this radius. Applies to splash attacks. */
  splashRadius?: number;
  /** Melee attacks hit every enemy in the swing arc, not just the nearest. */
  cleave?: boolean;
  /** Ignores ground obstacles and ground-unit crowding. */
  flying?: boolean;
  /** Rendered sprite height in world units. */
  drawSize: number;
}

export interface CardDef {
  id: string;
  name: string;
  subtitle: string;
  rarity: Rarity;
  /** Energy to deploy. */
  cost: number;
  role: string;
  blurb: string;
  abilityId: string;
  stats: CardStats;
  palette: Palette;
}

export interface AbilityInfo {
  id: string;
  name: string;
  description: string;
  /** Seconds. */
  cooldown: number;
  /** AI-controlled units fire this ability roughly this often at most (seconds). */
  aiCooldown?: number;
}

export const ABILITY_INFO: Record<string, AbilityInfo> = {
  frenzy: {
    id: 'frenzy',
    name: 'Frenzy',
    description: '+70% move and attack speed for 4s.',
    cooldown: 9,
  },
  volley: {
    id: 'volley',
    name: 'Volley',
    description: 'Fires a five-stone spread that pierces the first target.',
    cooldown: 6,
  },
  detonate: {
    id: 'detonate',
    name: 'Detonate',
    description: 'Self-destruct for heavy splash damage. Also triggers on death.',
    cooldown: 1,
    aiCooldown: 3,
  },
  pounce: {
    id: 'pounce',
    name: 'Pounce',
    description: 'Leap toward the cursor, mauling everything you land on.',
    cooldown: 6,
  },
  frostNova: {
    id: 'frostNova',
    name: 'Frost Nova',
    description: 'Chills nearby enemies: -45% speed for 3s.',
    cooldown: 10,
  },
  quake: {
    id: 'quake',
    name: 'Quake',
    description: 'Slam the ground: damage and heavy knockback around you.',
    cooldown: 10,
  },
  dive: {
    id: 'dive',
    name: 'Dive',
    description: 'Streak forward through the air, raking everything in the path.',
    cooldown: 7,
  },
  emberNova: {
    id: 'emberNova',
    name: 'Ember Nova',
    description: 'Hurl a slow bloom of fire that ignites everything it touches.',
    cooldown: 8,
  },
  rootgrasp: {
    id: 'rootgrasp',
    name: 'Rootgrasp',
    description: 'Roots every enemy in a wide ring for 2.5s.',
    cooldown: 14,
  },
  inferno: {
    id: 'inferno',
    name: 'Inferno Breath',
    description: 'Sweep a cone of dragonfire for 1.6s, burning all it touches.',
    cooldown: 12,
  },
};

const defs: CardDef[] = [
  {
    id: 'goblin',
    name: 'Goblin Cutter',
    subtitle: 'Scrap-metal menace',
    rarity: 'common',
    cost: 2,
    role: 'Swarm melee',
    blurb: 'Cheap, quick, and entirely unbothered by the odds.',
    abilityId: 'frenzy',
    stats: {
      hp: 300,
      damage: 38,
      attackCooldown: 0.65,
      attackRange: 22,
      speed: 122,
      radius: 13,
      aggroRange: 300,
      armor: 0,
      attackType: 'melee',
      drawSize: 44,
    },
    palette: { base: '#79b950', shade: '#3f7a2c', accent: '#c9563c', trim: '#d8c48a', eye: '#ffe66d' },
  },
  {
    id: 'kobold',
    name: 'Kobold Slinger',
    subtitle: 'Pebble artillery',
    rarity: 'common',
    cost: 3,
    role: 'Ranged',
    blurb: 'Terrible in a brawl. Excellent from behind a golem.',
    abilityId: 'volley',
    stats: {
      hp: 220,
      damage: 44,
      attackCooldown: 1.0,
      attackRange: 250,
      speed: 105,
      radius: 13,
      aggroRange: 330,
      armor: 0,
      attackType: 'projectile',
      projectileSpeed: 340,
      drawSize: 42,
    },
    palette: { base: '#c98a4b', shade: '#8a5427', accent: '#d94f3d', trim: '#e8d7b0', eye: '#ffd166' },
  },
  {
    id: 'firebeetle',
    name: 'Fire Beetle',
    subtitle: 'Walking grievance',
    rarity: 'common',
    cost: 3,
    role: 'Bruiser / bomb',
    blurb: 'It only has one idea, and the idea is combustion.',
    abilityId: 'detonate',
    stats: {
      hp: 400,
      damage: 30,
      attackCooldown: 0.8,
      attackRange: 20,
      speed: 132,
      radius: 15,
      aggroRange: 300,
      armor: 2,
      attackType: 'melee',
      drawSize: 42,
    },
    palette: { base: '#d1512e', shade: '#7d2a15', accent: '#ffb03a', trim: '#3a2018', eye: '#ffe9a8' },
  },
  {
    id: 'direwolf',
    name: 'Dire Wolf',
    subtitle: 'Closes the gap',
    rarity: 'rare',
    cost: 4,
    role: 'Assassin',
    blurb: 'Built to reach your back line before you finish reading this.',
    abilityId: 'pounce',
    stats: {
      hp: 470,
      damage: 52,
      attackCooldown: 0.6,
      attackRange: 24,
      speed: 178,
      radius: 16,
      aggroRange: 360,
      armor: 0,
      attackType: 'melee',
      drawSize: 46,
    },
    palette: { base: '#7d8894', shade: '#4a525c', accent: '#b8c4d0', trim: '#2b3038', eye: '#ff5f4d' },
  },
  {
    id: 'frostsprite',
    name: 'Frost Sprite',
    subtitle: 'Small and unkind',
    rarity: 'rare',
    cost: 3,
    role: 'Ranged control',
    blurb: 'Does modest damage and ruins everyone else’s plans.',
    abilityId: 'frostNova',
    stats: {
      hp: 210,
      damage: 26,
      attackCooldown: 0.9,
      attackRange: 235,
      speed: 124,
      radius: 12,
      aggroRange: 320,
      armor: 0,
      attackType: 'projectile',
      projectileSpeed: 300,
      flying: true,
      drawSize: 40,
    },
    palette: { base: '#7fd8ee', shade: '#3d90b8', accent: '#d9f6ff', trim: '#b8e9ff', eye: '#ffffff' },
  },
  {
    id: 'golem',
    name: 'Stone Golem',
    subtitle: 'Patient as geology',
    rarity: 'rare',
    cost: 6,
    role: 'Tank',
    blurb: 'Arrives late, leaves last, absorbs everything in between.',
    abilityId: 'quake',
    stats: {
      hp: 1500,
      damage: 95,
      attackCooldown: 1.4,
      attackRange: 30,
      speed: 64,
      radius: 26,
      aggroRange: 260,
      armor: 6,
      attackType: 'melee',
      cleave: true,
      drawSize: 72,
    },
    palette: { base: '#8d8577', shade: '#5b5449', accent: '#57c2a8', trim: '#6f6759', eye: '#7ff0d4' },
  },
  {
    id: 'pyromancer',
    name: 'Pyromancer',
    subtitle: 'Fond of wide angles',
    rarity: 'epic',
    cost: 5,
    role: 'Ranged splash',
    blurb: 'Deletes swarms. Deeply uncomfortable when something reaches them.',
    abilityId: 'emberNova',
    stats: {
      hp: 420,
      damage: 70,
      attackCooldown: 1.3,
      attackRange: 290,
      speed: 96,
      radius: 15,
      aggroRange: 340,
      armor: 0,
      attackType: 'projectile',
      projectileSpeed: 250,
      splashRadius: 52,
      drawSize: 52,
    },
    palette: { base: '#6a3fa0', shade: '#3d2263', accent: '#ff8a3d', trim: '#ffd166', eye: '#ffe9a8' },
  },
  {
    id: 'griffin',
    name: 'Griffin',
    subtitle: 'Ignores the terrain',
    rarity: 'epic',
    cost: 6,
    role: 'Flying skirmisher',
    blurb: 'Flies over your carefully placed wall of rocks and tanks.',
    abilityId: 'dive',
    stats: {
      hp: 720,
      damage: 62,
      attackCooldown: 0.7,
      attackRange: 28,
      speed: 192,
      radius: 20,
      aggroRange: 380,
      armor: 2,
      attackType: 'melee',
      flying: true,
      drawSize: 62,
    },
    palette: { base: '#e0c67a', shade: '#a8862f', accent: '#f4efe2', trim: '#c9553a', eye: '#3a2a12' },
  },
  {
    id: 'treant',
    name: 'Ancient Treant',
    subtitle: 'The wall that walks',
    rarity: 'legendary',
    cost: 8,
    role: 'Fortress',
    blurb: 'Slow enough to be avoided, immovable enough that it does not matter.',
    abilityId: 'rootgrasp',
    stats: {
      hp: 2600,
      damage: 130,
      attackCooldown: 1.8,
      attackRange: 42,
      speed: 56,
      radius: 34,
      aggroRange: 280,
      armor: 10,
      attackType: 'melee',
      cleave: true,
      drawSize: 92,
    },
    palette: { base: '#6a5133', shade: '#3e2f1d', accent: '#5aa84a', trim: '#8fce6a', eye: '#d6ff8f' },
  },
  {
    id: 'dragon',
    name: 'Elder Dragon',
    subtitle: 'The reason you saved energy',
    rarity: 'legendary',
    cost: 9,
    role: 'Flying siege',
    blurb: 'Everything about this card is a problem for the other player.',
    abilityId: 'inferno',
    stats: {
      hp: 1900,
      damage: 110,
      attackCooldown: 1.0,
      attackRange: 260,
      speed: 132,
      radius: 30,
      aggroRange: 400,
      armor: 5,
      attackType: 'projectile',
      projectileSpeed: 280,
      splashRadius: 64,
      flying: true,
      drawSize: 96,
    },
    palette: { base: '#b5312f', shade: '#6d1618', accent: '#ffb03a', trim: '#f0d9a8', eye: '#ffe14d' },
  },
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(defs.map((c) => [c.id, c]));

/** All cards, ordered by rarity then cost — the canonical collection order. */
export const CARD_LIST: readonly CardDef[] = defs
  .slice()
  .sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity) || a.cost - b.cost || a.name.localeCompare(b.name));

export const CARD_IDS: readonly string[] = CARD_LIST.map((c) => c.id);

export function getCard(id: string): CardDef {
  const c = CARDS[id];
  if (!c) throw new Error(`Unknown card id: ${id}`);
  return c;
}

export function getAbility(card: CardDef): AbilityInfo {
  const a = ABILITY_INFO[card.abilityId];
  if (!a) throw new Error(`Unknown ability id: ${card.abilityId}`);
  return a;
}

/**
 * The intro pack. Exactly one legal deck, ordered weakest-first so the reveal
 * builds toward the Stone Golem.
 */
export const STARTER_CARDS: readonly string[] = [
  'goblin',
  'kobold',
  'firebeetle',
  'frostsprite',
  'direwolf',
  'golem',
];

export const DECK_SIZE = 6;
