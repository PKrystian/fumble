import { useMemo, useState } from 'react';
import { EyeOff, Trash2, Undo2 } from 'lucide-react';
import type { SpellEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { Button, IconButton, ToggleChip } from '@/features/ui/primitives';
import { OriginalName } from '@/features/ui/OriginalName';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import type { Spellbook, SpellbookSpell } from './model';
import { useSpellbookStore } from './store';

export interface BookRow {
  id: string;
  name: string;
  level: number;
  entry: SpellEntry | undefined;
  own: SpellbookSpell | undefined;
  granted: string | undefined;
  offList: boolean;
  extra: boolean;
  extraSource?: string | undefined;
  preparing: boolean;
  classLabel: string | undefined;
}

export function SpellMeta({ entry }: { entry: SpellEntry | undefined }) {
  const { t, locale } = useT();
  if (!entry) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-400">
      <span>{getCategory('spells')!.subtitle(entry, t, locale)}</span>
      {entry.concentration && (
        <span className="badge">{t('spellbook.spells.concentration')}</span>
      )}
      {entry.ritual && <span className="badge">{t('spellbook.spells.ritual')}</span>}
    </span>
  );
}

export function SpellName({
  id,
  name,
  entry,
}: {
  id: string;
  name: string;
  entry?: SpellEntry | undefined;
}) {
  const { t } = useT();
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <Link
        to={`/compendium/spells/${id}`}
        className="font-medium text-ink-50 underline-offset-2 hover:text-arcane-200 hover:underline"
        title={t('spellbook.spells.open', { name })}
      >
        {name}
      </Link>
      <OriginalName name={entry?.englishName} className="text-xs" />
    </span>
  );
}

export function BookSpells({
  book,
  rows,
  onBrowse,
}: {
  book: Spellbook;
  rows: BookRow[];
  onBrowse: () => void;
}) {
  const { t, locale } = useT();
  const [preparedOnly, setPreparedOnly] = useState(false);
  const [removed, setRemoved] = useState<SpellbookSpell | null>(null);
  const [notice, setNotice] = useState('');
  const store = useSpellbookStore.getState;
  const preparing = rows.some((row) => row.preparing && row.level > 0);
  const isPrepared = (row: BookRow) =>
    row.level === 0 || !row.preparing || Boolean(row.own?.prepared);
  const shown = rows.filter((row) => !preparedOnly || isPrepared(row));
  const collator = useMemo(
    () => new Intl.Collator(locale, { sensitivity: 'base' }),
    [locale],
  );
  const levels = [...new Set(shown.map((row) => row.level))].sort((a, b) => a - b);
  const hidden = book.hiddenGranted.length;

  const remove = (spell: SpellbookSpell, name: string) => {
    store().removeSpell(book.id, spell.id);
    setRemoved(spell);
    setNotice(t('spellbook.spells.removed', { name }));
  };

  return (
    <section className="flex flex-col gap-4" aria-label={t('spellbook.tabs.book')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {preparing ? (
          <div
            role="group"
            aria-label={t('spellbook.spells.filter')}
            className="flex flex-wrap gap-1"
          >
            <ToggleChip active={!preparedOnly} onClick={() => setPreparedOnly(false)}>
              {t('spellbook.spells.all', { count: rows.length })}
            </ToggleChip>
            <ToggleChip active={preparedOnly} onClick={() => setPreparedOnly(true)}>
              {t('spellbook.spells.preparedOnly', {
                count: rows.filter(isPrepared).length,
              })}
            </ToggleChip>
          </div>
        ) : (
          <span />
        )}
        {hidden > 0 && (
          <Button size="sm" variant="ghost" onClick={() => store().showGranted(book.id)}>
            {t('spellbook.spells.showHidden', { count: hidden })}
          </Button>
        )}
      </div>

      <div role="status" className="min-h-0">
        {notice && (
          <div className="notice notice-success flex flex-wrap items-center justify-between gap-2">
            <span>{notice}</span>
            {removed && (
              <Button
                size="sm"
                onClick={() => {
                  store().addSpell(book.id, removed);
                  setRemoved(null);
                  setNotice(t('spellbook.spells.restored', { name: removed.name }));
                }}
              >
                <Undo2 size={16} aria-hidden="true" /> {t('spellbook.undo')}
              </Button>
            )}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="empty-state flex flex-col items-center gap-3">
          <p>{t('spellbook.spells.empty')}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" onClick={onBrowse}>
              {t('spellbook.tabs.list')}
            </Button>
            <Link to="/compendium/spells" className="document-link">
              {t('nav.spells')}
            </Link>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <p className="empty-state">{t('spellbook.spells.noPrepared')}</p>
      ) : (
        levels.map((level) => {
          const group = shown
            .filter((row) => row.level === level)
            .sort((a, b) => collator.compare(a.name, b.name));
          return (
            <section key={level} className="flex flex-col gap-2">
              <h3 className="panel-title">
                {level === 0
                  ? t('spellbook.spells.cantrips')
                  : t('spellbook.spells.level', { level })}{' '}
                <span className="text-ink-400">({group.length})</span>
              </h3>
              <ul className="flex flex-col divide-y divide-ink-800 rounded-xl border border-ink-700 bg-ink-900">
                {group.map((row) => (
                  <li
                    key={row.id}
                    data-spell-row={row.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <SpellName id={row.id} name={row.name} entry={row.entry} />
                      <span className="flex flex-wrap items-center gap-2">
                        <SpellMeta entry={row.entry} />
                        {row.granted && (
                          <span className="badge border-arcane-500/50 text-arcane-300">
                            {t('spellbook.spells.granted', { source: row.granted })}
                          </span>
                        )}
                        {row.classLabel && (
                          <span className="badge">{row.classLabel}</span>
                        )}
                        {row.extra && (
                          <span className="badge border-arcane-500/50 text-arcane-300">
                            {row.extraSource
                              ? t('spellbook.spells.extraFrom', {
                                  source: row.extraSource,
                                })
                              : t('spellbook.spells.extra')}
                          </span>
                        )}
                        {row.offList && !row.granted && (
                          <span className="badge border-ember-500/50 text-ember-400">
                            {t('spellbook.spells.offList')}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="flex items-center gap-1">
                      {row.granted ? (
                        <IconButton
                          label={t('spellbook.spells.hide', { name: row.name })}
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            store().hideGranted(book.id, row.id);
                            setRemoved(null);
                            setNotice(t('spellbook.spells.hidden', { name: row.name }));
                          }}
                        >
                          <EyeOff size={16} aria-hidden="true" />
                        </IconButton>
                      ) : (
                        <>
                          {row.preparing && row.level > 0 && (
                            <ToggleChip
                              active={Boolean(row.own?.prepared)}
                              aria-label={t('spellbook.spells.prepare', {
                                name: row.name,
                              })}
                              onClick={() =>
                                store().setPrepared(book.id, row.id, !row.own!.prepared)
                              }
                            >
                              {t(
                                row.own?.prepared
                                  ? 'spellbook.spells.prepared'
                                  : 'spellbook.spells.prepareAction',
                              )}
                            </ToggleChip>
                          )}
                          <IconButton
                            variant="remove"
                            label={t('spellbook.spells.remove', { name: row.name })}
                            size="sm"
                            onClick={() => remove(row.own!, row.name)}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </IconButton>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </section>
  );
}
