import data from '../generated/sources.json';
import bookSources from '../generated/book-sources.json';
import plBooks from '../generated/pl/books.json';
import plSources from '../generated/pl/sources.json';
import type { Locale } from '../../i18n/locales';
import type { BookIndexEntry } from './types';
import type { BookSource } from '../transform/bookSources';

const names = data as Record<string, string>;
const plBookNames = plBooks as Record<string, { name?: string }>;

const plSourceNames: Record<string, string> = { ...plSources };

const ranks = new Map<string, number>();
const adventures = new Set<string>();
for (const book of bookSources as BookSource[]) {
  ranks.set(book.source, Date.parse(book.published!));
  if (book.type === 'adventure') adventures.add(book.source);
  const translatedName = plBookNames[book.id]?.name;
  if (translatedName) plSourceNames[book.source] = translatedName;
}

const bookIds = new Set((bookSources as BookSource[]).map((book) => book.id));

export function hasBook(id: string): boolean {
  return bookIds.has(id);
}

export function sourceName(code: string, locale?: Locale): string {
  if (code === 'Homebrew') return locale === 'pl' ? 'Zawartość własna' : 'My Homebrew';
  const sourceNames = locale === 'pl' ? plSourceNames : names;
  return sourceNames[code] ?? code;
}

export function localizedBookName(entry: BookIndexEntry, locale?: Locale): string {
  if (locale === 'pl') {
    return plBookNames[entry.id]?.name ?? entry.name;
  }
  return entry.name;
}

export function isAdventureSource(code: string): boolean {
  return adventures.has(code);
}

export function sourceRank(code: string): number {
  return ranks.get(code) ?? 0;
}

export type Edition = '2024' | '2014';

const EDITION_CUTOFF_TS = Date.parse('2024-09-17');

export function sourceEdition(code: string): Edition {
  return sourceRank(code) >= EDITION_CUTOFF_TS ? '2024' : '2014';
}

export function isUaSource(code: string): boolean {
  return code.startsWith('UA');
}

const CORE_2024 = new Set(['XPHB', 'XDMG', 'XMM']);

export function sourceAbbrev(code: string): string {
  if (isUaSource(code)) return 'UA';
  if (CORE_2024.has(code)) return `${code.slice(1)}'24`;
  if (CORE_2024.has(`X${code}`)) return `${code}'14`;
  return code;
}

export function sharedNames(
  items: readonly { name: string; source: string }[],
): ReadonlySet<string> {
  const sources = new Map<string, string>();
  const shared = new Set<string>();
  for (const { name, source } of items) {
    const first = sources.get(name);
    if (first === undefined) sources.set(name, source);
    else if (first !== source) shared.add(name);
  }
  return shared;
}
