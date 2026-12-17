import type { CompendiumEntryBase } from './types';
import { type CategoryOverlay, localizeItems } from './localize';
import {
  chunkOf,
  completeOverlay,
  hasChunkedOverlay,
  loadDetails,
  loadFullOverlay,
  loadIndex,
  loadOverlayIndex,
} from './chunks';
import { completeRecord } from './chunking';

const overlayUrls = import.meta.glob<string>('../generated/*/*.json', {
  eager: true,
  query: '?url',
  import: 'default',
});

const overlayCache = new Map<string, Promise<CategoryOverlay | undefined>>();

function loadOverlayFile(
  categoryId: string,
  locale: string,
): Promise<CategoryOverlay | undefined> {
  if (hasChunkedOverlay(categoryId, locale)) return loadFullOverlay(categoryId, locale);
  const suffix = `/${locale}/${categoryId}.json`;
  const url = Object.entries(overlayUrls).find(([path]) => path.endsWith(suffix))?.[1];
  return url
    ? fetch(url).then(async (response) => {
        if (!response.ok)
          throw new Error(`Failed to load overlay: ${locale}/${categoryId}`);
        return (await response.json()) as CategoryOverlay;
      })
    : Promise.resolve(undefined);
}

export function loadCategoryOverlay(
  categoryId: string,
  locale: string,
): Promise<CategoryOverlay | undefined> {
  const cacheKey = `${locale}/${categoryId}`;
  const cached = overlayCache.get(cacheKey);
  if (cached) return cached;
  const promise = loadOverlayFile(categoryId, locale);
  overlayCache.set(cacheKey, promise);
  void promise.catch(() => {
    if (overlayCache.get(cacheKey) === promise) overlayCache.delete(cacheKey);
  });
  return promise;
}

export async function loadLocalizedItems<T extends CompendiumEntryBase>(
  categoryId: string,
  load: () => Promise<T[]>,
  locale: string,
): Promise<T[]> {
  return (await loadLocalizedCategory(categoryId, load, locale)).items;
}

export interface LocalizedCategory<T extends CompendiumEntryBase> {
  baseItems: T[];
  overlay: CategoryOverlay | undefined;
  items: T[];
}

export async function loadLocalizedCategory<T extends CompendiumEntryBase>(
  categoryId: string,
  load: () => Promise<T[]>,
  locale: string,
): Promise<LocalizedCategory<T>> {
  const [baseItems, overlay] = await Promise.all([
    load(),
    loadCategoryOverlay(categoryId, locale),
  ]);
  return {
    baseItems,
    overlay,
    items: localizeItems(
      baseItems,
      locale === 'pl' ? overlay : undefined,
      locale === 'pl' ? 'pl' : 'en',
    ),
  };
}

export async function loadLocalizedIndex<T extends CompendiumEntryBase>(
  categoryId: string,
  locale: string,
): Promise<LocalizedCategory<T>> {
  const [baseItems, overlay] = await Promise.all([
    loadIndex<T>(categoryId),
    loadOverlayIndex(categoryId, locale),
  ]);
  return {
    baseItems,
    overlay,
    items: localizeItems(
      baseItems,
      locale === 'pl' ? overlay : undefined,
      locale === 'pl' ? 'pl' : 'en',
    ),
  };
}

export async function completeLocalizedEntries<T extends CompendiumEntryBase>(
  categoryId: string,
  ids: readonly string[],
  index: LocalizedCategory<T>,
  locale: string,
): Promise<LocalizedCategory<T>> {
  const wanted = index.baseItems.filter(
    (item) => ids.includes(item.id) && chunkOf(item) !== undefined,
  );
  const chunks = [...new Set(wanted.map((item) => chunkOf(item)!))];
  const details = await Promise.all(
    chunks.map((chunk) => loadDetails(categoryId, locale, chunk)),
  );
  const base = Object.assign({}, ...details.map((detail) => detail.base));
  const overlayDetails = Object.assign({}, ...details.map((detail) => detail.overlay));
  const completedBase = new Map(
    wanted.map((item) => [item.id, completeRecord(item, base[item.id])] as const),
  );
  const overlay: CategoryOverlay | undefined = index.overlay
    ? { ...index.overlay }
    : undefined;
  if (overlay)
    for (const item of wanted) {
      const entry = completeOverlay(index.overlay![item.id], overlayDetails[item.id]);
      if (entry) overlay[item.id] = entry;
    }
  const translation = locale === 'pl' ? overlay : undefined;
  const completedItems = new Map(
    [...completedBase.values()].map((item) => {
      const parentRace = (item as { parentRace?: string }).parentRace;
      const parents = parentRace
        ? index.baseItems.filter((candidate) => candidate.name === parentRace)
        : [];
      const [localized] = localizeItems(
        [item, ...parents],
        translation,
        locale === 'pl' ? 'pl' : 'en',
      );
      return [item.id, localized!] as const;
    }),
  );
  return {
    baseItems: index.baseItems.map((item) => completedBase.get(item.id) ?? item),
    overlay,
    items: index.items.map((item) => completedItems.get(item.id) ?? item),
  };
}
