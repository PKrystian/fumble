import type { DeckCard, DeckEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import { cachedLoader } from './useLocalizedData';

export const DECKS_KEY = 'fumble-decks';
export const DECKS_VERSION = 1;
export const DECK_HISTORY_LIMIT = 30;
export const DEFAULT_DECK = 'deck-of-many-things';

export type PlayableDeck = DeckEntry & { cards: DeckCard[] };

export const loadPlayableDecks = cachedLoader(async (locale) => {
  const load = getCategory('decks')!.load as () => Promise<DeckEntry[]>;
  const decks = await loadLocalizedItems('decks', load, locale);
  return decks.filter((deck): deck is PlayableDeck => Boolean(deck.cards?.length));
});

export interface DeckState {
  removed: number[];
  history: number[];
}

export type Rng = () => number;

export function availableCards(deck: PlayableDeck, state: DeckState): number[] {
  return deck.cards.flatMap((card, index) =>
    state.removed.includes(index)
      ? []
      : Array.from<number>({ length: card.count ?? 1 }).fill(index),
  );
}

export function drawCard(
  deck: PlayableDeck,
  state: DeckState,
  rng: Rng = Math.random,
): { index: number; state: DeckState } | null {
  const pool = availableCards(deck, state);
  if (!pool.length) return null;
  const index = pool[Math.floor(rng() * pool.length)]!;
  const card = deck.cards[index]!;
  const remaining = pool.filter((value) => value === index).length;
  return {
    index,
    state: {
      removed:
        card.replacement || remaining > 1 ? state.removed : [...state.removed, index],
      history: [index, ...state.history].slice(0, DECK_HISTORY_LIMIT),
    },
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function indexes(value: unknown, limit: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every((item) => Number.isInteger(item) && item >= 0 && item < 1000)
  );
}

export function isDeckState(value: unknown): value is DeckState {
  return (
    record(value) &&
    indexes(value.removed, 1000) &&
    indexes(value.history, DECK_HISTORY_LIMIT)
  );
}

export interface DecksData {
  deckId: string;
  decks: Record<string, DeckState>;
}

export function isDecksData(value: unknown): value is DecksData {
  return (
    record(value) &&
    typeof value.deckId === 'string' &&
    value.deckId.length <= 200 &&
    record(value.decks) &&
    Object.keys(value.decks).length <= 100 &&
    Object.values(value.decks).every(isDeckState)
  );
}

export function isDecksBackup(
  value: unknown,
): value is { state: DecksData; version: number } {
  return record(value) && value.version === DECKS_VERSION && isDecksData(value.state);
}
