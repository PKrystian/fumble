import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeStored, protectedStorage } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  defaultScreen,
  DM_SCREEN_KEY,
  DM_SCREEN_VERSION,
  isScreenData,
  migrateScreen,
  TAB_LIMIT,
  WIDGET_LIMIT,
  type Columns,
  type ScreenData,
  type ScreenTab,
  type ScreenWidget,
  type WidgetType,
} from './model';

interface ScreenState extends ScreenData {
  selectTab: (id: string) => void;
  addTab: (tab?: Omit<ScreenTab, 'id'>) => string | null;
  renameTab: (id: string, name: string) => void;
  moveTab: (id: string, offset: number) => void;
  removeTab: (id: string) => void;
  setColumns: (columns: Columns) => void;
  add: (type: WidgetType) => string | null;
  remove: (id: string) => void;
  move: (id: string, offset: number) => void;
  update: (id: string, patch: Partial<Omit<ScreenWidget, 'id' | 'type'>>) => void;
  reset: () => void;
}

function shift<T extends { id: string }>(items: T[], id: string, offset: number): T[] {
  const next = [...items];
  const index = next.findIndex((item) => item.id === id);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= next.length) return items;
  next.splice(target, 0, ...next.splice(index, 1));
  return next;
}

export function activeTab(state: ScreenData): ScreenTab {
  return state.tabs.find((tab) => tab.id === state.activeId) ?? state.tabs[0]!;
}

export const useScreenStore = create<ScreenState>()(
  persist(
    (set, get) => {
      const edit = (change: (tab: ScreenTab) => ScreenTab) => {
        const current = activeTab(get());
        set({
          tabs: get().tabs.map((tab) => (tab.id === current.id ? change(tab) : tab)),
        });
      };
      return {
        ...defaultScreen(),
        selectTab: (id) => set({ activeId: id }),
        addTab: (tab) => {
          const { tabs } = get();
          if (tabs.length >= TAB_LIMIT) return null;
          const id = crypto.randomUUID();
          set({
            tabs: [...tabs, { name: '', columns: 2 as Columns, widgets: [], ...tab, id }],
            activeId: id,
          });
          return id;
        },
        renameTab: (id, name) =>
          set({
            tabs: get().tabs.map((tab) => (tab.id === id ? { ...tab, name } : tab)),
          }),
        moveTab: (id, offset) => set({ tabs: shift(get().tabs, id, offset) }),
        removeTab: (id) => {
          const { tabs, activeId } = get();
          if (tabs.length <= 1) return;
          const index = tabs.findIndex((tab) => tab.id === id);
          const next = tabs.filter((tab) => tab.id !== id);
          set({
            tabs: next,
            activeId:
              id === activeId ? next[Math.max(0, index - 1)]!.id : activeTab(get()).id,
          });
        },
        setColumns: (columns) => edit((tab) => ({ ...tab, columns })),
        add: (type) => {
          if (activeTab(get()).widgets.length >= WIDGET_LIMIT) return null;
          const id = crypto.randomUUID();
          edit((tab) => ({ ...tab, widgets: [...tab.widgets, { id, type }] }));
          return id;
        },
        remove: (id) =>
          edit((tab) => ({
            ...tab,
            widgets: tab.widgets.filter((widget) => widget.id !== id),
          })),
        move: (id, offset) =>
          edit((tab) => ({ ...tab, widgets: shift(tab.widgets, id, offset) })),
        update: (id, patch) =>
          edit((tab) => ({
            ...tab,
            widgets: tab.widgets.map((widget) =>
              widget.id === id ? { ...widget, ...patch } : widget,
            ),
          })),
        reset: () => set(defaultScreen()),
      };
    },
    {
      name: DM_SCREEN_KEY,
      version: DM_SCREEN_VERSION,
      storage: protectedStorage(DM_SCREEN_VERSION),
      partialize: ({ tabs, activeId }) => ({ tabs, activeId }),
      migrate: (persisted, version) => migrateScreen(persisted, version) as ScreenData,
      merge: mergeStored(DM_SCREEN_KEY, isScreenData),
    },
  ),
);

followStoredChanges(DM_SCREEN_KEY, () => void useScreenStore.persist.rehydrate());
