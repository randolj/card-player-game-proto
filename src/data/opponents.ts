export interface Opponent {
  id: string;
  name: string;
  title: string;
  blurb: string;
  deck: string[];
  coreHp: number;
  /** Multiplier on energy regeneration. */
  energyRate: number;
  /** Damage multiplier on their units — the difficulty dial. */
  skill: number;
  /** 0-1: how eagerly the commander spends energy instead of banking it. */
  aggression: number;
  /** Coins for the first clear. */
  reward: number;
  /** Coins for repeat clears. */
  repeatReward: number;
  accent: string;
}

/**
 * The training partner. Not part of the ladder — reachable only from the intro,
 * with a soft core so the drill ends on a win.
 */
export const TUTORIAL_OPPONENT: Opponent = {
  id: 'vex',
  name: 'Drillmaster Vex',
  title: 'Sparring Grounds',
  blurb: 'Patient, underpowered, and here to be hit.',
  deck: ['goblin', 'goblin', 'kobold', 'goblin', 'firebeetle', 'goblin'],
  coreHp: 900,
  energyRate: 0.5,
  skill: 0.55,
  aggression: 0.3,
  reward: 250,
  repeatReward: 0,
  accent: '#8fce6a',
};

export const OPPONENTS: readonly Opponent[] = [
  {
    id: 'grubfang',
    name: 'Grubfang',
    title: 'the Lesser',
    blurb: 'Commands three goblins and an unearned amount of confidence.',
    deck: ['goblin', 'goblin', 'kobold', 'firebeetle', 'goblin', 'kobold'],
    coreHp: 2400,
    energyRate: 0.8,
    skill: 0.75,
    aggression: 0.5,
    reward: 220,
    repeatReward: 90,
    accent: '#79b950',
  },
  {
    id: 'hesk',
    name: 'Warden Hesk',
    title: 'Wall of Thornhold',
    blurb: 'Turtles behind a golem and chips you down from range.',
    deck: ['golem', 'kobold', 'kobold', 'frostsprite', 'goblin', 'firebeetle'],
    coreHp: 3000,
    energyRate: 0.92,
    skill: 0.85,
    aggression: 0.42,
    reward: 320,
    repeatReward: 120,
    accent: '#4dc4ff',
  },
  {
    id: 'sil',
    name: 'Emberwright Sil',
    title: 'Cinder Choir',
    blurb: 'Splash damage everywhere. Do not clump your troops.',
    deck: ['pyromancer', 'firebeetle', 'firebeetle', 'kobold', 'goblin', 'direwolf'],
    coreHp: 3200,
    energyRate: 0.98,
    skill: 0.92,
    aggression: 0.6,
    reward: 420,
    repeatReward: 160,
    accent: '#ff8a3d',
  },
  {
    id: 'anix',
    name: 'Skywarden Anix',
    title: 'Above It All',
    blurb: 'Flies straight over your front line. Bring something with reach.',
    deck: ['griffin', 'frostsprite', 'direwolf', 'griffin', 'kobold', 'golem'],
    coreHp: 3400,
    energyRate: 1.0,
    skill: 0.98,
    aggression: 0.65,
    reward: 560,
    repeatReward: 210,
    accent: '#e0c67a',
  },
  {
    id: 'vaelkyr',
    name: 'Vaelkyr',
    title: 'the Ashen',
    blurb: 'A dragon, a treant, and no interest in a fair fight.',
    deck: ['dragon', 'treant', 'pyromancer', 'golem', 'direwolf', 'frostsprite'],
    coreHp: 3600,
    energyRate: 1.05,
    skill: 1.03,
    aggression: 0.62,
    reward: 900,
    repeatReward: 320,
    accent: '#b5312f',
  },
];

/**
 * After the roster is cleared, the Gauntlet keeps generating harder versions of
 * the final opponent so there is always something to spend a deck on.
 */
export function gauntletOpponent(index: number): Opponent {
  const tier = index - OPPONENTS.length + 1; // 1, 2, 3, ...
  const base = OPPONENTS[OPPONENTS.length - 1];
  return {
    ...base,
    id: `gauntlet-${tier}`,
    name: 'Gauntlet',
    title: `Wave ${tier}`,
    blurb: 'Vaelkyr again, angrier, with better numbers.',
    coreHp: Math.round(base.coreHp * (1 + tier * 0.16)),
    energyRate: base.energyRate + tier * 0.05,
    skill: base.skill + tier * 0.07,
    aggression: Math.min(0.92, base.aggression + tier * 0.04),
    reward: 0,
    repeatReward: Math.round(base.repeatReward * (1 + tier * 0.3)),
    accent: '#c05cff',
  };
}

export function opponentAt(index: number): Opponent {
  return index < OPPONENTS.length ? OPPONENTS[index] : gauntletOpponent(index);
}

/** Number of opponents to show: the roster plus the next few Gauntlet waves. */
export function opponentCount(cleared: number): number {
  return Math.max(OPPONENTS.length, Math.min(cleared + 2, OPPONENTS.length + 20));
}
