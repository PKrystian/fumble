import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { followStoredChanges, fumbleStorage } from '@/features/storage/safeStorage';
import { isShopsData, type Shop, SHOP_LIMIT, SHOPS_KEY, SHOPS_VERSION } from './model';

interface ShopsState {
  shops: Shop[];
  save: (shop: Shop) => boolean;
  remove: (id: string) => void;
  setQuantity: (id: string, line: number, quantity: number) => void;
}

export const useShopsStore = create<ShopsState>()(
  persist(
    (set, get) => ({
      shops: [],
      save: (shop) => {
        const { shops } = get();
        if (shops.some((item) => item.id === shop.id)) {
          set({ shops: shops.map((item) => (item.id === shop.id ? shop : item)) });
          return true;
        }
        if (shops.length >= SHOP_LIMIT) return false;
        set({ shops: [shop, ...shops] });
        return true;
      },
      remove: (id) => set({ shops: get().shops.filter((shop) => shop.id !== id) }),
      setQuantity: (id, line, quantity) =>
        set({
          shops: get().shops.map((shop) =>
            shop.id === id
              ? {
                  ...shop,
                  lines: shop.lines.map((item, index) =>
                    index === line
                      ? { ...item, quantity: Math.max(0, Math.min(999, quantity)) }
                      : item,
                  ),
                }
              : shop,
          ),
        }),
    }),
    {
      name: SHOPS_KEY,
      version: SHOPS_VERSION,
      storage: fumbleStorage,
      partialize: ({ shops }) => ({ shops }),
      merge: (persisted, current) =>
        isShopsData(persisted) ? { ...current, shops: persisted.shops } : current,
    },
  ),
);

followStoredChanges(SHOPS_KEY, () => void useShopsStore.persist.rehydrate());
