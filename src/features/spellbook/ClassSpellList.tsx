import { useMemo, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import type { SpellEntry } from '@/data/compendium/types';
import { includesTerm, normalizeSearchText } from '@/data/compendium/searchText';
import {
  Button,
  IconButton,
  SearchField,
  Select,
  ToggleChip,
} from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { SpellMeta, SpellName } from './BookSpells';
import { SPELL_LEVELS, type Spellbook } from './model';
import { useSpellbookStore } from './store';

export const CLASS_LIST_PAGE_SIZE = 50;

export interface ClassList {
  classId: string;
  label: string;
  maxSpellLevel: number;
  spells: SpellEntry[];
}

export function ClassSpellList({
  book,
  lists,
  grantedIds,
}: {
  book: Spellbook;
  lists: ClassList[];
  grantedIds: Set<string>;
}) {
  const { t, locale } = useT();
  const [selected, setSelected] = useState(lists[0]!.classId);
  const list = lists.find((item) => item.classId === selected) ?? lists[0]!;
  const { spells, maxSpellLevel } = list;
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('');
  const [castable, setCastable] = useState(true);
  const [visible, setVisible] = useState(CLASS_LIST_PAGE_SIZE);
  const [announcement, setAnnouncement] = useState('');
  const owned = useMemo(
    () => new Set(book.spells.map((spell) => spell.id)),
    [book.spells],
  );
  const collator = useMemo(
    () => new Intl.Collator(locale, { sensitivity: 'base' }),
    [locale],
  );

  const filtered = useMemo(() => {
    const term = normalizeSearchText(query.trim());
    return spells
      .filter(
        (spell) =>
          (level === '' || spell.level === Number(level)) &&
          (!castable || spell.level <= maxSpellLevel) &&
          (!term ||
            [spell.name, spell.englishName ?? ''].some((value) =>
              includesTerm(normalizeSearchText(value), term),
            )),
      )
      .sort((a, b) => a.level - b.level || collator.compare(a.name, b.name));
  }, [spells, query, level, castable, maxSpellLevel, collator]);
  const shown = filtered.slice(0, visible);

  const toggle = (spell: SpellEntry) => {
    const store = useSpellbookStore.getState();
    if (owned.has(spell.id)) {
      store.removeSpell(book.id, spell.id);
      setAnnouncement(t('spellbook.list.removedSpell', { name: spell.name }));
    } else {
      store.addSpell(book.id, {
        id: spell.id,
        name: spell.name,
        level: spell.level,
        prepared: false,
        classId: list.classId,
      });
      setAnnouncement(t('spellbook.list.addedSpell', { name: spell.name }));
    }
  };

  const resetPage = () => setVisible(CLASS_LIST_PAGE_SIZE);

  return (
    <section className="flex flex-col gap-4" aria-label={t('spellbook.tabs.list')}>
      <div className="catalog-toolbar">
        {lists.length > 1 && (
          <Select
            aria-label={t('spellbook.classList.classLabel')}
            value={list.classId}
            onChange={(event) => {
              setSelected(event.target.value);
              resetPage();
            }}
          >
            {lists.map((item) => (
              <option key={item.classId} value={item.classId}>
                {item.label}
              </option>
            ))}
          </Select>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
          <SearchField
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              resetPage();
            }}
            onClear={() => setQuery('')}
            label={t('spellbook.classList.searchLabel')}
            clearLabel={t('common.clearSearch')}
            placeholder={t('spellbook.classList.searchPlaceholder')}
          />
          <Select
            aria-label={t('spellbook.classList.levelLabel')}
            value={level}
            onChange={(event) => {
              setLevel(event.target.value);
              resetPage();
            }}
          >
            <option value="">{t('spellbook.classList.allLevels')}</option>
            {Array.from({ length: SPELL_LEVELS + 1 }, (_, value) => (
              <option key={value} value={String(value)}>
                {value === 0
                  ? t('spellbook.spells.cantrips')
                  : t('spellbook.spells.level', { level: value })}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleChip
            active={castable}
            onClick={() => {
              setCastable(!castable);
              resetPage();
            }}
          >
            {t('spellbook.classList.castable', { level: maxSpellLevel })}
          </ToggleChip>
        </div>
        <p role="status" className="text-sm text-ink-300">
          {t('spellbook.classList.resultCount', { count: filtered.length })}
        </p>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {filtered.length === 0 ? (
        <p className="empty-state">{t('spellbook.classList.noMatches')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-ink-800 rounded-xl border border-ink-700 bg-ink-900">
          {shown.map((spell) => {
            const inBook = owned.has(spell.id);
            const granted = grantedIds.has(spell.id);
            return (
              <li key={spell.id} className="flex items-center gap-3 px-3 py-2">
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <SpellName id={spell.id} name={spell.name} entry={spell} />
                  <span className="flex flex-wrap items-center gap-2">
                    <SpellMeta entry={spell} />
                    {granted && (
                      <span className="badge border-arcane-500/50 text-arcane-300">
                        {t('spellbook.spells.alwaysPrepared')}
                      </span>
                    )}
                  </span>
                </span>
                {!granted && (
                  <IconButton
                    label={t(
                      inBook ? 'spellbook.list.removeLabel' : 'spellbook.list.addLabel',
                      {
                        name: spell.name,
                      },
                    )}
                    variant={inBook ? 'success' : 'secondary'}
                    size="sm"
                    onClick={() => toggle(spell)}
                  >
                    {inBook ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <Plus size={16} aria-hidden="true" />
                    )}
                  </IconButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {filtered.length > visible && (
        <Button
          className="w-full"
          onClick={() => setVisible((value) => value + CLASS_LIST_PAGE_SIZE)}
        >
          {t('spellbook.classList.showMore', {
            count: Math.min(CLASS_LIST_PAGE_SIZE, filtered.length - visible),
          })}
        </Button>
      )}
    </section>
  );
}
