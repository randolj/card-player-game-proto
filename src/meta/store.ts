import { setMuted, setVolume } from '../core/audio';
import { CARD_IDS, CARD_LIST, DECK_SIZE, getCard, STARTER_CARDS } from '../data/cards';
import { levelForCopies, MAX_LEVEL, RARITY_INFO } from '../data/rarity';

const SAVE_KEY = 'sigil-and-sword/save';
const SAVE_VERSION = 1;

/** What your other troops do while you are personally driving one of them. */
export type InactiveMode = 'ai' | 'guard' | 'statue';

export interface Settings {
  inactiveMode: InactiveMode;
  /** Fraction of damage AI-driven friendlies deal, so the troop you steer still matters. */
  inactiveEfficiency: number;
  autoControlOnDeploy: boolean;
  muted: boolean;
  volume: number;
  damageNumbers: boolean;
  screenShake: boolean;
}

export interface SaveState {
  version: number;
  coins: number;
  /** cardId -> total copies owned. */
  copies: Record<string, number>;
  deck: string[];
  /** Highest opponent index defeated; -1 means none. */
  cleared: number;
  packsOpened: number;
  packsSinceLegendary: number;
  wins: number;
  losses: number;
  /** False until the starter pack has been opened and the training battle won. */
  introDone: boolean;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  inactiveMode: 'ai',
  inactiveEfficiency: 0.85,
  autoControlOnDeploy: true,
  muted: false,
  volume: 0.6,
  damageNumbers: true,
  screenShake: true,
};

/** A brand-new save owns nothing: the intro hands over the first cards. */
function freshState(): SaveState {
  return {
    version: SAVE_VERSION,
    coins: 150,
    copies: {},
    deck: [],
    cleared: -1,
    packsOpened: 0,
    packsSinceLegendary: 0,
    wins: 0,
    losses: 0,
    introDone: false,
    settings: { ...DEFAULT_SETTINGS },
  };
}

function sanitize(raw: unknown): SaveState {
  const base = freshState();
  if (!raw || typeof raw !== 'object') return base;
  const s = raw as Partial<SaveState>;

  const copies: Record<string, number> = {};
  if (s.copies && typeof s.copies === 'object') {
    for (const id of CARD_IDS) {
      const n = Number((s.copies as Record<string, unknown>)[id]);
      if (Number.isFinite(n) && n > 0) copies[id] = Math.floor(n);
    }
  }
  // Nothing owned is only legitimate before the intro; otherwise the save is
  // damaged and replaying the intro is the cleanest recovery.
  if (Object.keys(copies).length === 0) return base;

  const deck = Array.isArray(s.deck)
    ? s.deck.filter((id): id is string => typeof id === 'string' && !!copies[id]).slice(0, DECK_SIZE)
    : [];
  const uniqueDeck = [...new Set(deck)];
  if (uniqueDeck.length < DECK_SIZE) {
    for (const c of CARD_LIST) {
      if (uniqueDeck.length >= DECK_SIZE) break;
      if (copies[c.id] && !uniqueDeck.includes(c.id)) uniqueDeck.push(c.id);
    }
  }

  return {
    version: SAVE_VERSION,
    coins: Number.isFinite(s.coins) ? Math.max(0, Math.floor(s.coins as number)) : base.coins,
    copies,
    deck: uniqueDeck,
    cleared: Number.isFinite(s.cleared) ? Math.floor(s.cleared as number) : -1,
    packsOpened: Number.isFinite(s.packsOpened) ? Math.floor(s.packsOpened as number) : 0,
    packsSinceLegendary: Number.isFinite(s.packsSinceLegendary) ? Math.floor(s.packsSinceLegendary as number) : 0,
    wins: Number.isFinite(s.wins) ? Math.floor(s.wins as number) : 0,
    losses: Number.isFinite(s.losses) ? Math.floor(s.losses as number) : 0,
    // Saves written before the intro existed already have cards, so treat them as done.
    introDone: s.introDone !== false,
    settings: { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) },
  };
}

function read(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshState();
    return sanitize(JSON.parse(raw));
  } catch {
    return freshState();
  }
}

type Listener = (s: SaveState) => void;

class Store {
  state: SaveState = read();
  private listeners = new Set<Listener>();

  constructor() {
    this.applyAudioSettings();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private applyAudioSettings(): void {
    setMuted(this.state.settings.muted);
    setVolume(this.state.settings.volume);
  }

  commit(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      /* private browsing / quota — the session still plays, it just won't persist */
    }
    for (const fn of this.listeners) fn(this.state);
  }

  // --- collection -----------------------------------------------------------

  copies(id: string): number {
    return this.state.copies[id] ?? 0;
  }

  owns(id: string): boolean {
    return this.copies(id) > 0;
  }

  level(id: string): number {
    return levelForCopies(getCard(id).rarity, this.copies(id));
  }

  ownedCount(): number {
    return CARD_IDS.filter((id) => this.owns(id)).length;
  }

  /**
   * Adds copies of a card. Duplicates past max level convert to coins so a
   * pull is never worthless.
   */
  grant(id: string, count = 1): { isNew: boolean; from: number; to: number; coins: number } {
    const card = getCard(id);
    const before = this.copies(id);
    const fromLevel = before === 0 ? 0 : levelForCopies(card.rarity, before);
    let coins = 0;
    if (fromLevel >= MAX_LEVEL) coins = RARITY_INFO[card.rarity].dupeCoins * count;

    this.state.copies[id] = before + count;
    const toLevel = levelForCopies(card.rarity, before + count);
    if (coins > 0) this.state.coins += coins;
    return { isNew: before === 0, from: fromLevel, to: toLevel, coins };
  }

  addCoins(n: number): void {
    this.state.coins = Math.max(0, this.state.coins + n);
  }

  spendCoins(n: number): boolean {
    if (this.state.coins < n) return false;
    this.state.coins -= n;
    return true;
  }

  // --- deck -----------------------------------------------------------------

  deck(): string[] {
    return this.state.deck.slice();
  }

  deckIsLegal(): boolean {
    const d = this.state.deck;
    return d.length === DECK_SIZE && new Set(d).size === DECK_SIZE && d.every((id) => this.owns(id));
  }

  toggleDeckCard(id: string): 'added' | 'removed' | 'full' | 'locked' {
    if (!this.owns(id)) return 'locked';
    const idx = this.state.deck.indexOf(id);
    if (idx >= 0) {
      this.state.deck.splice(idx, 1);
      this.commit();
      return 'removed';
    }
    if (this.state.deck.length >= DECK_SIZE) return 'full';
    this.state.deck.push(id);
    this.commit();
    return 'added';
  }

  setDeck(ids: string[]): void {
    this.state.deck = ids.slice(0, DECK_SIZE);
    this.commit();
  }

  /** Fills empty slots with the strongest owned cards — used by the "auto" button. */
  autoDeck(): void {
    const owned = CARD_LIST.filter((c) => this.owns(c.id));
    const scored = owned
      .map((c) => ({ id: c.id, score: this.level(c.id) * 2 + c.cost }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.id);
    const deck = this.state.deck.filter((id) => this.owns(id));
    for (const id of scored) {
      if (deck.length >= DECK_SIZE) break;
      if (!deck.includes(id)) deck.push(id);
    }
    this.setDeck(deck);
  }

  // --- settings -------------------------------------------------------------

  updateSettings(patch: Partial<Settings>): void {
    this.state.settings = { ...this.state.settings, ...patch };
    this.applyAudioSettings();
    this.commit();
  }

  // --- onboarding -----------------------------------------------------------

  /** Hands over the starter cards and builds the opening deck. Idempotent. */
  grantStarter(): string[] {
    for (const id of STARTER_CARDS) {
      if (!this.owns(id)) this.grant(id, 1);
    }
    this.state.deck = STARTER_CARDS.slice(0, DECK_SIZE);
    this.commit();
    return STARTER_CARDS.slice();
  }

  /** Marks the intro as finished so later launches go straight to the menu. */
  completeIntro(reward = 0): void {
    this.state.introDone = true;
    if (reward) this.addCoins(reward);
    this.commit();
  }

  // --- lifecycle ------------------------------------------------------------

  recordResult(win: boolean, opponentIndex: number, reward: number): void {
    if (win) {
      this.state.wins++;
      this.state.cleared = Math.max(this.state.cleared, opponentIndex);
    } else {
      this.state.losses++;
    }
    this.addCoins(reward);
    this.commit();
  }

  reset(): void {
    this.state = freshState();
    this.applyAudioSettings();
    this.commit();
  }
}

export const store = new Store();
