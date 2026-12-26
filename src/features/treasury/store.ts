import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import { uid, type Currency, type InventoryItem } from '@/features/character/model';
import {
  TREASURY_ITEM_LIMIT,
  TREASURY_KEY,
  TREASURY_VERSION,
  addCoins,
  emptyTreasury,
  isTreasuryData,
  type TreasuryData,
  type TreasuryItem,
} from './model';

interface TreasuryState extends TreasuryData {
  deposit: (coins: Currency, items: InventoryItem[]) => number;
  setCoins: (coins: Currency) => void;
  updateItem: (id: string, patch: Partial<Omit<TreasuryItem, 'id'>>) => void;
  removeItem: (id: string) => TreasuryItem | null;
  restoreItem: (entry: TreasuryItem, index: number) => void;
  replace: (data: TreasuryData) => void;
  removePackage: (id: string) => void;
  clearPackages: () => void;
}

export const useTreasuryStore = create<TreasuryState>()(
  persist(
    (set, get) => ({
      ...emptyTreasury(),
      deposit: (coins, items) => {
        const room = TREASURY_ITEM_LIMIT - get().items.length;
        const added = items.slice(0, Math.max(0, room));
        set({
          coins: addCoins(get().coins, coins),
          items: [
            ...get().items,
            ...added.map((item) => ({ id: uid(), item, assignee: null })),
          ],
        });
        return added.length;
      },
      setCoins: (coins) => set({ coins }),
      updateItem: (id, patch) =>
        set({
          items: get().items.map((entry) =>
            entry.id === id ? { ...entry, ...patch } : entry,
          ),
        }),
      removeItem: (id) => {
        const entry = get().items.find((item) => item.id === id) ?? null;
        set({ items: get().items.filter((item) => item.id !== id) });
        return entry;
      },
      restoreItem: (entry, index) => {
        const items = [...get().items];
        items.splice(Math.min(index, items.length), 0, entry);
        set({ items });
      },
      replace: (data) => set(data),
      removePackage: (id) =>
        set({ packages: get().packages.filter((entry) => entry.id !== id) }),
      clearPackages: () => set({ packages: [] }),
    }),
    {
      name: TREASURY_KEY,
      version: TREASURY_VERSION,
      storage: protectedStorage(TREASURY_VERSION),
      partialize: ({ coins, items, packages }) => ({ coins, items, packages }),
      merge: mergeStored(TREASURY_KEY, isTreasuryData),
    },
  ),
);

followStoredChanges(TREASURY_KEY, () => void useTreasuryStore.persist.rehydrate());
