import { ArrowLeft } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { Entry } from '@/data/compendium/entry';
import { sourceName } from '@/data/compendium/sources';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { NotFoundPage } from '@/features/NotFoundPage';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import {
  compareRows,
  isCompareCategory,
  relatedPairs,
  textChanged,
  type ComparableItem,
  type CompareCategory,
} from './compare';
import { useCompareFormat, useComparePairs } from './useCompare';

function entriesOf(item: ComparableItem): Entry[] {
  return [
    ...((Array.isArray(item.entries) ? item.entries : []) as Entry[]),
    ...((Array.isArray(item.entriesHigherLevel)
      ? item.entriesHigherLevel
      : []) as Entry[]),
  ];
}

function Comparison({ category, id }: { category: CompareCategory; id: string }) {
  const { t, locale } = useT();
  const { status, pairs } = useComparePairs(category);
  const format = useCompareFormat();
  const pair = pairs.find((item) => item.modern.id === id);
  const name = pair?.modern.name ?? '';
  useSeo(
    pair ? t('compare.title', { name }) : t('compare.index.title'),
    pair ? t('compare.description', { name }) : t('compare.index.description'),
  );
  if (status === 'loading')
    return <p className="page-shell empty-state">{t('common.loading')}</p>;
  if (status === 'error')
    return (
      <p className="page-shell notice notice-error">{t('compendium.failedToLoad')}</p>
    );
  if (!pair) return <NotFoundPage />;

  const rows = compareRows(category, pair, format);
  const changed = rows.filter((row) => row.changed);
  const same = rows.filter((row) => !row.changed);
  const related = relatedPairs(pairs, pair);
  const bodyChanged = textChanged(pair);
  const label = (field: string, fallback?: string) =>
    fallback ?? t(`compare.fields.${field}`);
  const versions = [
    { key: 'legacy', item: pair.legacy, title: t('compare.legacy') },
    { key: 'modern', item: pair.modern, title: t('compare.modern') },
  ] as const;

  return (
    <article className="page-shell page-shell-wide space-y-6">
      <header>
        <Link to="/compare" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> {t('compare.index.title')}
        </Link>
        <h1 className="page-title">{t('compare.title', { name })}</h1>
        <p className="page-description">
          {t('compare.intro', {
            name,
            legacy: sourceName(pair.legacy.source, locale),
            modern: sourceName(pair.modern.source, locale),
          })}
        </p>
        <p className="mt-2 text-sm leading-6 text-ink-300">
          {t(`compare.about.${category}`)}
        </p>
      </header>

      <section aria-labelledby="compare-summary" className={panelClass('p-4')}>
        <h2 id="compare-summary" className="section-title text-ink-100">
          {t('compare.summary')}
        </h2>
        <p className="mt-2 text-sm text-ink-300">
          {changed.length
            ? t('compare.verdict', { changed: changed.length, total: rows.length })
            : t('compare.verdictNone', { total: rows.length })}
        </p>
        {changed.length === 0 && !bodyChanged ? (
          <p className="mt-2 text-sm text-ink-300">{t('compare.noChanges')}</p>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-ink-200">
            {changed.map((row) => (
              <li key={row.field}>
                {t('compare.changedRow', {
                  field: label(row.field, row.label),
                  legacy: row.legacy,
                  modern: row.modern,
                })}
              </li>
            ))}
            {bodyChanged && <li>{t('compare.textChanged')}</li>}
          </ul>
        )}
      </section>

      <section aria-labelledby="compare-same" className={panelClass('p-4')}>
        <h2 id="compare-same" className="section-title text-ink-100">
          {t('compare.same')}
        </h2>
        {same.length === 0 ? (
          <p className="mt-2 text-sm text-ink-300">{t('compare.sameNone')}</p>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-ink-200">
            {same.map((row) => (
              <li key={row.field}>
                {t('compare.sameRow', {
                  field: label(row.field, row.label),
                  value: row.modern,
                })}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="compare-table" className="space-y-2">
        <h2 id="compare-table" className="section-title text-ink-100">
          {t('compare.details')}
        </h2>
        <div className="overflow-x-auto rounded-xl border border-ink-700">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-ink-900 text-ink-200">
              <tr>
                <th scope="col" className="p-3">
                  {t('compare.field')}
                </th>
                <th scope="col" className="p-3">
                  {t('compare.legacyShort')}
                </th>
                <th scope="col" className="p-3">
                  {t('compare.modernShort')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.field} className="border-t border-ink-800 align-top">
                  <th scope="row" className="p-3 font-medium text-ink-100">
                    {label(row.field, row.label)}
                    {row.changed && (
                      <span className="badge ml-2 border-ember-500 text-ember-200">
                        {t('compare.changed')}
                      </span>
                    )}
                  </th>
                  <td className="p-3 text-ink-300">{row.legacy}</td>
                  <td
                    className={`p-3 ${row.changed ? 'font-semibold text-ink-50' : 'text-ink-300'}`}
                  >
                    {row.modern}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {category !== 'classes' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {versions.map(({ key, item, title }) => (
            <section
              key={key}
              aria-labelledby={`compare-${key}`}
              className={panelClass('reading-content min-w-0 p-4')}
            >
              <h2 id={`compare-${key}`} className="section-title text-ink-100">
                {title}
              </h2>
              <p className="mb-3 text-xs text-ink-400">
                {sourceName(item.source, locale)}
              </p>
              <EntryRenderer entries={entriesOf(item)} headingLevel={3} />
            </section>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          to={`/compendium/${category}/${pair.modern.id}`}
          className={buttonClass({ variant: 'primary' })}
        >
          {t('compare.openModern')}
        </Link>
        <Link to={`/compendium/${category}/${pair.legacy.id}`} className={buttonClass()}>
          {t('compare.openLegacy')}
        </Link>
      </div>

      {related.length > 0 && (
        <nav aria-labelledby="compare-related">
          <h2 id="compare-related" className="section-title text-ink-100">
            {t('compare.related')}
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {related.map((item) => (
              <li key={item.modern.id}>
                <Link
                  to={`/compare/${category}/${item.modern.id}`}
                  className="text-arcane-300 underline underline-offset-4"
                >
                  {t('compare.title', { name: item.modern.name })}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </article>
  );
}

export function ComparePage() {
  const { category, id } = useParams();
  return isCompareCategory(category) && id ? (
    <Comparison category={category} id={id} />
  ) : (
    <NotFoundPage />
  );
}
