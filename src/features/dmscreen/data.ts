import type { CompendiumEntryBase, ConditionEntry } from '@/data/compendium/types';
import { loadLocalizedItems } from '@/data/compendium/overlay';
import { getCategory } from '@/features/compendium/categories';
import type { ContentFilter } from '@/features/compendium/contentFilter';
import type { ContentMode } from '@/features/ui/contentModeStore';
import { cachedLoader } from '@/features/generators/useLocalizedData';
import {
  buildPool,
  loadSearchIndex,
  searchResults,
  type SearchIndex,
} from '@/features/search/searchIndex';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/locales';
import type { ScreenRules } from './model';

export interface ReferenceResult {
  category: string;
  id: string;
  name: string;
  categoryLabel: string;
}

const loaders = new Map<string, ReturnType<typeof cachedLoader<CompendiumEntryBase[]>>>();

export function categoryLoader(category: string) {
  let loader = loaders.get(category);
  if (!loader) {
    loader = cachedLoader(async (locale) => {
      const source = getCategory(category);
      if (!source) return [];
      const load = source.load as () => Promise<CompendiumEntryBase[]>;
      return loadLocalizedItems(category, load, locale);
    });
    loaders.set(category, loader);
  }
  return loader;
}

export const loadConditions = cachedLoader(async (locale) => {
  const load = categoryLoader('conditions');
  const [english, localized] = (await Promise.all([
    load(DEFAULT_LOCALE),
    load(locale),
  ])) as [ConditionEntry[], ConditionEntry[]];
  const diseases = new Set(
    english.filter((item) => item.kind === 'disease').map((item) => item.id),
  );
  return localized.filter((item) => !diseases.has(item.id));
});

export const loadReferenceIndex = cachedLoader((locale) => loadSearchIndex(locale));

export function referenceResults(
  index: SearchIndex,
  mode: ContentMode | ContentFilter,
  locale: Locale,
  query: string,
): ReferenceResult[] {
  return searchResults(
    buildPool(index, mode, locale).filter((result) => result.kind === 'compendium'),
    query,
    12,
  ).map((result) => {
    const parts = result.to.split('/').filter(Boolean);
    return {
      category: parts[1]!,
      id: result.id,
      name: result.name,
      categoryLabel: result.categoryLabel,
    };
  });
}

export const loadScreenRules = cachedLoader(async (locale) =>
  locale === 'pl'
    ? ((await import('@/data/dmscreen/pl/rules.json')).default as ScreenRules)
    : ((await import('@/data/dmscreen/rules.json')).default as ScreenRules),
);
