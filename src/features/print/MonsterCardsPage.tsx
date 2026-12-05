import { ArrowDownWideNarrow, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { normalizeSearchText } from '@/data/compendium/searchText';
import type { MonsterEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { StaticReading } from '@/features/ui/staticReading';
import { Button, IconButton, SearchField, Select } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import './homebrewery.css';
import { MonsterCardSet } from './MonsterCard';
import { sortMonsters } from './monsterCards';
import { defaultPaper, type Paper, paperStyle } from './printLayout';
import { PrintToolbar } from './PrintToolbar';
import { CARD_LIMIT, cardGridCss, parseCardIds } from './spellCards';

const bestiary = getCategory('bestiary');

export function MonsterCardsPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.monsterCards'), t('seo.pageDescriptions.monsterCards'));
  const [params, setParams] = useSearchParams();
  const ids = parseCardIds(params.get('monsters'));
  const [retry, setRetry] = useState(0);
  const { status, items } = useCategoryItems(bestiary, true, undefined, undefined, retry);
  const library = useEncounterStore((state) => state.data.library);
  const [encounterId, setEncounterId] = useState('');
  const [query, setQuery] = useState('');
  const [paper, setPaper] = useState<Paper>(defaultPaper(locale));
  const [fontsReady, setFontsReady] = useState(false);
  const collator = useMemo(() => new Intl.Collator(locale), [locale]);

  useEffect(() => {
    let active = true;
    void document.fonts?.ready.then(() => {
      if (active) setFontsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const byId = useMemo(
    () => new Map((items as MonsterEntry[]).map((item) => [item.id, item])),
    [items],
  );
  const visible = useMemo(
    () => (items as MonsterEntry[]).filter((item) => !item.hidden),
    [items],
  );
  const monsters = ids.flatMap((id) => byId.get(id) ?? []);
  const chosen = new Set(ids);
  const encounter = library.find((item) => item.id === encounterId) ?? library[0];

  const setIds = (next: string[]) => {
    const search = new URLSearchParams(params);
    if (next.length) search.set('monsters', next.slice(0, CARD_LIMIT).join(','));
    else search.delete('monsters');
    setParams(search, { replace: true });
  };
  const add = (more: string[]) =>
    setIds([...ids, ...more.filter((id) => !chosen.has(id))]);

  const needle = normalizeSearchText(query.trim());
  const starts = (item: MonsterEntry) =>
    Number(!normalizeSearchText(item.name).startsWith(needle));
  const results = needle
    ? visible
        .filter(
          (item) =>
            normalizeSearchText(item.name).includes(needle) ||
            normalizeSearchText(item.englishName ?? '').includes(needle),
        )
        .sort((a, b) => starts(a) - starts(b) || a.name.length - b.name.length)
        .slice(0, 12)
    : [];

  return (
    <div className="page-shell hb-print-root">
      <header className="mb-6 print:hidden">
        <h1 className="page-title">{t('monsterCards.title')}</h1>
        <p className="page-description">{t('monsterCards.description')}</p>
      </header>

      <div className="mb-6 print:hidden">
        <DataStatusNotice status={status} retry={() => setRetry((value) => value + 1)} />
      </div>

      {status === 'ready' && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2 print:hidden">
          <section className={panelClass('flex flex-col gap-4 p-4')}>
            <h2 className="text-lg font-semibold text-ink-50">{t('monsterCards.add')}</h2>
            {library.length > 0 && (
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-300">
                  {t('monsterCards.fromEncounter')}
                  <Select
                    value={encounter!.id}
                    onChange={(event) => setEncounterId(event.target.value)}
                  >
                    {library.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </label>
                <Button
                  onClick={() =>
                    add(
                      encounter!.monsters
                        .map((monster) => monster.id)
                        .filter((id) => byId.has(id)),
                    )
                  }
                >
                  <Plus size={16} aria-hidden="true" />
                  {t('monsterCards.addEncounter')}
                </Button>
              </div>
            )}
            <SearchField
              label={t('monsterCards.search')}
              placeholder={t('monsterCards.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery('')}
              clearLabel={t('common.clearSearch')}
            />
            {needle && results.length === 0 && (
              <p className="text-sm text-ink-300">{t('monsterCards.noResults')}</p>
            )}
            {results.length > 0 && (
              <ul className="flex flex-col gap-1">
                {results.map((monster) => (
                  <li
                    key={monster.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="min-w-0 text-sm text-ink-200">
                      <span className="font-semibold text-ink-50">{monster.name}</span>{' '}
                      <span className="text-ink-400">
                        {t('monsterCards.meta', {
                          cr: monster.cr,
                          source: monster.source,
                        })}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      disabled={chosen.has(monster.id)}
                      aria-label={t('monsterCards.addMonster', {
                        name: monster.name,
                        source: monster.source,
                      })}
                      onClick={() => add([monster.id])}
                    >
                      <Plus size={14} aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={panelClass('flex flex-col gap-3 p-4')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink-50">
                {t('monsterCards.selected', { count: monsters.length })}
              </h2>
              {monsters.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setIds(sortMonsters(monsters, collator).map((item) => item.id))
                    }
                  >
                    <ArrowDownWideNarrow size={14} aria-hidden="true" />
                    {t('monsterCards.sort')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setIds([])}>
                    <Trash2 size={14} aria-hidden="true" />
                    {t('monsterCards.clear')}
                  </Button>
                </div>
              )}
            </div>
            {monsters.length === 0 ? (
              <p className="text-sm text-ink-300">{t('monsterCards.empty')}</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {monsters.map((monster) => (
                  <li
                    key={monster.id}
                    className="flex items-center gap-1 rounded-lg border border-ink-700 bg-ink-950 py-0.5 pl-3 pr-1 text-sm text-ink-100"
                  >
                    {monster.name}
                    <IconButton
                      label={t('monsterCards.remove', {
                        name: monster.name,
                        source: monster.source,
                      })}
                      variant="ghost"
                      size="sm"
                      onClick={() => setIds(ids.filter((id) => id !== monster.id))}
                    >
                      <X size={14} aria-hidden="true" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <PrintToolbar paper={paper} onPaper={setPaper} canPrint={monsters.length > 0} />

      {monsters.length > 0 && (
        <>
          <style>{cardGridCss(paper)}</style>
          <div className="hb hb-cards mt-6 overflow-x-auto py-2 print:mt-0 print:overflow-visible print:p-0">
            <StaticReading.Provider value>
              <div className="hb-card-grid" style={paperStyle(paper)}>
                {monsters.map((monster) => (
                  <MonsterCardSet key={`${monster.id}-${fontsReady}`} monster={monster} />
                ))}
              </div>
            </StaticReading.Provider>
          </div>
        </>
      )}
    </div>
  );
}
