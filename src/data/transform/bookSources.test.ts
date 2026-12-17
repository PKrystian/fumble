import { describe, expect, it } from 'vitest';
import books from '../generated/books.json';
import bookSources from '../generated/book-sources.json';
import type { BookIndexEntry } from '../compendium/types';
import { toBookSources } from './bookSources';

describe('book sources', () => {
  it('keeps only the fields source names and editions need', () => {
    expect(
      toBookSources([
        { id: 'a', name: 'A', source: 'A', group: 'core', type: 'book', contents: [] },
        {
          id: 'b',
          name: 'B',
          source: 'B',
          group: 'core',
          type: 'adventure',
          published: '2024-01-01',
          contents: [],
        },
      ]),
    ).toEqual([
      { id: 'a', source: 'A', type: 'book' },
      { id: 'b', source: 'B', type: 'adventure', published: '2024-01-01' },
    ]);
  });

  it('matches the generated book index', () => {
    expect(bookSources).toEqual(toBookSources(books as BookIndexEntry[]));
  });
});
