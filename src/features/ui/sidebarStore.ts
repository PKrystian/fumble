import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fumbleStorage } from '@/features/storage/safeStorage';

interface SidebarState {
  collapsed: boolean;
  toggle: () => void;
  listCollapsed: boolean;
  toggleList: () => void;
}

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      collapsed: false,
      toggle: () => set((state) => ({ collapsed: !state.collapsed })),
      listCollapsed: false,
      toggleList: () => set((state) => ({ listCollapsed: !state.listCollapsed })),
    }),
    { name: 'fumble-sidebar', version: 1, storage: fumbleStorage },
  ),
);
