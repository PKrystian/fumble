import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  DECKS_KEY,
  DECKS_VERSION,
  drawCard,
  isDecksData,
  type DecksData,
  type DeckState,
  type PlayableDeck,
} from './decks';

const EMPTY: DeckState = { removed: [], history: [] };

interface DeckStoreState extends DecksData {
  select: (deckId: string) => void;
  draw: (deck: PlayableDeck) => number | null;
  shuffle: (deckId: string) => void;
}

export function deckState(data: DecksData, deckId: string): DeckState {
  return data.decks[deckId] ?? EMPTY;
}

export const useDeckStore = create<DeckStoreState>()(
  persist(
    (set, get) => ({
      deckId: '',
      decks: {},
      select: (deckId) => set({ deckId }),
      draw: (deck) => {
        const result = drawCard(deck, deckState(get(), deck.id));
        if (!result) return null;
        set({ decks: { ...get().decks, [deck.id]: result.state } });
        return result.index;
      },
      shuffle: (deckId) => {
        set({
          decks: Object.fromEntries(
            Object.entries(get().decks).filter(([key]) => key !== deckId),
          ),
        });
      },
    }),
    {
      name: DECKS_KEY,
      version: DECKS_VERSION,
      storage: protectedStorage(DECKS_VERSION),
      partialize: ({ deckId, decks }) => ({ deckId, decks }),
      merge: mergeStored(DECKS_KEY, isDecksData),
    },
  ),
);

followStoredChanges(DECKS_KEY, () => void useDeckStore.persist.rehydrate());
