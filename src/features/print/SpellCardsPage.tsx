import { sourceLabel } from '@/features/compendium/sourceLabel';
import { Plus, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { SpellEntry } from '@/data/compendium/types';
import { spellSchoolLabel } from '@/features/compendium/filterValues';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { useSpellbookCatalog } from '@/features/spellbook/catalog';
import { useSpellbookStore } from '@/features/spellbook/store';
import { StaticReading } from '@/features/ui/staticReading';
import { Button, IconButton, SearchField, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import './homebrewery.css';
import { defaultPaper, type Paper, paperStyle } from './printLayout';
import { PrintToolbar } from './PrintToolbar';
import { SpellCardSet } from './SpellCard';
import { CARD_LIMIT, cardGridCss, parseCardIds, sortSpells } from './spellCards';
import { useFontRevision } from './useFontRevision';

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLowerCase();
}

export function SpellCardsPage() {
  const { t, locale } = useT();
  useSeo(t('spellCards.title'), t('spellCards.seoDescription'));
  const [params, setParams] = useSearchParams();
  const ids = parseCardIds(params.get('spells'));
  const { status, catalog, retry } = useSpellbookCatalog();
  const books = useSpellbookStore((state) => state.data.books);
  const [bookId, setBookId] = useState('');
  const [query, setQuery] = useState('');
  const [paper, setPaper] = useState<Paper>(defaultPaper(locale));
  const fonts = useFontRevision();
  const collator = useMemo(() => new Intl.Collator(locale), [locale]);

  const byId = useMemo(
    () => new Map((catalog?.spells ?? []).map((spell) => [spell.id, spell])),
    [catalog],
  );
  const spells = ids.flatMap((id) => byId.get(id) ?? []);
  const chosen = new Set(ids);
  const book = books.find((item) => item.id === bookId) ?? books[0];

  const setIds = (next: string[]) => {
    const search = new URLSearchParams(params);
    if (next.length) search.set('spells', next.slice(0, CARD_LIMIT).join(','));
    else search.delete('spells');
    setParams(search, { replace: true });
  };
  const add = (more: string[]) =>
    setIds([...ids, ...more.filter((id) => !chosen.has(id))]);

  const addBook = () => {
    const entries = book!.spells.flatMap((item) => byId.get(item.id) ?? []);
    add(sortSpells(entries, collator).map((spell) => spell.id));
  };

  const needle = fold(query.trim());
  const match = (spell: SpellEntry) => {
    const names = [spell.name, spell.englishName ?? ''].map(fold);
    return names.includes(needle)
      ? 0
      : names.some((name) => name.startsWith(needle))
        ? 1
        : 2;
  };
  const results: SpellEntry[] = needle
    ? catalog!.spells
        .filter(
          (spell) =>
            fold(spell.name).includes(needle) ||
            fold(spell.englishName ?? '').includes(needle),
        )
        .sort((a, b) => match(a) - match(b))
        .slice(0, 12)
    : [];

  const level = (spell: SpellEntry) => {
    const school = spellSchoolLabel(spell.school, locale);
    return spell.level === 0
      ? t('compendium.detail.cantrip', { school })
      : t('compendium.detail.levelSchool', { level: spell.level, school });
  };

  return (
    <div className="page-shell hb-print-root">
      <header className="mb-6 print:hidden">
        <h1 className="page-title">{t('spellCards.title')}</h1>
        <p className="page-description">{t('spellCards.description')}</p>
      </header>

      <div className="mb-6 print:hidden">
        <DataStatusNotice status={status} retry={retry} />
      </div>

      {catalog && (
        <div className="mb-6 grid gap-4 grid-cols-1 xl:grid-cols-2 print:hidden">
          <section className={panelClass('flex flex-col gap-4 p-4')}>
            <h2 className="panel-title">{t('spellCards.add')}</h2>
            {books.length > 0 && (
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-[min(12rem,100%)] flex-1 flex-col gap-1 text-sm">
                  <span className="field-label">{t('spellCards.fromBook')}</span>
                  <Select
                    value={book!.id}
                    onChange={(event) => setBookId(event.target.value)}
                  >
                    {books.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name.trim() || t('spellbook.defaultName')}
                      </option>
                    ))}
                  </Select>
                </label>
                <Button onClick={addBook} disabled={!book!.spells.length}>
                  <Plus size={16} aria-hidden="true" />
                  {t('spellCards.addBook')}
                </Button>
                {!book!.spells.length && (
                  <p className="basis-full text-sm text-ink-300">
                    {t('spellCards.emptyBook')}
                  </p>
                )}
              </div>
            )}
            <SearchField
              label={t('spellCards.search')}
              placeholder={t('spellCards.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery('')}
              clearLabel={t('common.clearSearch')}
            />
            {needle && results.length === 0 && (
              <p className="text-sm text-ink-300">{t('spellCards.noResults')}</p>
            )}
            {results.length > 0 && (
              <ul className="flex flex-col gap-1">
                {results.map((spell) => (
                  <li key={spell.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 text-sm text-ink-200">
                      <span className="font-semibold text-ink-50">{spell.name}</span>{' '}
                      <span className="text-ink-400">
                        {level(spell)} - {sourceLabel(spell.source, t)}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      disabled={chosen.has(spell.id)}
                      aria-label={t('spellCards.addSpell', {
                        name: spell.name,
                        source: spell.source,
                      })}
                      onClick={() => add([spell.id])}
                    >
                      <Plus size={16} aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={panelClass('flex flex-col gap-3 p-4')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="panel-title">
                {t('spellCards.selected', { count: spells.length })}
              </h2>
              {spells.length > 0 && (
                <Button variant="danger" size="sm" onClick={() => setIds([])}>
                  <Trash2 size={16} aria-hidden="true" />
                  {t('spellCards.clear')}
                </Button>
              )}
            </div>
            {spells.length === 0 ? (
              <p className="text-sm text-ink-300">{t('spellCards.empty')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {spells.map((spell) => (
                  <li
                    key={spell.id}
                    className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-950 py-0.5 pl-3 pr-1 text-sm text-ink-100"
                  >
                    {spell.name}
                    <IconButton
                      label={t('spellCards.remove', {
                        name: spell.name,
                        source: spell.source,
                      })}
                      variant="remove"
                      size="sm"
                      onClick={() => setIds(ids.filter((id) => id !== spell.id))}
                    >
                      <X size={16} aria-hidden="true" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <PrintToolbar paper={paper} onPaper={setPaper} canPrint={spells.length > 0} />

      {spells.length > 0 && (
        <>
          <style>{cardGridCss(paper)}</style>
          <div className="hb hb-cards mt-6 overflow-x-auto py-2 print:mt-0 print:overflow-visible print:p-0">
            <StaticReading.Provider value>
              <div className="hb-card-grid" style={paperStyle(paper)}>
                {spells.map((spell) => (
                  <SpellCardSet key={`${spell.id}-${fonts}`} spell={spell} />
                ))}
              </div>
            </StaticReading.Provider>
          </div>
        </>
      )}
    </div>
  );
}
