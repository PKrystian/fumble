import type { BookIndexEntry } from '../compendium/types';

export type BookSource = Pick<BookIndexEntry, 'id' | 'source' | 'type' | 'published'>;

export function toBookSources(books: BookIndexEntry[]): BookSource[] {
  return books.map(({ id, source, type, published }) => ({
    id,
    source,
    type,
    ...(published === undefined ? {} : { published }),
  }));
}
