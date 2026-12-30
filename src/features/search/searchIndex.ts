import { sharedNames, sourceAbbrev } from '@/data/compendium/sources';
import { allNavItems, compendiumNavItem } from '@/app/navigation';
import type { BookIndexEntry, CompendiumEntryBase } from '@/data/compendium/types';
import { classFilterLabel } from '@/features/compendium/classNames';
import { GUIDE_LIST } from '@/features/guides/articles';
import { PREMADE_CLASSES, PREMADE_NAMES } from '@/features/guides/ids';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { categories, getCategory } from '@/features/compendium/categories';
import {
  homebrewSubclassParent,
  homebrewToItem,
  type HomebrewEntry,
  type HomebrewImportedEntry,
  type HomebrewManualEntry,
} from '@/features/homebrew/store';
import {
  applyContentMode,
  type ContentFilter,
} from '@/features/compendium/contentFilter';
import type { ContentMode } from '@/features/ui/contentModeStore';
import type { WikiData } from '@/features/wiki/types';
import { translate } from '@/i18n/useT';
import type { Locale } from '@/i18n/locales';
import {
  matchedWords,
  normalizeSearchText,
  typoDistance,
} from '@/data/compendium/searchText';
import { searchAliases } from './searchAliases';
import {
  fumbleHomebrewItems,
  loadFumbleContent,
} from '@/features/homebrew/fumbleContent';
import {
  fumbleParentClassId,
  type FumbleHomebrewItem,
} from '@/features/homebrew/fumbleIndex';

export type SearchKind = 'tool' | 'compendium' | 'homebrew' | 'wiki' | 'library' | 'own';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  name: string;
  englishName?: string;
  subtitle: string;
  categoryLabel: string;
  to: string;
  keywords?: string;
}

type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;

function translator(locale: Locale): TranslateFn {
  return (key, vars) => translate(locale, key, vars);
}

function toResult(
  kind: SearchKind,
  item: CompendiumEntryBase,
  categoryId: string,
  subtitle: string,
  categoryLabel: string,
): SearchResult {
  const parentClassId =
    categoryId === 'classes'
      ? fumbleParentClassId(item as FumbleHomebrewItem)
      : undefined;
  return {
    kind,
    id: item.id,
    name: item.name,
    ...(item.englishName ? { englishName: item.englishName } : {}),
    subtitle,
    categoryLabel,
    to: parentClassId
      ? `/compendium/classes/${parentClassId}/${item.id}`
      : getCategory(categoryId)
        ? `/compendium/${categoryId}/${item.id}`
        : '/homebrew',
  };
}

interface CategoryIndex {
  id: string;
  label: string;
  items: CompendiumEntryBase[];
}

const SEARCH_ITEM_FIELDS = [
  'id',
  'name',
  'englishName',
  'source',
  'srd',
  'hidden',
  'ua',
  'otherVersions',
  'size',
  'hitDie',
  'feat',
  'category',
  'featureType',
  'level',
  'school',
  'type',
  'rarity',
  'cr',
  'creatureType',
  'time',
  'kind',
  'ruleType',
  'pantheon',
  'hazardType',
  'boonType',
  'ability',
  'languageType',
  'collection',
  'facilityType',
  'objectType',
  'vehicleType',
  'optionType',
  'cardCount',
  '_fumble',
  'isSubclass',
  'parentClassId',
  'className',
  'subtitle',
] as const;

function compactSearchItem(item: CompendiumEntryBase): CompendiumEntryBase {
  const result: Record<string, unknown> = {};
  for (const field of SEARCH_ITEM_FIELDS) {
    const value = (item as unknown as Record<string, unknown>)[field];
    if (
      value == null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      if (value != null) result[field] = value;
      continue;
    }
    if (field === 'otherVersions' && Array.isArray(value)) {
      result.otherVersions = value.filter(
        (entry): entry is { id: string; source: string } =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as { id?: unknown }).id === 'string' &&
          typeof (entry as { source?: unknown }).source === 'string',
      );
    }
  }
  return result as unknown as CompendiumEntryBase;
}

export interface SearchIndex {
  categories: CategoryIndex[];
  wiki: SearchResult[];
  library?: SearchResult[];
}

async function bookResults(locale: Locale, t: TranslateFn): Promise<SearchResult[]> {
  const [index, polish] = await Promise.all([
    import('@/data/generated/books.json'),
    import('@/data/generated/pl/books.json'),
  ]);
  const names = polish.default as Record<string, { name?: string }>;
  return (index.default as BookIndexEntry[]).map((book) => {
    const name = (locale === 'pl' && names[book.id]?.name) || book.name;
    return {
      kind: 'library',
      id: `book-${book.id}`,
      name,
      ...(name === book.name ? {} : { englishName: book.name }),
      subtitle: book.source,
      categoryLabel: t('nav.books'),
      to: `/books/${book.id}`,
    };
  });
}

function guideResults(t: TranslateFn): SearchResult[] {
  return [
    ...GUIDE_LIST.map(({ to, key }) => ({
      kind: 'library' as const,
      id: to,
      name: t(`${key}.title`),
      subtitle: t(`${key}.description`),
      categoryLabel: t('nav.guides'),
      to,
    })),
    ...PREMADE_CLASSES.map((id) => ({
      kind: 'library' as const,
      id: `premade-${id}`,
      name: PREMADE_NAMES[id],
      subtitle: t(`guides.premades.items.${id}.title`),
      categoryLabel: t('guides.premades.title'),
      to: `/premade-characters/${id}`,
    })),
  ];
}

async function libraryResults(locale: Locale): Promise<SearchResult[]> {
  const t = translator(locale);
  return [...guideResults(t), ...(await bookResults(locale, t).catch(() => []))];
}

async function buildFallbackIndex(locale: Locale, t: TranslateFn): Promise<SearchIndex> {
  await loadFumbleContent();
  const categoryData = await Promise.all(
    categories.map(async (category) => ({
      id: category.id,
      label: t(`compendium.categories.${category.id}`),
      items: [
        ...(await loadLocalizedItems(category.id, category.load, locale)),
        ...fumbleHomebrewItems(locale).filter((item) => item.category === category.id),
      ].map(compactSearchItem),
    })),
  );
  const wiki = await import('@/data/generated/wiki.json')
    .then((module) =>
      (module.default as unknown as WikiData).campaigns.flatMap(
        (campaign) => campaign.pages,
      ),
    )
    .catch(() => []);
  return {
    categories: categoryData,
    wiki: wiki.map((page) => ({
      kind: 'wiki',
      id: `${page.campaignId}/${page.slug}`,
      name: page.title,
      subtitle: page.category,
      categoryLabel: t('nav.wiki'),
      to: `/wiki/${page.campaignId}/${page.slug}`,
    })),
  };
}

const indexCache = new Map<Locale, Promise<SearchIndex>>();

async function buildIndex(locale: Locale): Promise<SearchIndex> {
  const t = translator(locale);
  const response = await fetch(
    `${import.meta.env.BASE_URL}search-index-${locale}.json`,
  ).catch(() => null);
  if (!response?.ok) return buildFallbackIndex(locale, t);
  const raw = await response
    .json()
    .then(
      (value) =>
        value as {
          categories: Array<{ id: string; items: CompendiumEntryBase[] }>;
          wiki: Array<{
            campaignId?: string;
            slug: string;
            title: string;
            category?: string;
          }>;
        },
    )
    .catch(() => null);
  if (!raw) return buildFallbackIndex(locale, t);
  return {
    categories: raw.categories.map((category) => ({
      ...category,
      items: category.items.map(compactSearchItem),
      label: t(`compendium.categories.${category.id}`),
    })),
    wiki: raw.wiki.map((page) => ({
      kind: 'wiki',
      id: page.campaignId ? `${page.campaignId}/${page.slug}` : page.slug,
      name: page.title,
      subtitle: page.category ?? '',
      categoryLabel: t('nav.wiki'),
      to: page.campaignId
        ? `/wiki/${page.campaignId}/${page.slug}`
        : `/wiki/${page.slug}`,
    })),
  };
}

export function loadSearchIndex(locale: Locale): Promise<SearchIndex> {
  const cached = indexCache.get(locale);
  if (cached) return cached;
  const promise = Promise.all([buildIndex(locale), libraryResults(locale)]).then(
    ([index, library]) => ({ ...index, library }),
  );
  indexCache.set(locale, promise);
  void promise.catch(() => {
    if (indexCache.get(locale) === promise) indexCache.delete(locale);
  });
  return promise;
}

export function buildPool(
  index: SearchIndex,
  mode: ContentMode | ContentFilter,
  locale: Locale,
  fumbleVisible: boolean | ((id: string) => boolean) = false,
): SearchResult[] {
  const t = translator(locale);
  const compendium = index.categories.flatMap((cat) => {
    const category = getCategory(cat.id);
    const items = applyContentMode(cat.items, mode, fumbleVisible);
    const repeated = sharedNames(items);
    return items.map((item) =>
      toResult(
        'compendium',
        item,
        cat.id,
        [
          category ? category.subtitle(item, t, locale) : '',
          repeated.has(item.name) ? sourceAbbrev(item.source) : '',
        ]
          .filter(Boolean)
          .join(', '),
        cat.label,
      ),
    );
  });
  return [...compendium, ...index.wiki, ...(index.library ?? [])];
}

export function buildToolResults(locale: Locale): SearchResult[] {
  const t = translator(locale);
  const english = translator('en');
  return [compendiumNavItem, ...allNavItems].map((item) => {
    const name = t(item.labelKey);
    const englishName = english(item.labelKey);
    const subtitle = t(item.descriptionKey);
    return {
      kind: 'tool',
      id: item.to,
      name,
      ...(englishName === name ? {} : { englishName }),
      subtitle,
      categoryLabel: t('search.toolCategory'),
      to: item.to,
      keywords: subtitle,
    };
  });
}

export function buildHomebrewResults(
  entries: HomebrewEntry[],
  locale: Locale,
): SearchResult[] {
  const t = translator(locale);
  const subclasses = entries.flatMap((entry): SearchResult[] => {
    if (entry.kind !== 'subclass') return [];
    const parentId = homebrewSubclassParent(entry);
    return [
      {
        kind: 'homebrew',
        id: entry.id,
        name: entry.subclass.name,
        subtitle: t('homebrew.subclassOf', {
          className: classFilterLabel(entry.className, locale),
        }),
        categoryLabel: t('nav.homebrew'),
        to: parentId
          ? `/compendium/classes/${encodeURIComponent(parentId)}/${encodeURIComponent(entry.id)}`
          : '/homebrew',
      },
    ];
  });
  const others = entries
    .filter(
      (entry): entry is HomebrewManualEntry | HomebrewImportedEntry =>
        entry.kind !== 'subclass',
    )
    .map((entry) => {
      const item = homebrewToItem(entry, locale, entries);
      const category = getCategory(entry.category);
      const categoryLabel = category
        ? t(`compendium.categories.${category.id}`)
        : t('nav.homebrew');
      const subtitle =
        item.subtitle || (category ? category.subtitle(item, t, locale) : '');
      return toResult('homebrew', item, entry.category, subtitle, categoryLabel);
    });
  return [...others, ...subclasses];
}

const EXACT_SCORE = 100;
const isCraft = ({ to }: SearchResult) =>
  /^\/compendium\/(?:recipes|homecrafts)\//.test(to);
const PARTIAL_SCORE = 10;
const CRAFT_WEIGHT = 0.5;

export function scoreResult(result: SearchResult, term: string): number {
  const name = normalizeSearchText(result.name);
  const english = result.englishName ? normalizeSearchText(result.englishName) : '';
  const normalizedTerm = normalizeSearchText(term);
  const aliases = searchAliases(result.to);
  if (
    name === normalizedTerm ||
    english === normalizedTerm ||
    aliases.includes(normalizedTerm)
  )
    return EXACT_SCORE;
  if (name.startsWith(normalizedTerm) || english.startsWith(normalizedTerm)) return 80;
  if (
    ` ${name}`.includes(` ${normalizedTerm}`) ||
    ` ${english}`.includes(` ${normalizedTerm}`)
  )
    return 60;
  if (
    normalizedTerm.length >= 4 &&
    aliases.some((alias) => alias.startsWith(normalizedTerm))
  )
    return 50;
  if (name.includes(normalizedTerm) || english.includes(normalizedTerm)) return 40;
  const words = Math.max(
    matchedWords(name, normalizedTerm),
    matchedWords(english, normalizedTerm),
  );
  if (words === 1) return 30;
  if (
    result.keywords &&
    normalizedTerm.length >= 3 &&
    ` ${normalizeSearchText(result.keywords)}`.includes(` ${normalizedTerm}`)
  )
    return 20;
  return words >= 0.5 ? PARTIAL_SCORE * words : 0;
}

function misspelled(pool: SearchResult[], term: string) {
  const distance = typoDistance(term);
  if (!distance) return [];
  return pool.flatMap((result) => {
    const typos = Math.min(
      ...[result.name, result.englishName ?? ''].map((name) =>
        distance(normalizeSearchText(name)),
      ),
    );
    if (typos === Infinity) return [];
    const score = (PARTIAL_SCORE - typos) * (isCraft(result) ? CRAFT_WEIGHT : 1);
    return [{ result, score }];
  });
}

export function searchResults(
  pool: SearchResult[],
  query: string,
  limit = 50,
): SearchResult[] {
  const term = normalizeSearchText(query.trim());
  if (!term) return [];
  const scored: Array<{ result: SearchResult; score: number }> = [];
  for (const result of pool) {
    const score = scoreResult(result, term) * (isCraft(result) ? CRAFT_WEIGHT : 1);
    if (score > 0) scored.push({ result, score });
  }
  const full = scored.filter((entry) => entry.score >= PARTIAL_SCORE);
  const close = full.length ? [] : misspelled(pool, term);
  const listed = full.length ? full : close.length ? close : scored;
  const exact = ({ score }: { score: number }) => Number(score === EXACT_SCORE);
  listed.sort((a, b) => {
    if (exact(a) !== exact(b)) return exact(b) - exact(a);
    const tools = Number(b.result.kind === 'tool') - Number(a.result.kind === 'tool');
    if (tools !== 0) return tools;
    if (a.score !== b.score) return b.score - a.score;
    const craft = Number(isCraft(a.result)) - Number(isCraft(b.result));
    if (craft !== 0) return craft;
    const own = Number(b.result.kind === 'own') - Number(a.result.kind === 'own');
    if (own !== 0) return own;
    if (a.result.name.length !== b.result.name.length) {
      return a.result.name.length - b.result.name.length;
    }
    return a.result.name.localeCompare(b.result.name);
  });
  return listed.slice(0, limit).map((entry) => entry.result);
}
