import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MonsterEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { DataStatusNotice } from '@/features/generators/DataStatus';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { isHomebrew } from '@/features/homebrew/store';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, SearchField } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { fromMonster } from './model';
import { useMonsterBuilderStore } from './store';

const bestiary = getCategory('bestiary')!;

function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ł/g, 'l').toLowerCase();
}

export function StartFromPanel({
  onLoaded,
  focusSearch = false,
}: {
  onLoaded: (name: string) => void;
  focusSearch?: boolean;
}) {
  const search = useRef<HTMLInputElement>(null);
  const { t, locale } = useT();
  const [params, setParams] = useSearchParams();
  const from = params.get('from') ?? undefined;
  const [retry, setRetry] = useState(0);
  const { status, items } = useCategoryItems(bestiary, true, from, undefined, retry);
  const [query, setQuery] = useState('');
  const monsters = useMemo(
    () =>
      items.filter(
        (item) => !item.hidden && !(isHomebrew(item) && item._manual),
      ) as MonsterEntry[],
    [items],
  );

  const use = async (monster: MonsterEntry) => {
    const current = useMonsterBuilderStore.getState().draft;
    if (
      current.name.trim() &&
      !(await confirmDialog(t('monsterBuilder.start.confirm', { name: monster.name }), {
        confirmLabel: t('monsterBuilder.start.replace'),
      }))
    )
      return;
    const own = isHomebrew(monster) && !isFumbleHomebrew(monster);
    useMonsterBuilderStore
      .getState()
      .load(fromMonster(monster, own ? monster.id : '', locale));
    onLoaded(monster.name);
  };

  useEffect(() => {
    if (!from || status !== 'ready') return;
    const search = new URLSearchParams(params);
    search.delete('from');
    setParams(search, { replace: true });
    const monster = monsters.find((item) => item.id === from);
    if (monster) void use(monster);
  });

  useEffect(() => {
    if (focusSearch && status === 'ready') search.current?.focus();
  }, [focusSearch, status]);

  const needle = fold(query.trim());
  const results = needle
    ? monsters
        .filter(
          (item) =>
            fold(item.name).includes(needle) ||
            fold(item.englishName ?? '').includes(needle),
        )
        .slice(0, 10)
    : [];

  return (
    <section className={panelClass('flex flex-col gap-3 p-4')}>
      <h2 className="panel-title">{t('monsterBuilder.start.title')}</h2>
      <p className="text-sm text-ink-300">{t('monsterBuilder.start.description')}</p>
      <DataStatusNotice status={status} retry={() => setRetry((value) => value + 1)} />
      {status === 'ready' && (
        <>
          <SearchField
            ref={search}
            label={t('monsterBuilder.start.search')}
            placeholder={t('monsterBuilder.start.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={() => setQuery('')}
            clearLabel={t('common.clearSearch')}
          />
          {needle && results.length === 0 && (
            <p className="text-sm text-ink-300">{t('monsterBuilder.start.none')}</p>
          )}
          {results.length > 0 && (
            <ul className="flex flex-col gap-1">
              {results.map((monster) => (
                <li key={monster.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-sm text-ink-200">
                    <span className="font-semibold text-ink-50">{monster.name}</span>{' '}
                    <span className="text-ink-400">
                      {t('monsterBuilder.start.meta', {
                        cr: monster.cr,
                        source: monster.source,
                      })}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    aria-label={t('monsterBuilder.start.use', {
                      name: monster.name,
                      source: monster.source,
                    })}
                    onClick={() => void use(monster)}
                  >
                    {t('monsterBuilder.start.useShort')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
