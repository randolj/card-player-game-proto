import { rng } from '../core/rng';
import { CARD_LIST } from '../data/cards';
import { RARITIES, RARITY_INFO, rarityRank, type Rarity } from '../data/rarity';
import { store } from './store';

export interface PackType {
  id: string;
  name: string;
  blurb: string;
  cost: number;
  cards: number;
  /** The final card is at least this rarity. */
  floor: Rarity;
  /** Multiplier applied to epic + legendary weights. */
  boost: number;
  accent: string;
}

export const PACKS: readonly PackType[] = [
  {
    id: 'scout',
    name: 'Scout Pouch',
    blurb: '3 cards. Cheap and cheerful.',
    cost: 120,
    cards: 3,
    floor: 'common',
    boost: 1,
    accent: '#9fb0c4',
  },
  {
    id: 'warband',
    name: 'Warband Pack',
    blurb: '5 cards. Last card is Rare or better.',
    cost: 300,
    cards: 5,
    floor: 'rare',
    boost: 1.25,
    accent: '#4dc4ff',
  },
  {
    id: 'relic',
    name: 'Relic Vault',
    blurb: '5 cards. Last card is Epic or better.',
    cost: 950,
    cards: 5,
    floor: 'epic',
    boost: 2.2,
    accent: '#ffc247',
  },
];

/** Packs opened without a Legendary before one is forced. */
export const LEGENDARY_PITY = 22;

export interface Pull {
  cardId: string;
  rarity: Rarity;
  isNew: boolean;
  fromLevel: number;
  toLevel: number;
  coins: number;
}

export interface PackResult {
  pack: PackType;
  pulls: Pull[];
  coinsBack: number;
  pityTriggered: boolean;
}

export function getPack(id: string): PackType {
  const p = PACKS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown pack id: ${id}`);
  return p;
}

function rollRarity(floor: Rarity, boost: number): Rarity {
  const minRank = rarityRank(floor);
  const pool = RARITIES.filter((r) => rarityRank(r) >= minRank);
  const weights = pool.map((r) => RARITY_INFO[r].weight * (rarityRank(r) >= 2 ? boost : 1));
  return rng.weighted(pool, weights);
}

/**
 * Picks a card of the given rarity, leaning toward cards the player does not
 * own yet so early packs meaningfully expand the collection.
 */
function pickCard(rarity: Rarity): string {
  const pool = CARD_LIST.filter((c) => c.rarity === rarity);
  if (pool.length === 0) return CARD_LIST[0].id;
  const unowned = pool.filter((c) => !store.owns(c.id));
  if (unowned.length > 0 && rng.chance(0.65)) return rng.pick(unowned).id;
  return rng.pick(pool).id;
}

export function canAfford(pack: PackType): boolean {
  return store.state.coins >= pack.cost;
}

/**
 * Opens a pack: spends the coins, rolls the cards, and commits them to the
 * collection. Returns null when the player cannot afford it.
 */
export function openPack(packId: string): PackResult | null {
  const pack = getPack(packId);
  if (!store.spendCoins(pack.cost)) return null;

  const rarities: Rarity[] = [];
  for (let i = 0; i < pack.cards; i++) {
    const isLast = i === pack.cards - 1;
    rarities.push(rollRarity(isLast ? pack.floor : 'common', pack.boost));
  }

  // Pity: a long dry streak guarantees the headline slot is Legendary.
  let pityTriggered = false;
  if (store.state.packsSinceLegendary + 1 >= LEGENDARY_PITY && !rarities.includes('legendary')) {
    rarities[rarities.length - 1] = 'legendary';
    pityTriggered = true;
  }

  const pulls: Pull[] = rarities.map((rarity) => {
    const cardId = pickCard(rarity);
    const res = store.grant(cardId, 1);
    return {
      cardId,
      rarity,
      isNew: res.isNew,
      fromLevel: res.from,
      toLevel: res.to,
      coins: res.coins,
    };
  });

  // Reveal weakest-first so a pack always builds toward its best card.
  pulls.sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity));

  store.state.packsOpened++;
  store.state.packsSinceLegendary = pulls.some((p) => p.rarity === 'legendary')
    ? 0
    : store.state.packsSinceLegendary + 1;
  store.commit();

  return {
    pack,
    pulls,
    coinsBack: pulls.reduce((sum, p) => sum + p.coins, 0),
    pityTriggered,
  };
}
