import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { followStoredChanges, fumbleStorage } from '@/features/storage/safeStorage';

export const THEME_KEY = 'fumble-theme';
export const THEMES = ['system', 'dark', 'light'] as const;
export const THEME_COLORS = { dark: '#0a0a0a', light: '#ffffff' } as const;

export type Theme = (typeof THEMES)[number];
export type ResolvedTheme = Exclude<Theme, 'system'>;

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

function prefersLight(): boolean {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches === true;
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme !== 'system') return theme;
  return prefersLight() ? 'light' : 'dark';
}

export function applyTheme(theme: Theme): void {
  const resolved = resolveTheme(theme);
  document.documentElement.dataset.theme = resolved;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[resolved]);
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: 'dark',
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: THEME_KEY,
      version: 1,
      storage: fumbleStorage,
      partialize: ({ theme }) => ({ theme }),
      merge: (persisted, current) => {
        const theme = (persisted as { theme?: unknown } | null)?.theme;
        return THEMES.includes(theme as Theme)
          ? { ...current, theme: theme as Theme }
          : current;
      },
    },
  ),
);

applyTheme(useThemeStore.getState().theme);
useThemeStore.subscribe((state) => applyTheme(state.theme));
window
  .matchMedia?.('(prefers-color-scheme: light)')
  ?.addEventListener?.('change', () => applyTheme(useThemeStore.getState().theme));
followStoredChanges(THEME_KEY, () => void useThemeStore.persist.rehydrate());
