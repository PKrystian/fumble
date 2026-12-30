import { useEffect, useMemo, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { normalizeSearchText } from '@/data/compendium/searchText';
import { getCategory } from '@/features/compendium/categories';
import { loadReferenceNames } from '@/features/compendium/referenceHint';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, SearchField, ToggleChip } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import type { Locale } from '@/i18n/locales';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { bookmarkKey, type Bookmark, type Bookmarks } from './model';
import { useBookmarkStore } from './store';

const VIEWS = ['all', 'favorites', 'notes'] as const;
type View = (typeof VIEWS)[number];

function useLocalizedBookmarks(bookmarks: Bookmarks, locale: Locale): Bookmark[] {
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  const categories = [...new Set(Object.values(bookmarks).map((item) => item.category))]
    .sort()
    .join(' ');
  useEffect(() => {
    let cancelled = false;
    const ids = categories.split(' ').filter((id) => getCategory(id));
    void Promise.all(
      ids.map(async (id) => {
        const found = await loadReferenceNames(id, locale).catch(
          () => new Map<string, string>(),
        );
        return [...found].map(([key, name]) => [bookmarkKey(id, key), name] as const);
      }),
    ).then((lists) => {
      if (!cancelled) setNames(new Map(lists.flat()));
    });
    return () => {
      cancelled = true;
    };
  }, [categories, locale]);
  return useMemo(
    () =>
      Object.values(bookmarks).map((item) => ({
        ...item,
        name: names.get(bookmarkKey(item.category, item.id)) ?? item.name,
      })),
    [bookmarks, names],
  );
}

export function FavoritesPage() {
  const { t, locale } = useT();
  useSeo(t('bookmarks.title'), t('bookmarks.description'), false);
  const bookmarks = useLocalizedBookmarks(
    useBookmarkStore((state) => state.bookmarks),
    locale,
  );
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>('all');
  const [message, setMessage] = useState('');

  const groups = useMemo(() => {
    const term = normalizeSearchText(query.trim());
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
    const matches = bookmarks.filter((item) => {
      if (view === 'favorites' && !item.favorite) return false;
      if (view === 'notes' && !item.note.trim()) return false;
      return (
        !term ||
        [item.name, item.note].some((value) => normalizeSearchText(value).includes(term))
      );
    });
    const byCategory = new Map<string, Bookmark[]>();
    for (const item of matches.sort((a, b) => collator.compare(a.name, b.name))) {
      byCategory.set(item.category, [...(byCategory.get(item.category) ?? []), item]);
    }
    return [...byCategory.entries()]
      .map(([category, items]) => ({
        category,
        label: getCategory(category) ? t(`compendium.categories.${category}`) : category,
        items,
      }))
      .sort((a, b) => collator.compare(a.label, b.label));
  }, [bookmarks, query, view, locale, t]);

  const total = bookmarks.length;
  const label = (item: Bookmark) => item.name || item.id;

  const remove = async (item: Bookmark) => {
    if (
      item.note.trim() &&
      !(await confirmDialog(t('bookmarks.removeConfirm', { name: label(item) }), {
        tone: 'danger',
        confirmLabel: t('common.delete'),
        initialFocus: 'cancel',
      }))
    )
      return;
    useBookmarkStore.getState().remove(bookmarkKey(item.category, item.id));
    setMessage(t('bookmarks.removed', { name: label(item) }));
  };

  const unfavorite = (item: Bookmark) => {
    useBookmarkStore.getState().toggleFavorite(item);
    setMessage(t('bookmarks.unfavorited', { name: label(item) }));
  };

  return (
    <div className="page-shell">
      <header className="mb-6 sm:mb-8">
        <h1 className="page-title">{t('bookmarks.title')}</h1>
        <p className="page-description">{t('bookmarks.description')}</p>
      </header>
      <p role="status" className={message ? 'notice notice-success mb-6' : 'sr-only'}>
        {message}
      </p>
      {total === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('bookmarks.empty')}</p>
          <Link to="/compendium" className="underline">
            {t('bookmarks.openCompendium')}
          </Link>
        </div>
      ) : (
        <>
          <section className="catalog-toolbar" aria-label={t('bookmarks.toolbar')}>
            <SearchField
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery('')}
              label={t('bookmarks.search')}
              clearLabel={t('common.clearSearch')}
              placeholder={t('bookmarks.searchPlaceholder')}
            />
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={t('bookmarks.show')}
            >
              {VIEWS.map((option) => (
                <ToggleChip
                  key={option}
                  active={view === option}
                  onClick={() => setView(option)}
                >
                  {t(`bookmarks.views.${option}`)}
                </ToggleChip>
              ))}
            </div>
          </section>
          {groups.length === 0 ? (
            <div className="empty-state">{t('bookmarks.noMatches')}</div>
          ) : (
            <div className="flex flex-col gap-6">
              {groups.map((group) => (
                <section
                  key={group.category}
                  aria-labelledby={`bookmarks-${group.category}`}
                  className="flex flex-col gap-3"
                >
                  <h2 id={`bookmarks-${group.category}`} className="section-title">
                    {group.label}
                  </h2>
                  <ul className="flex flex-col gap-3">
                    {group.items.map((item) => (
                      <li key={item.id} className={panelClass('flex flex-col gap-2 p-4')}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <Link
                            to={`/compendium/${item.category}/${item.id}`}
                            className="flex min-w-0 items-center gap-2 font-semibold text-ink-50 underline-offset-2 hover:underline [overflow-wrap:anywhere]"
                          >
                            {item.favorite && (
                              <Star
                                size={16}
                                className="shrink-0 fill-current text-amber-300"
                                aria-hidden="true"
                              />
                            )}
                            {label(item)}
                          </Link>
                          <div className="flex gap-1">
                            {item.favorite && item.note.trim() && (
                              <Button size="sm" onClick={() => unfavorite(item)}>
                                {t('bookmarks.unfavorite')}
                              </Button>
                            )}
                            <IconButton
                              variant="danger"
                              label={t('bookmarks.remove', { name: label(item) })}
                              size="sm"
                              onClick={() => void remove(item)}
                            >
                              <Trash2 size={16} aria-hidden="true" />
                            </IconButton>
                          </div>
                        </div>
                        {item.note.trim() && (
                          <p className="whitespace-pre-wrap text-sm text-ink-200 [overflow-wrap:anywhere]">
                            {item.note}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
