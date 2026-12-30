import { useFirearmsVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { DetailPresentation } from '@/features/ui/detailPresentationContext';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  GitCompare,
  IdCard,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  SquareStack,
  Star,
  Pencil,
  Swords,
  Wand2,
  RotateCcw,
} from 'lucide-react';
import {
  type CategoryFilter,
  type CompendiumCategory,
  categories,
  getCategory,
} from './categories';
import { useCategoryItems } from './useCategoryItems';
import { isPartial } from '@/data/compendium/chunks';
import { applyContentMode } from './contentFilter';
import { EntryRenderer } from './EntryRenderer';
import { DetailContents } from './DetailContents';
import { catalogSearchText } from './catalogSearch';
import { FilterBar } from './FilterBar';
import {
  type SortDir,
  compareItems,
  matchesFilters,
  normalizeFilterValue,
} from './filterSort';
import {
  imageUrl,
  PRIMARY_IMAGE_HEIGHT,
  PRIMARY_IMAGE_WIDTH,
} from '@/data/compendium/images';
import {
  hasBook,
  isUaSource,
  sharedNames,
  sourceAbbrev,
  sourceName,
} from '@/data/compendium/sources';
import {
  homebrewSubclassesFor,
  isHomebrew,
  useHomebrewStore,
} from '@/features/homebrew/store';
import { HomebrewArtwork } from '@/features/homebrew/HomebrewImage';
import { PrivateArtwork } from '@/features/homebrew/artworkPolicy';
import { HomebrewDetail } from '@/features/homebrew/HomebrewDetail';
import { FumbleBadge } from '@/features/homebrew/FumbleBadge';
import { FumbleDetail } from '@/features/homebrew/FumbleDetail';
import { fumbleParentClassId, isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { useContentFilter } from '@/features/campaign/store';
import { CampaignBlockButton } from '@/features/campaign/CampaignBlockButton';
import { ContentStatus } from '@/features/settings/ContentStatus';
import { bookAnchorHash } from '@/features/books/readerAnchor';
import { NotFoundPage } from '@/features/NotFoundPage';
import { useLightbox } from '@/features/ui/lightboxStore';
import { useSidebarStore } from '@/features/ui/sidebarStore';
import { OriginalName } from '@/features/ui/OriginalName';
import { Link, Navigate } from '@/i18n/path';
import { buttonClass } from '@/features/ui/styles';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { useUrlSearchState } from '@/features/ui/useUrlSearchState';
import { Button, SearchField } from '@/features/ui/primitives';
import { toggleChipClass } from '@/features/ui/styles';
import {
  includesTerm,
  normalizeSearchText,
  similarNames,
} from '@/data/compendium/searchText';
import { stripMarkup } from '@/data/transform/util';
import {
  compendiumPrintingSeo,
  isCompendiumSubclassIndexable,
} from '@/data/compendium/indexability';
import { getCompendiumCategorySeo, getCompendiumEntrySeo } from '@/data/compendium/seo';
import type { ClassEntry, MonsterEntry, SpellEntry } from '@/data/compendium/types';
import { BestiaryInitiativeAction } from '@/features/initiative/BestiaryInitiativeDialog';
import { AddToSpellbook } from '@/features/spellbook/AddToSpellbook';
import { AddToCharacter } from '@/features/character/AddToCharacter';
import {
  EntryNote,
  FavoriteButton,
  NoteButton,
} from '@/features/bookmarks/BookmarkControls';
import { useFavoriteIds } from '@/features/bookmarks/store';
import {
  comparePairFor,
  isCompareCategory,
  type ComparableItem,
} from '@/features/compare/compare';
import type { CompendiumKind } from '@/features/character/compendiumRows';

const ADD_TO_CHARACTER = new Set<string>([
  'spells',
  'items',
  'feats',
  'boons',
  'charoptions',
]);
import { readMonsterSnapshot } from '@/data/compendium/monsterSnapshot';
import { findSubclassByRouteKey, subclassRouteKey } from './subclassRoute';

const OWN_CONTENT_SEO: ReturnType<typeof compendiumPrintingSeo> = { indexable: true };
import { localizePlainText, parseMarkup } from './markup';
import { EntryLanguage, ownTextLanguage } from './entryLanguage';
import { hasPrerenderedPage, revealApp, showPrerenderedRetry } from '@/seo/prerendered';

function categoryLabel(category: CompendiumCategory, t: (key: string) => string): string {
  return t(`compendium.categories.${category.id}`);
}

const MAIN_CATEGORIES = new Set<string>([
  'spells',
  'items',
  'bestiary',
  'classes',
  'species',
  'backgrounds',
  'feats',
  'conditions',
  'rules',
  'actions',
  'optionalfeatures',
]);

const NO_FILTERS: CategoryFilter[] = [];
const LIST_PAGE_SIZE = 200;
const LIST_SCROLL = new Map<string, number>();

function centerInside(container: HTMLElement, item: HTMLElement, axis: 'x' | 'y') {
  const box = container.getBoundingClientRect();
  const rect = item.getBoundingClientRect();
  if (axis === 'x') {
    if (rect.left >= box.left && rect.right <= box.right) return;
    container.scrollLeft += rect.left - box.left - (box.width - rect.width) / 2;
    return;
  }
  if (rect.top >= box.top && rect.bottom <= box.bottom) return;
  container.scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
}

const LEGACY_ENTRY_ALIASES: Record<string, string> = {
  'items/danoth-s-visor': 'items/danoth-s-visor-dormant',
  'bestiary/mwaxanar': 'bestiary/mwaxanare',
};

function CompendiumLandingPage() {
  const { t } = useT();
  const firearms = useFirearmsVisible();
  useEffect(() => {
    revealApp();
  }, []);
  useSeo(t('seo.pageTitles.compendium'), t('seo.pageDescriptions.compendium'));

  return (
    <div className="page-shell">
      <header className="mb-8">
        <h1 className="text-ink-50 page-title">{t('compendium.title')}</h1>
        <p className="mt-2 max-w-3xl text-ink-300">
          {t('seo.pageDescriptions.compendium')}
        </p>
        <ContentStatus />
      </header>
      <nav aria-label={t('compendium.categoriesNav')}>
        <ul className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {categories
            .filter((category) => firearms || category.id !== 'firearms')
            .map((category) => (
              <li key={category.id}>
                <Link to={`/compendium/${category.id}`} className="catalog-card">
                  <h2 className="text-ink-50 section-title">
                    {categoryLabel(category, t)}
                  </h2>
                  <p className="mt-2 text-sm text-ink-300">
                    {t(`compendium.seo.categoryDescriptions.${category.id}`)}
                  </p>
                </Link>
              </li>
            ))}
        </ul>
      </nav>
    </div>
  );
}

export function CompendiumPage() {
  const { category: categoryId, id, subclass: subclassId } = useParams();

  if (!categoryId) return <CompendiumLandingPage />;

  const category = getCategory(categoryId);
  if (!category) return <NotFoundPage />;

  const legacyTarget =
    id && !subclassId ? LEGACY_ENTRY_ALIASES[`${categoryId}/${id}`] : undefined;
  if (legacyTarget) {
    return <Navigate to={`/compendium/${legacyTarget}`} replace />;
  }

  return (
    <CompendiumBrowser
      key={categoryId}
      categoryId={categoryId}
      selectedId={id}
      selectedSubclassId={subclassId}
    />
  );
}

function CompendiumBrowser({
  categoryId,
  selectedId,
  selectedSubclassId,
}: {
  categoryId: string;
  selectedId: string | undefined;
  selectedSubclassId: string | undefined;
}) {
  const category = getCategory(categoryId)!;
  const categoryNavRef = useRef<HTMLElement>(null);
  const firearms = useFirearmsVisible();
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const nav = categoryNavRef.current;
    const chip = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && chip) centerInside(nav, chip, 'x');
  }, [categoryId]);
  const filters = category.filters ?? NO_FILTERS;
  const { params, update } = useUrlSearchState();
  const urlQuery = params.get('q') ?? '';
  const [query, setQuery] = useState(urlQuery);
  const queryRef = useRef(urlQuery);
  const queryUpdateTimerRef = useRef<number | null>(null);
  const updateRef = useRef(update);
  const [retryKey, setRetryKey] = useState(0);
  const [noteEditing, setNoteEditing] = useState<string | null>(null);
  updateRef.current = update;

  useEffect(() => {
    return () => {
      if (queryUpdateTimerRef.current !== null) {
        window.clearTimeout(queryUpdateTimerRef.current);
      }
    };
  }, []);

  const clearQueryUpdate = () => {
    if (queryUpdateTimerRef.current === null) return;
    window.clearTimeout(queryUpdateTimerRef.current);
    queryUpdateTimerRef.current = null;
  };

  const scheduleQueryUpdate = (value: string) => {
    clearQueryUpdate();
    queryUpdateTimerRef.current = window.setTimeout(() => {
      queryUpdateTimerRef.current = null;
      updateRef.current({ q: value || null, page: null }, true);
    }, 0);
  };

  const currentSearch = () => {
    const search = new URLSearchParams(params);
    const allowed = new Set([
      'q',
      'sort',
      'order',
      'includeAny',
      'view',
      'page',
      'searchIn',
      'library',
      'homebrewLibrary',
      ...filters.map((filter) => filter.id),
    ]);
    for (const key of new Set(search.keys())) {
      if (!allowed.has(key)) search.delete(key);
    }
    if (queryRef.current) {
      search.set('q', queryRef.current);
    } else {
      search.delete('q');
    }
    return search;
  };
  const requestedSort = params.get('sort');
  const requestedSubclassIds = selectedSubclassId
    ? [selectedSubclassId]
    : params.getAll('subclass');
  const requestedSubclassId = requestedSubclassIds[0];
  const sortOptions = category.sorts ?? filters;
  const sortFields = new Set(['name', ...sortOptions.map((filter) => filter.id)]);
  const defaultSort =
    categoryId === 'spells' && sortFields.has('level') ? 'level' : 'name';
  const sortField = sortFields.has(requestedSort ?? '') ? requestedSort! : defaultSort;
  const sortDir: SortDir = params.get('order') === 'desc' ? 'desc' : 'asc';
  const selectedFilters = useMemo(
    () =>
      Object.fromEntries(
        filters.map((filter) => [
          filter.id,
          [
            ...new Set(
              params
                .getAll(filter.id)
                .filter(Boolean)
                .map((value) => normalizeFilterValue(filter, value)),
            ),
          ],
        ]),
      ),
    [filters, params],
  );
  const includeAny = useMemo(
    () =>
      Object.fromEntries(
        filters
          .filter((filter) => filter.includeAny)
          .map((filter) => [
            filter.id,
            params.get('includeAny') === '1' &&
              (selectedFilters[filter.id]?.length ?? 0) > 0,
          ]),
      ),
    [filters, params, selectedFilters],
  );
  const { pathname } = useLocation();
  const snapshot = useMemo(
    () =>
      readMonsterSnapshot(
        document.getElementById('fumble-monster-snapshot')?.textContent,
        pathname,
      ),
    [pathname],
  );
  const [browseBestiary, setBrowseBestiary] = useState(false);
  const searchContent = params.get('searchIn') === 'content';
  const result = useCategoryItems(
    snapshot && !browseBestiary ? undefined : category,
    true,
    selectedId,
    requestedSubclassIds,
    retryKey,
    searchContent ? 'full' : 'index',
  );
  const entrySnapshot =
    !browseBestiary || result.status !== 'ready' ? snapshot : undefined;
  const items = useMemo(
    () => (entrySnapshot ? [entrySnapshot.item] : result.items),
    [entrySnapshot, result.items],
  );
  const status = entrySnapshot ? 'ready' : result.status;
  const { baseItems, overlay } = result;
  const selected = selectedId ? items.find((item) => item.id === selectedId) : undefined;
  const favorites = useFavoriteIds(categoryId);
  const comparison = useMemo(
    () =>
      selected && isCompareCategory(categoryId)
        ? comparePairFor(items as unknown as ComparableItem[], selected.id)
        : null,
    [selected, categoryId, items],
  );
  const bookmarkTarget = selected
    ? { category: categoryId, id: selected.id, name: selected.name }
    : null;
  const prerendered = hasPrerenderedPage(pathname);

  useEffect(() => {
    if (status === 'error' && prerendered) {
      showPrerenderedRetry();
    } else if (status !== 'loading') {
      revealApp();
    }
  }, [prerendered, status]);

  const openLightbox = useLightbox((s) => s.open);
  const navigate = useNavigate();
  const { t, locale } = useT();

  const toggleFilter = (filterId: string, value: string) => {
    const current = selectedFilters[filterId] ?? [];
    update({
      page: null,
      [filterId]: current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    });
  };

  const setFilter = (filterId: string, values: string[]) => {
    update({ [filterId]: values.length > 0 ? values : null, page: null });
  };

  const toggleIncludeAny = (filterId: string) => {
    if (
      !filters.find((filter) => filter.id === filterId)?.includeAny ||
      (selectedFilters[filterId]?.length ?? 0) === 0
    )
      return;
    update({ includeAny: includeAny[filterId] ? null : '1', page: null });
  };

  const contentFilter = useContentFilter();
  const fumbleVisible = useFumbleVisible();
  const visibleItems = useMemo(
    () =>
      applyContentMode(
        items,
        contentFilter,
        (id) => fumbleVisible(id) || id === selected?.id,
        (id) => id === selected?.id,
      ),
    [items, contentFilter, selected, fumbleVisible],
  );
  const repeated = useMemo(() => sharedNames(visibleItems), [visibleItems]);
  const normalizedNames = useMemo(
    () =>
      new Map(
        visibleItems.map(
          (item) =>
            [
              item,
              [
                normalizeSearchText(item.name),
                item.englishName ? normalizeSearchText(item.englishName) : '',
              ],
            ] as const,
        ),
      ),
    [visibleItems],
  );

  const queryItems = useMemo(() => {
    const term = normalizeSearchText(query.trim());
    return visibleItems.filter((item) => {
      const [name, englishName] = normalizedNames.get(item)!;
      if (
        term &&
        !includesTerm(name, term) &&
        !includesTerm(englishName, term) &&
        !(searchContent && catalogSearchText(item).includes(term))
      )
        return false;
      return true;
    });
  }, [visibleItems, normalizedNames, query, searchContent]);
  const suggestions = useMemo(
    () =>
      queryItems.length > 0
        ? []
        : similarNames(
            query,
            visibleItems.flatMap((item) => {
              const names = normalizedNames.get(item)!;
              return [
                { name: item.name, text: names[0]! },
                ...(names[1] ? [{ name: item.englishName!, text: names[1] }] : []),
              ];
            }),
          ),
    [queryItems, query, visibleItems, normalizedNames],
  );
  const search = (value: string) => {
    clearQueryUpdate();
    queryRef.current = value;
    setQuery(value);
    update({ q: value || null, page: null }, true);
  };
  const clearSearch = () => {
    clearQueryUpdate();
    queryRef.current = '';
    setQuery('');
    update(
      Object.fromEntries([
        ['q', null],
        ['page', null],
        ['includeAny', null],
        ...filters.map((filter) => [filter.id, null]),
      ]),
    );
  };
  const filtered = useMemo(
    () =>
      queryItems.filter((item) =>
        matchesFilters(item, filters, selectedFilters, includeAny),
      ),
    [queryItems, filters, selectedFilters, includeAny],
  );

  const sorted = useMemo(() => {
    if (sortField === 'name' && sortDir === 'asc') return filtered;
    return [...filtered].sort((a, b) =>
      compareItems(a, b, sortField, sortDir, sortOptions, t, locale),
    );
  }, [filtered, sortField, sortDir, sortOptions, t, locale]);

  const listResetKey = [
    query,
    sortField,
    sortDir,
    contentFilter.mode,
    contentFilter.profile?.id ?? '',
    contentFilter.profile?.updatedAt ?? 0,
    ...filters.flatMap((filter) => [filter.id, ...(selectedFilters[filter.id] ?? [])]),
    ...filters.flatMap((filter) =>
      filter.includeAny ? [filter.id, String(includeAny[filter.id] ?? false)] : [],
    ),
  ].join('|');
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  useEffect(() => {
    setVisibleCount(LIST_PAGE_SIZE);
  }, [listResetKey]);
  const selectedIndex = selectedId
    ? sorted.findIndex((item) => item.id === selectedId)
    : -1;
  const browseAll = params.get('view') === 'all';
  const fullCatalog = browseAll && !selectedId;
  const listCollapsed = useSidebarStore((state) => state.listCollapsed);
  const toggleList = useSidebarStore((state) => state.toggleList);
  const listHidden = listCollapsed && Boolean(selectedId);
  const requestedPage = Number(params.get('page') ?? '1');
  const pageCount = Math.max(1, Math.ceil(sorted.length / 50));
  const pageNumber =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, pageCount)
      : 1;
  const shownPage = useRef(pageNumber);
  useEffect(() => {
    if (shownPage.current === pageNumber) return;
    shownPage.current = pageNumber;
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [pageNumber]);
  const listRestored = useRef(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (listRestored.current || status !== 'ready' || !list) return;
    listRestored.current = true;
    list.scrollTop = LIST_SCROLL.get(categoryId) ?? 0;
    const current = list.querySelector<HTMLElement>('[aria-current="page"]');
    if (current) centerInside(list, current, 'y');
  }, [status, categoryId]);
  const listItems = browseAll
    ? sorted.slice((pageNumber - 1) * 50, pageNumber * 50)
    : sorted.slice(0, Math.max(visibleCount, selectedIndex + 1));
  const remainingCount = sorted.length - listItems.length;

  const categoryTitle = categoryLabel(category, t);
  const homebrew = useHomebrewStore((state) => state.entries);
  const localSubclasses =
    categoryId === 'classes' && selected ? homebrewSubclassesFor(homebrew, selected) : [];
  const selectedSubclass =
    categoryId === 'classes' && selected && requestedSubclassId
      ? findSubclassByRouteKey(
          [...((selected as Partial<ClassEntry>).subclasses ?? []), ...localSubclasses],
          requestedSubclassId,
        )
      : undefined;
  const hasVisibleSubclassParent =
    selected?.hidden && selectedSubclass
      ? items.some((candidate) => {
          if (candidate.hidden || candidate.id === selected.id) return false;
          const subclasses = (candidate as Partial<ClassEntry>).subclasses ?? [];
          return subclasses.some(
            (candidateSubclass) =>
              subclassRouteKey(candidateSubclass) === subclassRouteKey(selectedSubclass),
          );
        })
      : false;
  const seo = selected
    ? getCompendiumEntrySeo({
        categoryId,
        categoryLabel: categoryTitle,
        item: selected,
        locale,
        sourceLabel: sourceName(selected.source, locale),
        ...(selectedSubclass
          ? { displayName: `${selected.name}: ${selectedSubclass.name}` }
          : {}),
      })
    : getCompendiumCategorySeo(categoryId, categoryTitle, locale);

  const routeNotFound =
    status === 'ready' &&
    Boolean(selectedId) &&
    (!selected || Boolean(selectedSubclassId && !selectedSubclass));
  const baseItem = baseItems?.find((item) => item.id === selectedId);
  const printing =
    selected &&
    (isFumbleHomebrew(selected)
      ? OWN_CONTENT_SEO
      : compendiumPrintingSeo(baseItem ?? selected, baseItems ?? items, categoryId));
  const hasTranslation = locale !== 'pl' || !baseItem || Boolean(overlay?.[baseItem.id]);
  const privateEntry = selected && isHomebrew(selected) && !isFumbleHomebrew(selected);
  const artwork = (source: string, render: (url: string) => ReactNode) =>
    privateEntry ? (
      <HomebrewArtwork key={source} src={source}>
        {render}
      </HomebrewArtwork>
    ) : (
      render(imageUrl(source))
    );
  const privateSubclass = Boolean(
    selectedSubclass && localSubclasses.includes(selectedSubclass),
  );
  const indexable =
    status === 'ready'
      ? !routeNotFound &&
        hasTranslation &&
        (!selected ||
          (!privateEntry &&
            !privateSubclass &&
            Boolean(printing?.indexable) &&
            (!selectedSubclass ||
              isCompendiumSubclassIndexable(
                selected,
                Boolean(hasVisibleSubclassParent),
                subclassRouteKey(selectedSubclass),
              ))))
      : prerendered
        ? 'pending'
        : false;
  const canonicalId =
    !privateEntry && !selectedSubclass && hasTranslation
      ? printing?.canonicalId
      : undefined;

  useSeo(
    routeNotFound ? t('notFound.title') : seo.title,
    routeNotFound ? t('notFound.message') : seo.description,
    entrySnapshot?.indexable ?? indexable,
    entrySnapshot?.locales,
    entrySnapshot?.canonicalPath ??
      (canonicalId && (locale !== 'pl' || overlay?.[canonicalId])
        ? `/compendium/${categoryId}/${canonicalId}`
        : undefined),
  );

  if (routeNotFound) return <NotFoundPage />;

  const legacyFumbleSubclass =
    selected && isFumbleHomebrew(selected) && selected.isSubclass ? selected : undefined;
  const legacyParentClassId = legacyFumbleSubclass
    ? fumbleParentClassId(legacyFumbleSubclass)
    : undefined;

  if (legacyFumbleSubclass && legacyParentClassId) {
    return (
      <Navigate
        to={{
          pathname: `/compendium/classes/${legacyParentClassId}/${legacyFumbleSubclass.id}`,
        }}
        replace
      />
    );
  }

  const pickRandom = () => {
    if (filtered.length === 0) return;
    clearQueryUpdate();
    const pick = filtered[Math.floor(Math.random() * filtered.length)]!;
    navigate({
      pathname: `/compendium/${categoryId}/${pick.id}`,
      search: currentSearch().toString(),
    });
  };

  const listToggle = (className: string) => (
    <div className={`hidden lg:block print:hidden ${className}`}>
      <Button size="sm" aria-pressed={listCollapsed} onClick={toggleList}>
        {listCollapsed ? (
          <PanelLeftOpen size={16} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={16} aria-hidden="true" />
        )}
        {t(listCollapsed ? 'compendium.showList' : 'compendium.hideList')}
      </Button>
    </div>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-ink-700 px-4 py-3">
        {selected ? (
          <p className="page-title">{categoryTitle}</p>
        ) : (
          <h1 className="page-title">{categoryTitle}</h1>
        )}
        <ContentStatus />
        <nav
          ref={categoryNavRef}
          className="mt-3 flex gap-2 overflow-x-auto p-1 md:flex-wrap print:hidden"
          aria-label={t('compendium.categoriesNav')}
        >
          {categories
            .filter((cat) => firearms || cat.id !== 'firearms' || cat.id === categoryId)
            .map((cat) => (
              <Link
                key={cat.id}
                to={`/compendium/${cat.id}`}
                className={toggleChipClass(
                  cat.id === categoryId,
                  showAll || cat.id === categoryId || MAIN_CATEGORIES.has(cat.id)
                    ? 'shrink-0 whitespace-nowrap'
                    : 'shrink-0 whitespace-nowrap md:hidden',
                )}
                aria-current={cat.id === categoryId ? 'page' : undefined}
              >
                {categoryLabel(cat, t)}
              </Link>
            ))}
          <Button
            size="sm"
            variant="ghost"
            className="hidden shrink-0 md:inline-flex"
            aria-expanded={showAll}
            onClick={() => setShowAll((value) => !value)}
          >
            {t(showAll ? 'compendium.fewerCategories' : 'compendium.moreCategories')}
          </Button>
        </nav>
        {!selectedId && (
          <Link
            to={{
              pathname: `/compendium/${categoryId}`,
              search: (() => {
                const next = currentSearch();
                next.delete('page');
                if (browseAll) next.delete('view');
                else next.set('view', 'all');
                return next.toString();
              })(),
            }}
            className="document-link text-sm"
          >
            {t(browseAll ? 'compendium.catalog.compactView' : 'compendium.browseAll')}
          </Link>
        )}
        {params.has('library') && (
          <Link
            to={{ pathname: '/fumble-homebrew', search: params.get('library') ?? '' }}
            className="mt-2 block text-sm text-arcane-300 underline"
          >
            {t('compendium.catalog.returnLibrary')}
          </Link>
        )}
        {params.has('homebrewLibrary') && (
          <Link
            to={{ pathname: '/homebrew', search: params.get('homebrewLibrary') ?? '' }}
            className="back-link mt-2"
          >
            {t('homebrew.returnPersonal')}
          </Link>
        )}
      </div>

      <div className="flex min-h-0 flex-1">
        <section
          className={[
            fullCatalog
              ? 'flex min-h-0 w-full flex-col'
              : 'flex min-h-0 w-full flex-col border-r border-ink-700 lg:sticky lg:top-0 lg:h-dvh lg:w-80 lg:self-start xl:w-96',
            listHidden ? 'hidden' : selectedId ? 'hidden lg:flex print:hidden' : 'flex',
          ].join(' ')}
        >
          <div className="border-b border-ink-700 p-3">
            <SearchField
              value={query}
              onFocus={() => {
                if (entrySnapshot) setBrowseBestiary(true);
              }}
              onChange={(event) => {
                const value = event.target.value;
                queryRef.current = value;
                setQuery(value);
                scheduleQueryUpdate(value);
              }}
              onClear={() => {
                queryRef.current = '';
                setQuery('');
                scheduleQueryUpdate('');
              }}
              placeholder={t('compendium.searchPlaceholder', {
                category: categoryLabel(category, t).toLowerCase(),
              })}
              label={t('compendium.searchLabel', {
                category: categoryLabel(category, t),
              })}
              clearLabel={t('common.clearSearch')}
            />
            <label className="mt-2 flex min-h-10 items-center gap-2 text-xs text-ink-300">
              <input
                type="checkbox"
                className="accent-arcane-500"
                checked={searchContent}
                onChange={(event) =>
                  update({
                    searchIn: event.target.checked ? 'content' : null,
                    page: null,
                  })
                }
              />
              {t('compendium.catalog.searchContent')}
            </label>
          </div>

          {entrySnapshot && (
            <div className="space-y-2 p-3">
              {browseBestiary && result.status === 'loading' && (
                <p role="status">{t('common.loading')}</p>
              )}
              {result.status === 'error' && (
                <p role="alert">{t('compendium.failedToLoad')}</p>
              )}
              {(!browseBestiary || result.status === 'error') && (
                <button
                  type="button"
                  className="text-sm text-arcane-300 underline"
                  onClick={() => {
                    setBrowseBestiary(true);
                    setRetryKey((value) => value + 1);
                  }}
                >
                  {t(result.status === 'error' ? 'common.retry' : 'compendium.browseAll')}
                </button>
              )}
            </div>
          )}
          {filters.length > 0 && status === 'ready' && !entrySnapshot && (
            <FilterBar
              filters={filters}
              items={visibleItems}
              queryItems={queryItems}
              sortOptions={sortOptions}
              selected={selectedFilters}
              includeAny={includeAny}
              onToggle={toggleFilter}
              onSetFilter={setFilter}
              onToggleIncludeAny={toggleIncludeAny}
              onClear={() =>
                update({
                  ...Object.fromEntries(filters.map((filter) => [filter.id, null])),
                  includeAny: null,
                  page: null,
                })
              }
              onRandom={pickRandom}
              sortField={sortField}
              sortDir={sortDir}
              onSortField={(value) =>
                update({ sort: value === defaultSort ? null : value, page: null })
              }
              onToggleSortDir={() =>
                update({ order: sortDir === 'asc' ? 'desc' : null, page: null })
              }
            />
          )}

          {status === 'ready' && (
            <p
              role="status"
              aria-atomic="true"
              className="px-3 py-2 text-xs text-ink-400"
            >
              {t('compendium.catalog.resultCount', { count: sorted.length })}
              {browseAll &&
                `, ${t('compendium.catalog.page', { page: pageNumber, total: pageCount })}`}
            </p>
          )}
          <ul
            ref={listRef}
            onScroll={(event) =>
              LIST_SCROLL.set(categoryId, event.currentTarget.scrollTop)
            }
            className={
              fullCatalog
                ? 'relative grid min-h-0 grid-cols-1 gap-2 overflow-y-auto p-3 md:grid-cols-2 xl:grid-cols-3'
                : 'relative min-h-0 flex-1 overflow-y-auto'
            }
            data-category={categoryId}
          >
            {status === 'loading' && (
              <li className="p-4 text-sm text-ink-400">{t('common.loading')}</li>
            )}
            {status === 'error' && (
              <li className="flex items-center justify-between gap-3 p-4 text-sm text-red-400">
                <span>{t('compendium.failedToLoad')}</span>
                <Button
                  type="button"
                  onClick={() => setRetryKey((value) => value + 1)}
                  variant="danger"
                  size="sm"
                  className="shrink-0"
                >
                  {t('common.retry')}
                </Button>
              </li>
            )}
            {!entrySnapshot && status === 'ready' && sorted.length === 0 && (
              <li className="flex flex-col items-start gap-3 p-4 text-sm text-ink-400">
                <p>{t('compendium.noMatches')}</p>
                {suggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{t('compendium.didYouMean')}</span>
                    {suggestions.map((name) => (
                      <Button key={name} size="sm" onClick={() => search(name)}>
                        {name}
                      </Button>
                    ))}
                  </div>
                )}
                {(query ||
                  Object.values(selectedFilters).some((list) => list.length)) && (
                  <Button size="sm" onClick={clearSearch}>
                    <RotateCcw size={16} aria-hidden="true" />{' '}
                    {t('compendium.clearSearchAndFilters')}
                  </Button>
                )}
                {categoryId === 'firearms' &&
                  !items.some(
                    (item) => isFumbleHomebrew(item) && fumbleVisible(item.id),
                  ) && (
                    <>
                      <p>{t('compendium.catalog.homebrewDisabled')}</p>
                      <Link to="/campaigns" className="text-arcane-300 underline">
                        {t('campaigns.manage')}
                      </Link>
                    </>
                  )}
              </li>
            )}
            {listItems.map((item) => (
              <li key={item.id}>
                <Link
                  to={`/compendium/${categoryId}/${item.id}`}
                  onClick={(event) => {
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    clearQueryUpdate();
                    navigate({
                      pathname: `/compendium/${categoryId}/${item.id}`,
                      search: currentSearch().toString(),
                    });
                  }}
                  className={
                    fullCatalog
                      ? 'catalog-card h-full'
                      : 'selection-row rounded-none border-b border-ink-800'
                  }
                  aria-current={item.id === selectedId ? 'page' : undefined}
                >
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium text-ink-50">{item.name}</span>
                    {repeated.has(item.name) &&
                      !isHomebrew(item) &&
                      !isFumbleHomebrew(item) && (
                        <span className="badge">{sourceAbbrev(item.source)}</span>
                      )}
                    <OriginalName name={item.englishName} className="text-xs" />
                    {isHomebrew(item) && (
                      <span className="badge border-ember-500/50 text-ember-400">
                        {t('compendium.homebrewBadge')}
                      </span>
                    )}
                    {isFumbleHomebrew(item) && <FumbleBadge compact />}
                    {favorites.has(item.id) && (
                      <Star
                        size={14}
                        className="self-center fill-current text-amber-300"
                        aria-label={t('bookmarks.favorited')}
                        role="img"
                      />
                    )}
                    {(isUaSource(item.source) || item.ua) && (
                      <span className="badge border-arcane-500/50 text-arcane-300">
                        {t('compendium.uaBadge')}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-ink-400">
                    {isHomebrew(item) && item._manual
                      ? item.subtitle
                      : isFumbleHomebrew(item)
                        ? item.subtitle
                        : category.subtitle(item, t, locale)}
                  </span>
                </Link>
              </li>
            ))}
            {status === 'ready' && !browseAll && remainingCount > 0 && (
              <li className="p-3">
                <Button
                  type="button"
                  onClick={() => setVisibleCount((value) => value + LIST_PAGE_SIZE)}
                  variant="secondary"
                  className="w-full"
                >
                  {t('compendium.loadMore', {
                    count: Math.min(LIST_PAGE_SIZE, remainingCount),
                  })}
                </Button>
              </li>
            )}
          </ul>
          {browseAll && pageCount > 1 && (
            <nav
              aria-label={t('compendium.catalog.pagination')}
              className="flex flex-wrap items-center justify-center gap-2 border-t border-ink-700 p-3"
            >
              <Button
                disabled={pageNumber === 1}
                onClick={() =>
                  update({ page: pageNumber === 2 ? null : String(pageNumber - 1) })
                }
              >
                {t('compendium.browsePrevious')}
              </Button>
              <span className="text-sm text-ink-300">
                {t('compendium.catalog.page', { page: pageNumber, total: pageCount })}
              </span>
              <Button
                disabled={pageNumber === pageCount}
                onClick={() => update({ page: String(pageNumber + 1) })}
              >
                {t('compendium.browseNext')}
              </Button>
            </nav>
          )}
        </section>

        <section
          className={[
            'min-w-0 flex-1 p-5',
            fullCatalog ? 'hidden' : selectedId ? 'block' : 'hidden lg:block',
          ].join(' ')}
        >
          <Link
            to={{
              pathname: `/compendium/${categoryId}`,
              search: currentSearch().toString(),
            }}
            className={browseAll ? 'back-link mb-4' : 'back-link lg:hidden'}
          >
            <ArrowLeft size={16} aria-hidden="true" /> {t('compendium.back')}
          </Link>
          {selected && isPartial(selected) && listToggle('mb-3')}

          {selected && !isPartial(selected) ? (
            <PrivateArtwork.Provider value={Boolean(privateEntry)}>
              <DetailPresentation
                value={{
                  badge: (
                    <>
                      {isHomebrew(selected) && !selected._manual && (
                        <span className="badge border-ember-500/50 text-ember-400">
                          {t('compendium.homebrewLabel')}
                        </span>
                      )}
                      {(isUaSource(selected.source) || selected.ua) && (
                        <span className="badge border-arcane-500/50 text-arcane-300">
                          {t('compendium.uaLabel')}
                        </span>
                      )}
                    </>
                  ),
                  artwork: selected.image && (
                    <div className="relative mb-4 inline-block max-w-full">
                      {artwork(selected.image, (url) => (
                        <a
                          href={url}
                          className="artwork-trigger"
                          aria-label={selected.name}
                          onClick={(event) => {
                            event.preventDefault();
                            openLightbox(url, selected.name);
                          }}
                        >
                          <img
                            src={url}
                            referrerPolicy={privateEntry ? 'no-referrer' : undefined}
                            alt={selected.name}
                            width={PRIMARY_IMAGE_WIDTH}
                            height={PRIMARY_IMAGE_HEIGHT}
                            loading="eager"
                            fetchPriority="high"
                            decoding="async"

                            onError={(e) => {
                              e.currentTarget.parentElement!.parentElement!.style.display =
                                'none';
                            }}
                            className="h-auto w-auto max-h-80 max-w-full cursor-zoom-in rounded-lg border border-ink-700 object-contain"
                          />
                        </a>
                      ))}
                      {selected.token &&
                        selected.token !== selected.image &&
                        artwork(selected.token, (url) => (
                          <a
                            href={url}
                            className="artwork-trigger"
                            aria-label={`${selected.name} ${t('compendium.token')}`}
                            onClick={(event) => {
                              event.preventDefault();
                              openLightbox(url, `${selected.name} (token)`);
                            }}
                          >
                            <img
                              src={url}
                              referrerPolicy={privateEntry ? 'no-referrer' : undefined}
                              alt={`${selected.name} ${t('compendium.token')}`}
                              title={t('compendium.token')}
                              loading="lazy"

                              onError={(e) => {
                                e.currentTarget.parentElement!.style.display = 'none';
                              }}
                              className="absolute -bottom-3 -right-3 h-16 w-16 cursor-zoom-in rounded-full border-2 border-ink-900 bg-ink-950 object-cover shadow-lg"
                            />
                          </a>
                        ))}
                    </div>
                  ),
                }}
              >
                <div className="action-row mb-4 justify-end">
                  {listToggle('mr-auto')}
                  <Link
                    to={`/print/${categoryId}/${selected.id}${selectedSubclassId ? `/${selectedSubclassId}` : ''}`}
                    className={buttonClass({ size: 'sm' })}
                    aria-label={t('compendium.printEntry')}
                    title={t('compendium.printEntry')}
                  >
                    <Printer size={16} aria-hidden="true" />
                    <span className="hidden sm:inline">{t('compendium.printEntry')}</span>
                  </Link>
                  {categoryId === 'spells' && (
                    <Link
                      to={{ pathname: '/spell-cards', search: `spells=${selected.id}` }}
                      className={buttonClass({ size: 'sm' })}
                      aria-label={t('compendium.spellCard')}
                      title={t('compendium.spellCard')}
                    >
                      <SquareStack size={16} aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t('compendium.spellCard')}
                      </span>
                    </Link>
                  )}
                  {categoryId === 'bestiary' && (
                    <Link
                      to={{
                        pathname: '/dm/monster-cards',
                        search: `monsters=${selected.id}`,
                      }}
                      className={buttonClass({ size: 'sm' })}
                      aria-label={t('compendium.monsterCard')}
                      title={t('compendium.monsterCard')}
                    >
                      <IdCard size={16} aria-hidden="true" />
                      <span className="hidden sm:inline">
                        {t('compendium.monsterCard')}
                      </span>
                    </Link>
                  )}
                  {comparison && (
                    <Link
                      to={`/compare/${categoryId}/${comparison.modern.id}`}
                      className={buttonClass({ size: 'sm' })}
                      aria-label={t('compare.action')}
                      title={t('compare.action')}
                    >
                      <GitCompare size={16} aria-hidden="true" />
                      <span className="hidden sm:inline">{t('compare.action')}</span>
                    </Link>
                  )}
                  <CampaignBlockButton entry={selected} category={category.id} />
                  <span className="flex gap-2">
                    <FavoriteButton target={bookmarkTarget!} />
                    <NoteButton
                      target={bookmarkTarget!}
                      onOpen={() => setNoteEditing(selected.id)}
                    />
                  </span>
                </div>
                <EntryNote
                  key={selected.id}
                  target={bookmarkTarget!}
                  editing={noteEditing === selected.id}
                  onEditingChange={(editing) =>
                    setNoteEditing(editing ? selected.id : null)
                  }
                />
                <DetailContents key={`${selected.id}-contents`}>
                  {isFumbleHomebrew(selected) ? (
                    <FumbleDetail item={selected} />
                  ) : isHomebrew(selected) && selected._manual ? (
                    <HomebrewDetail item={selected} />
                  ) : (
                    <EntryLanguage.Provider value={ownTextLanguage(selected)}>
                      {category.renderDetail(selected)}
                    </EntryLanguage.Provider>
                  )}
                </DetailContents>

                {categoryId === 'bestiary' && !isHomebrew(selected) && (
                  <div className="action-row mt-4">
                    <BestiaryInitiativeAction
                      key={selected.id}
                      monster={selected as MonsterEntry}
                      onAdded={() => navigate('/dm/initiative')}
                    />
                    <Link
                      to={{
                        pathname: '/dm/encounter',
                        search: new URLSearchParams({ monster: selected.id }).toString(),
                      }}
                      className={buttonClass({ size: 'sm' })}
                    >
                      <Swords size={16} aria-hidden="true" />{' '}
                      {t('encounter.openForMonster')}
                    </Link>
                    <Link
                      to={{
                        pathname: '/dm/monster-builder',
                        search: new URLSearchParams({ from: selected.id }).toString(),
                      }}
                      className={buttonClass({ size: 'sm' })}
                    >
                      <Wand2 size={16} aria-hidden="true" />{' '}
                      {t('compendium.useInBuilder')}
                    </Link>
                  </div>
                )}

                {categoryId === 'bestiary' &&
                  isHomebrew(selected) &&
                  !selected._manual && (
                    <div className="action-row mt-4">
                      <Link
                        to={{
                          pathname: '/dm/monster-builder',
                          search: new URLSearchParams({ from: selected.id }).toString(),
                        }}
                        className={buttonClass({ size: 'sm' })}
                      >
                        <Pencil size={16} aria-hidden="true" />{' '}
                        {t('compendium.editInBuilder')}
                      </Link>
                    </div>
                  )}

                {selected.lore && selected.lore.length > 0 && (
                  <section className="mt-6 flex flex-col gap-3 border-t border-ink-800 pt-4">
                    <h2 className="font-display text-lg font-bold text-ember-400">
                      {t('compendium.lore')}
                    </h2>
                    <div className="flex flex-col gap-3">
                      <EntryRenderer entries={selected.lore} headingLevel={3} />
                    </div>
                  </section>
                )}

                {selected.gallery &&
                  selected.gallery.filter((g) => g.path !== selected.image).length >
                    0 && (
                    <section className="mt-6 flex flex-col gap-3 border-t border-ink-800 pt-4">
                      <h3 className="font-display text-lg font-bold text-ember-400">
                        {t('compendium.gallery')}
                      </h3>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {selected.gallery
                          .filter((g) => g.path !== selected.image)
                          .map((img) => {
                            const title = img.title
                              ? localizePlainText(stripMarkup(img.title), locale)
                              : selected.name;
                            return (
                              <figure key={img.path} className="flex flex-col gap-1">
                                {artwork(img.path, (url) => (
                                  <a
                                    href={url}
                                    className="artwork-trigger"
                                    aria-label={title}
                                    onClick={(event) => {
                                      event.preventDefault();
                                      openLightbox(url, title);
                                    }}
                                  >
                                    <img
                                      src={url}
                                      referrerPolicy={
                                        privateEntry ? 'no-referrer' : undefined
                                      }
                                      alt={title}
                                      loading="lazy"

                                      onError={(e) => {
                                        e.currentTarget.closest('figure')!.style.display =
                                          'none';
                                      }}
                                      className="h-auto cursor-zoom-in rounded-lg border border-ink-700 object-contain"
                                    />
                                  </a>
                                ))}
                                {(img.title || img.credit) && (
                                  <figcaption className="text-xs text-ink-400">
                                    {img.title && parseMarkup(img.title, locale)}
                                    {img.credit && (
                                      <span className="italic"> - {img.credit}</span>
                                    )}
                                  </figcaption>
                                )}
                              </figure>
                            );
                          })}
                      </div>
                    </section>
                  )}

                {ADD_TO_CHARACTER.has(categoryId) && (
                  <div className="action-row mt-6 border-t border-ink-800 pt-4 empty:hidden">
                    {categoryId === 'spells' && (
                      <AddToSpellbook
                        key={`spellbook-${selected.id}`}
                        spell={selected as SpellEntry}
                      />
                    )}
                    <AddToCharacter
                      key={`character-${selected.id}`}
                      kind={categoryId as CompendiumKind}
                      entry={selected as Parameters<typeof AddToCharacter>[0]['entry']}
                    />
                  </div>
                )}

                <div className="mt-6 border-t border-ink-800 pt-3 text-sm">
                  <p className="text-ink-400">
                    {t('compendium.source')}{' '}
                    {hasBook(selected.source.toLowerCase()) ? (
                      <Link
                        to={{
                          pathname: `/books/${selected.source.toLowerCase()}`,
                          hash: bookAnchorHash(
                            selected.page,
                            selected.englishName ?? selected.name,
                          ),
                        }}
                        className="text-arcane-300 hover:text-arcane-500"
                      >
                        {sourceName(selected.source, locale)}
                        {selected.page
                          ? `, ${t('seo.sourcePage', { page: selected.page })}`
                          : ''}
                      </Link>
                    ) : (
                      <span className="text-ink-200">
                        {sourceName(selected.source, locale)}
                        {selected.page
                          ? `, ${t('seo.sourcePage', { page: selected.page })}`
                          : ''}
                      </span>
                    )}
                    {!isHomebrew(selected) && (
                      <>
                        {' - '}
                        <Link to="/legal/licenses" className="text-arcane-300 underline">
                          {t('legal.licenses.title')}
                        </Link>
                      </>
                    )}
                  </p>
                  {selected.otherVersions && selected.otherVersions.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-ink-400">
                        {t('compendium.otherPrintings')}
                      </span>
                      {selected.otherVersions.map((version) => (
                        <Link
                          key={version.id}
                          to={`/compendium/${categoryId}/${version.id}`}
                          className="rounded-full bg-ink-800 px-2.5 py-0.5 text-xs text-arcane-300 hover:bg-ink-700"
                        >
                          {sourceName(version.source, locale)}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </DetailPresentation>
            </PrivateArtwork.Provider>
          ) : selectedId &&
            (status === 'loading' || (selected && result.detailStatus !== 'error')) ? (
            <div
              className="min-h-80 animate-pulse rounded-lg border border-ink-800 bg-ink-900/50 p-5"
              aria-busy="true"
            >
              <p className="text-ink-400">{t('common.loading')}</p>
            </div>
          ) : selectedId && (status === 'error' || selected) ? (
            <div className="flex flex-wrap items-center gap-3 text-red-400" role="alert">
              <span>{t('compendium.failedToLoad')}</span>
              <Button
                type="button"
                onClick={() => setRetryKey((value) => value + 1)}
                variant="danger"
                size="sm"
              >
                {t('common.retry')}
              </Button>
            </div>
          ) : (
            <p className="text-ink-400">{t('compendium.selectPrompt')}</p>
          )}
        </section>
      </div>
    </div>
  );
}
