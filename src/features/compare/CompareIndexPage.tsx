import { useMemo, useState } from 'react';
import { normalizeSearchText } from '@/data/compendium/searchText';
import { SearchField } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { COMPARE_CATEGORIES, type CompareCategory } from './compare';
import { useComparePairs } from './useCompare';

function CategoryList({ category, query }: { category: CompareCategory; query: string }) {
  const { t, locale } = useT();
  const { status, pairs } = useComparePairs(category);
  const term = normalizeSearchText(query.trim());
  const shown = useMemo(
    () =>
      pairs
        .filter(({ modern }) => !term || normalizeSearchText(modern.name).includes(term))
        .sort((a, b) => a.modern.name.localeCompare(b.modern.name, locale)),
    [pairs, term, locale],
  );
  if (status === 'ready' && shown.length === 0) return null;
  return (
    <section aria-labelledby={`compare-${category}`} className={panelClass('p-4')}>
      <h2 id={`compare-${category}`} className="section-title text-ink-100">
        {t(`compendium.categories.${category}`)}
        {status === 'ready' && (
          <span className="ml-2 text-sm font-normal text-ink-400">{shown.length}</span>
        )}
      </h2>
      {status === 'loading' ? (
        <p className="mt-2 text-sm text-ink-400">{t('common.loading')}</p>
      ) : status === 'error' ? (
        <p className="mt-2 text-sm text-red-300">{t('compendium.failedToLoad')}</p>
      ) : (
        <ul className="mt-3 grid gap-x-4 gap-y-1 text-sm grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ modern }) => (
            <li key={modern.id}>
              <Link
                to={`/compare/${category}/${modern.id}`}
                className="text-arcane-300 underline-offset-4 hover:underline"
              >
                {modern.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CompareIndexPage() {
  const { t } = useT();
  useSeo(t('compare.index.title'), t('compare.index.description'));
  const [query, setQuery] = useState('');
  return (
    <div className="page-shell page-shell-wide space-y-6">
      <header>
        <h1 className="page-title">{t('compare.index.title')}</h1>
        <p className="page-description">{t('compare.index.intro')}</p>
      </header>
      <SearchField
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onClear={() => setQuery('')}
        label={t('compare.index.search')}
        clearLabel={t('common.clearSearch')}
        placeholder={t('compare.index.searchPlaceholder')}
      />
      {COMPARE_CATEGORIES.map((category) => (
        <CategoryList key={category} category={category} query={query} />
      ))}
    </div>
  );
}
