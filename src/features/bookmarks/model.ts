export const BOOKMARKS_KEY = 'fumble-bookmarks';
export const BOOKMARKS_VERSION = 1;
export const NOTE_MAX = 5000;
export const NAME_MAX = 200;
export const BOOKMARK_LIMIT = 2000;

export interface Bookmark {
  category: string;
  id: string;
  name: string;
  favorite: boolean;
  note: string;
  updatedAt: number;
}

export interface BookmarkTarget {
  category: string;
  id: string;
  name: string;
}

export type Bookmarks = Record<string, Bookmark>;

export function bookmarkKey(category: string, id: string): string {
  return `${category}/${id}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    value !== '' &&
    value.length <= 200 &&
    !value.includes('/')
  );
}

export function readBookmark(value: unknown): Bookmark | null {
  if (!isRecord(value)) return null;
  const { category, id, name, favorite, note, updatedAt } = value;
  if (!isId(category) || !isId(id)) return null;
  if (typeof name !== 'string' || name.length > NAME_MAX) return null;
  if (typeof favorite !== 'boolean' || typeof note !== 'string' || note.length > NOTE_MAX)
    return null;
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || updatedAt < 0)
    return null;
  if (!favorite && !note.trim()) return null;
  return { category, id, name, favorite, note, updatedAt };
}

export function readBookmarks(value: unknown): Bookmarks | null {
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > BOOKMARK_LIMIT) return null;
  const bookmarks: Bookmarks = {};
  for (const [key, item] of entries) {
    const bookmark = readBookmark(item);
    if (!bookmark || bookmarkKey(bookmark.category, bookmark.id) !== key) return null;
    bookmarks[key] = bookmark;
  }
  return bookmarks;
}

export function isBookmarksBackup(value: unknown): boolean {
  return (
    isRecord(value) &&
    value.version === BOOKMARKS_VERSION &&
    isRecord(value.state) &&
    Object.keys(value.state).every((key) => key === 'bookmarks') &&
    readBookmarks(value.state.bookmarks ?? {}) !== null
  );
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}
