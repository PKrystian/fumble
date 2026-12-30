import type { CompendiumEntryBase } from '@/data/compendium/types';
import { referencePreview } from '@/data/compendium/referencePreview';
import { isChunked, isPartial } from '@/data/compendium/chunks';
import {
  completeLocalizedEntries,
  loadLocalizedIndex,
  loadLocalizedItems,
  type LocalizedCategory,
} from '@/data/compendium/overlay';
import { translate } from '@/i18n/useT';
import type { Locale } from '@/i18n/locales';
import {
  fumbleHomebrewItems,
  loadFumbleContent,
} from '@/features/homebrew/fumbleContent';
import {
  homebrewToItem,
  useHomebrewStore,
  type HomebrewEntry,
} from '@/features/homebrew/store';
import { getCategory } from './categories';

export interface ReferenceHint {
  name: string;
  englishName?: string;
  subtitle: string;
  description: string;
}

export interface OptionReference {
  category: string;
  name: string;
  source: string;
}

export interface ResolvedReference {
  item: CompendiumEntryBase;
  slug: string;
}

const cache = new Map<string, Promise<CompendiumEntryBase[]>>();
const indexCache = new Map<string, Promise<LocalizedCategory<CompendiumEntryBase>>>();

function loadIndex(
  categoryId: string,
  locale: string,
): Promise<LocalizedCategory<CompendiumEntryBase>> {
  const cacheKey = `${locale}/${categoryId}`;
  const existing = indexCache.get(cacheKey);
  if (existing) return existing;
  const promise = loadLocalizedIndex(categoryId, locale);
  indexCache.set(cacheKey, promise);
  void promise.catch(() => indexCache.delete(cacheKey));
  return promise;
}

async function completeItem(
  categoryId: string,
  item: CompendiumEntryBase,
  locale: string,
): Promise<CompendiumEntryBase> {
  if (!isPartial(item)) return item;
  try {
    const index = await loadIndex(categoryId, locale);
    const completed = await completeLocalizedEntries(
      categoryId,
      [item.id],
      index,
      locale,
    );
    return completed.items.find((entry) => entry.id === item.id) ?? item;
  } catch {
    return item;
  }
}

function loadItems(categoryId: string, locale: string): Promise<CompendiumEntryBase[]> {
  const cacheKey = `${locale}/${categoryId}`;
  const existing = cache.get(cacheKey);
  if (existing) return existing;
  const category = getCategory(categoryId);
  const promise =
    categoryId === 'bestiary' && import.meta.env.PROD
      ? fetch(`${import.meta.env.BASE_URL}bestiary-references-${locale}.json`).then(
          async (response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return (await response.json()) as CompendiumEntryBase[];
          },
        )
      : category && isChunked(categoryId)
        ? loadIndex(categoryId, locale).then((index) => index.items)
        : category
          ? loadLocalizedItems(categoryId, category.load, locale)
          : Promise.resolve([]);
  cache.set(cacheKey, promise);
  void promise.catch(() => {
    if (cache.get(cacheKey) === promise) cache.delete(cacheKey);
  });
  return promise;
}

function supplementalItems(categoryId: string, locale: Locale): CompendiumEntryBase[] {
  const fumbleItems = fumbleHomebrewItems(locale).filter(
    (item) => item.category === categoryId,
  );
  const homebrewEntries = useHomebrewStore.getState().entries;
  const homebrewItems = homebrewEntries
    .filter(
      (entry): entry is Exclude<HomebrewEntry, { kind: 'subclass' }> =>
        entry.kind !== 'subclass' && entry.category === categoryId,
    )
    .map((entry) => homebrewToItem(entry, locale, homebrewEntries));
  return [...fumbleItems, ...homebrewItems];
}

export async function loadReferenceItems(
  categoryId: string,
  locale: Locale,
  source?: string,
): Promise<CompendiumEntryBase[]> {
  const [items] = await Promise.all([loadItems(categoryId, locale), loadFumbleContent()]);
  const allItems = [...items, ...supplementalItems(categoryId, locale)];
  const normalizedSource = source?.toLowerCase();
  return normalizedSource
    ? allItems.filter((item) => item.source.toLowerCase() === normalizedSource)
    : allItems;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function matchesReference(
  item: CompendiumEntryBase,
  slug: string,
  label: string,
): boolean {
  if (item.id === slug) return true;
  const names = [item.name, item.englishName].filter((value): value is string =>
    Boolean(value),
  );
  return names.some(
    (value) => slugify(value) === slug || normalized(value) === normalized(label),
  );
}

export async function resolveReference(
  categoryId: string,
  slug: string,
  locale: Locale,
  label: string,
  source?: string,
): Promise<ResolvedReference | null> {
  let items: CompendiumEntryBase[];
  try {
    items = await loadReferenceItems(categoryId, locale, source);
  } catch {
    return null;
  }
  const item = items.find((candidate) => matchesReference(candidate, slug, label));
  return item ? { item, slug: item.id } : null;
}

export async function loadReferenceEntry(
  { category, name, source }: OptionReference,
  locale: Locale,
): Promise<CompendiumEntryBase | null> {
  const resolved = await resolveReference(category, slugify(name), locale, name, source);
  return resolved ? completeItem(category, resolved.item, locale) : null;
}

export async function loadReferenceNames(
  categoryId: string,
  locale: Locale,
): Promise<Map<string, string>> {
  const items = await loadReferenceItems(categoryId, locale);
  return new Map(items.map((item) => [item.id, item.name]));
}

export async function loadReferenceName(
  categoryId: string,
  slug: string,
  locale: string,
  label: string,
  source?: string,
): Promise<string | null> {
  if (locale === 'en') return null;
  const referenceLocale = locale as Locale;
  const [localized, english] = await Promise.all([
    loadReferenceItems(categoryId, referenceLocale, source),
    loadReferenceItems(categoryId, 'en', source),
  ]);
  const englishItem = english.find(
    (item) => item.id === slug && item.name.toLowerCase() === label.toLowerCase(),
  );
  if (!englishItem) return null;
  const localizedName = localized.find((i) => i.id === slug)?.name;
  return localizedName && localizedName !== englishItem.name ? localizedName : null;
}

export async function loadReferenceHint(
  categoryId: string,
  slug: string,
  locale: string,
  source?: string,
): Promise<ReferenceHint | null> {
  const resolved = await resolveReference(
    categoryId,
    slug,
    locale as Locale,
    slug,
    source,
  );
  if (!resolved) return null;
  const item = await completeItem(categoryId, resolved.item, locale);

  const category = getCategory(categoryId);
  const itemSubtitle = (item as CompendiumEntryBase & { subtitle?: unknown }).subtitle;
  const subtitle =
    typeof itemSubtitle === 'string'
      ? itemSubtitle
      : category!.subtitle(
          item,
          (key, vars) => translate(locale as Locale, key, vars),
          locale as Locale,
        );
  const description = referencePreview(item);
  return {
    name: item.name,
    ...(item.englishName ? { englishName: item.englishName } : {}),
    subtitle,
    description,
  };
}
