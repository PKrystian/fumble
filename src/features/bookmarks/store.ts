import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { protectedStorage, readable } from '@/features/storage/keptData';
import { followStoredChanges } from '@/features/storage/safeStorage';
import {
  BOOKMARKS_KEY,
  BOOKMARKS_VERSION,
  BOOKMARK_LIMIT,
  NOTE_MAX,
  bookmarkKey,
  cleanName,
  readBookmarks,
  type Bookmark,
  type BookmarkTarget,
  type Bookmarks,
} from './model';

interface BookmarkState {
  bookmarks: Bookmarks;
  toggleFavorite: (target: BookmarkTarget) => boolean;
  setNote: (target: BookmarkTarget, note: string) => boolean;
  remove: (key: string) => void;
}

function write(
  bookmarks: Bookmarks,
  target: BookmarkTarget,
  patch: Pick<Bookmark, 'favorite' | 'note'>,
): Bookmarks | null {
  const key = bookmarkKey(target.category, target.id);
  const next = { ...bookmarks };
  if (!patch.favorite && !patch.note.trim()) {
    delete next[key];
    return next;
  }
  if (!next[key] && Object.keys(next).length >= BOOKMARK_LIMIT) return null;
  next[key] = {
    category: target.category,
    id: target.id,
    name: cleanName(target.name),
    ...patch,
    updatedAt: Date.now(),
  };
  return next;
}

export const useBookmarkStore = create<BookmarkState>()(
  persist(
    (set, get) => ({
      bookmarks: {},
      toggleFavorite: (target) => {
        const current = get().bookmarks[bookmarkKey(target.category, target.id)];
        const next = write(get().bookmarks, target, {
          favorite: !current?.favorite,
          note: current?.note ?? '',
        });
        if (!next) return false;
        set({ bookmarks: next });
        return true;
      },
      setNote: (target, note) => {
        const current = get().bookmarks[bookmarkKey(target.category, target.id)];
        const next = write(get().bookmarks, target, {
          favorite: current?.favorite ?? false,
          note: note.slice(0, NOTE_MAX),
        });
        if (!next) return false;
        set({ bookmarks: next });
        return true;
      },
      remove: (key) => {
        const next = { ...get().bookmarks };
        delete next[key];
        set({ bookmarks: next });
      },
    }),
    {
      name: BOOKMARKS_KEY,
      version: BOOKMARKS_VERSION,
      storage: protectedStorage(BOOKMARKS_VERSION),
      partialize: ({ bookmarks }) => ({ bookmarks }),
      merge: (persisted, current) => ({
        ...current,
        bookmarks:
          readable(BOOKMARKS_KEY, persisted, (value) =>
            readBookmarks((value as { bookmarks?: unknown } | null)?.bookmarks),
          ) ?? {},
      }),
    },
  ),
);

export function useBookmark(category: string, id: string): Bookmark | undefined {
  return useBookmarkStore((state) => state.bookmarks[bookmarkKey(category, id)]);
}

export function useFavoriteIds(category: string): ReadonlySet<string> {
  const bookmarks = useBookmarkStore((state) => state.bookmarks);
  return useMemo(
    () =>
      new Set(
        Object.values(bookmarks)
          .filter((item) => item.favorite && item.category === category)
          .map((item) => item.id),
      ),
    [bookmarks, category],
  );
}

followStoredChanges(BOOKMARKS_KEY, () => void useBookmarkStore.persist.rehydrate());
