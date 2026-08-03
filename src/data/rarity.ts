export const RARITIES = ['common', 'rare', 'epic', 'legendary'] as const;
export type Rarity = (typeof RARITIES)[number];

export interface RarityInfo {
  id: Rarity;
  label: string;
  /** Main tint used for borders, gem, and glow. */
  color: string;
  /** Secondary tint for gradients. */
  color2: string;
  /** Base pull weight in a pack. */
  weight: number;
  /** Coins refunded when a copy arrives on an already-maxed card. */
  dupeCoins: number;
  /**
   * Total copies required to reach level 2, 3, 4, 5.
   * Rarer cards level faster because copies are scarcer.
   */
  copiesForLevel: readonly [number, number, number, number];
}

export const RARITY_INFO: Record<Rarity, RarityInfo> = {
  common: {
    id: 'common',
    label: 'Common',
    color: '#9fb0c4',
    color2: '#6b7c92',
    weight: 62,
    dupeCoins: 20,
    copiesForLevel: [2, 6, 14, 30],
  },
  rare: {
    id: 'rare',
    label: 'Rare',
    color: '#4dc4ff',
    color2: '#1f6fb0',
    weight: 27,
    dupeCoins: 60,
    copiesForLevel: [2, 5, 11, 22],
  },
  epic: {
    id: 'epic',
    label: 'Epic',
    color: '#b779ff',
    color2: '#6c31c4',
    weight: 8.6,
    dupeCoins: 220,
    copiesForLevel: [2, 4, 8, 14],
  },
  legendary: {
    id: 'legendary',
    label: 'Legendary',
    color: '#ffc247',
    color2: '#e0662a',
    weight: 2.4,
    dupeCoins: 800,
    copiesForLevel: [2, 3, 5, 8],
  },
};

export const MAX_LEVEL = 5;

/** Card level (1-5) derived from how many total copies are owned. */
export function levelForCopies(rarity: Rarity, copies: number): number {
  const table = RARITY_INFO[rarity].copiesForLevel;
  let level = 1;
  for (let i = 0; i < table.length; i++) {
    if (copies >= table[i]) level = i + 2;
  }
  return level;
}

/** Copies still needed to hit the next level, or null when maxed. */
export function copiesToNextLevel(rarity: Rarity, copies: number): { need: number; at: number } | null {
  const table = RARITY_INFO[rarity].copiesForLevel;
  for (const threshold of table) {
    if (copies < threshold) return { need: threshold - copies, at: threshold };
  }
  return null;
}

/** Multiplier applied to HP and damage at a given level. */
export function levelMultiplier(level: number): number {
  return [1, 1, 1.09, 1.19, 1.3, 1.42][Math.min(level, MAX_LEVEL)] ?? 1;
}

export function rarityRank(r: Rarity): number {
  return RARITIES.indexOf(r);
}
