import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { followStoredChanges, fumbleStorage } from '@/features/storage/safeStorage';

export const READING_KEY = 'fumble-reading';
export const READING_VERSION = 1;
export const READING_FONTS = ['default', 'hyperlegible', 'dyslexic'] as const;
export const READING_SIZES = [100, 112, 125, 150] as const;
export const READING_SPACINGS = ['normal', 'wide'] as const;

export type ReadingFont = (typeof READING_FONTS)[number];
export type ReadingSize = (typeof READING_SIZES)[number];
export type ReadingSpacing = (typeof READING_SPACINGS)[number];

export interface ReadingSettings {
  font: ReadingFont;
  size: ReadingSize;
  spacing: ReadingSpacing;
}

interface ReadingState extends ReadingSettings {
  set: (patch: Partial<ReadingSettings>) => void;
  reset: () => void;
}

export function defaultReading(): ReadingSettings {
  return { font: 'default', size: 100, spacing: 'normal' };
}

export function isReadingSettings(value: unknown): value is ReadingSettings {
  return (
    typeof value === 'object' &&
    value !== null &&
    READING_FONTS.includes((value as ReadingSettings).font) &&
    READING_SIZES.includes((value as ReadingSettings).size) &&
    READING_SPACINGS.includes((value as ReadingSettings).spacing)
  );
}

export function isReadingBackup(
  value: unknown,
): value is { state: ReadingSettings; version: number } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { version?: unknown }).version === READING_VERSION &&
    isReadingSettings((value as { state?: unknown }).state)
  );
}

export function applyReading({ font, size, spacing }: ReadingSettings): void {
  const root = document.documentElement;
  if (font === 'default') delete root.dataset.font;
  else root.dataset.font = font;
  if (spacing === 'normal') delete root.dataset.spacing;
  else root.dataset.spacing = spacing;
  if (size < 125) delete root.dataset.size;
  else root.dataset.size = String(size);
  root.style.fontSize = size === 100 ? '' : `${size}%`;
}

export const useReadingStore = create<ReadingState>()(
  persist(
    (set) => ({
      ...defaultReading(),
      set: (patch) => set(patch),
      reset: () => set(defaultReading()),
    }),
    {
      name: READING_KEY,
      version: READING_VERSION,
      storage: fumbleStorage,
      partialize: ({ font, size, spacing }) => ({ font, size, spacing }),
      merge: (persisted, current) =>
        isReadingSettings(persisted) ? { ...current, ...persisted } : current,
    },
  ),
);

applyReading(useReadingStore.getState());
useReadingStore.subscribe(applyReading);
followStoredChanges(READING_KEY, () => void useReadingStore.persist.rehydrate());
