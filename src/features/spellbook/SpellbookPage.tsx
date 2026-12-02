import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, Pencil } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { formatModifier } from '@/features/character/model';
import { Button } from '@/features/ui/primitives';
import { useUrlSearchState } from '@/features/ui/useUrlSearchState';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { BookSpells, type BookRow } from './BookSpells';
import {
  editionSpells,
  englishName,
  findBookSubclass,
  grantedSpells,
  onSpellList,
} from './casting';
import { bookSummary, useBookContext, useSpellbookCatalog } from './catalog';
import { ClassSpellList } from './ClassSpellList';
import type { Spellbook } from './model';
import { SpellbookDataNotice } from './SpellbookDataNotice';
import { SpellbookDialog } from './SpellbookDialog';
import { SpellSlotsPanel } from './SpellSlotsPanel';
import { useSpellbookStore } from './store';

const TABS = ['book', 'list'] as const;
type Tab = (typeof TABS)[number];

function Counter({ label, count, max }: { label: string; count: number; max: number }) {
  const { t } = useT();
  const over = count - max;
  return (
    <div className={`stat-tile ${over > 0 ? 'border-ember-500/60' : ''}`.trim()}>
      <span className="stat-tile-label">{label}</span>
      <span className="stat-tile-value">{t('spellbook.counter', { count, max })}</span>
      {over > 0 && (
        <span className="text-xs text-ember-400">
          {t('spellbook.overLimit', { count: over })}
        </span>
      )}
    </div>
  );
}

export function SpellbookPage() {
  const { id = '' } = useParams();
  const { t } = useT();
  const book = useSpellbookStore((state) =>
    state.data.books.find((item) => item.id === id),
  );
  const blocked = useSpellbookStore((state) => state.blocked);
  useSeo(
    book?.name.trim() || t('spellbook.title'),
    t('seo.pageDescriptions.spellbooks'),
    false,
  );

  if (!book)
    return (
      <div className="page-shell">
        <Link to="/spellbooks" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" /> {t('spellbook.back')}
        </Link>
        <SpellbookDataNotice />
        <div className="empty-state">
          {t(blocked ? 'spellbook.unavailable' : 'spellbook.notFound')}
        </div>
      </div>
    );
  return <SpellbookView book={book} />;
}

function SpellbookView({ book }: { book: Spellbook }) {
  const { t } = useT();
  const { status, catalog, retry } = useSpellbookCatalog();
  const context = useBookContext(catalog, book);
  const { params, update } = useUrlSearchState();
  const [editing, setEditing] = useState(false);
  const blocked = useSpellbookStore((state) => state.blocked);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tab: Tab = params.get('tab') === 'list' ? 'list' : 'book';
  const { cls, profile } = context;
  const className = cls ? englishName(cls) : '';
  const classLabel = context.localizedClass?.name ?? className;
  const subclassLabel = context.localizedSubclass ?? '';

  const edition = useMemo(
    () => (catalog ? editionSpells(catalog.spells, book.edition) : []),
    [catalog, book.edition],
  );
  const byId = useMemo(
    () => new Map(catalog?.spells.map((spell) => [spell.id, spell]) ?? []),
    [catalog],
  );
  const granted = useMemo(
    () =>
      cls && catalog
        ? grantedSpells(
            cls,
            findBookSubclass(cls, book.subclass),
            { level: book.level, edition: book.edition },
            catalog.spells,
          )
        : [],
    [cls, catalog, book.subclass, book.level, book.edition],
  );
  const active = useMemo(
    () => granted.filter(({ spell }) => !book.hiddenGranted.includes(spell.id)),
    [granted, book.hiddenGranted],
  );
  const grantedIds = useMemo(
    () => new Set(active.map(({ spell }) => spell.id)),
    [active],
  );
  const listed = (spellId: string) => {
    const entry = byId.get(spellId);
    return Boolean(
      entry &&
      profile &&
      onSpellList(
        entry,
        profile.listClass,
        className,
        context.subclassName,
        profile.spellList,
      ),
    );
  };
  const classSpells = useMemo(
    () =>
      profile
        ? edition.filter(
            (spell) =>
              grantedIds.has(spell.id) ||
              onSpellList(
                spell,
                profile.listClass,
                className,
                context.subclassName,
                profile.spellList,
              ),
          )
        : [],
    [edition, profile, className, context.subclassName, grantedIds],
  );

  const rows: BookRow[] = [
    ...active.map(({ spell, origin }) => ({
      id: spell.id,
      name: spell.name,
      level: spell.level,
      entry: spell,
      own: book.spells.find((item) => item.id === spell.id),
      granted: origin,
      offList: false,
    })),
    ...book.spells
      .filter((spell) => !grantedIds.has(spell.id))
      .map((spell) => {
        const entry = byId.get(spell.id);
        return {
          id: spell.id,
          name: entry?.name ?? spell.name,
          level: entry?.level ?? spell.level,
          entry,
          own: spell,
          granted: undefined,
          offList: status === 'ready' && Boolean(profile) && !listed(spell.id),
        };
      }),
  ];
  const own = rows.filter((row) => !row.granted);
  const cantrips = own.filter((row) => row.level === 0).length;
  const leveled = own.filter((row) => row.level > 0);
  const prepared =
    profile?.kind === 'known'
      ? leveled.length
      : leveled.filter((row) => row.own?.prepared).length;

  const selectTab = (next: Tab, focus = false) => {
    update({ tab: next === 'book' ? null : next }, true);
    if (focus) tabRefs.current[TABS.indexOf(next)]?.focus();
  };
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = TABS.indexOf(tab);
    const target =
      event.key === 'ArrowRight'
        ? TABS[(index + 1) % TABS.length]
        : event.key === 'ArrowLeft'
          ? TABS[(index + TABS.length - 1) % TABS.length]
          : event.key === 'Home'
            ? TABS[0]
            : event.key === 'End'
              ? TABS[TABS.length - 1]
              : undefined;
    if (!target) return;
    event.preventDefault();
    selectTab(target, true);
  };

  return (
    <div className="page-shell">
      <Link to="/spellbooks" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('spellbook.back')}
      </Link>
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{book.name.trim() || t('spellbook.defaultName')}</h1>
          <p className="page-description">{bookSummary(book, catalog, t)}</p>
        </div>
        <Button disabled={blocked} onClick={() => setEditing(true)}>
          <Pencil size={16} aria-hidden="true" /> {t('spellbook.edit')}
        </Button>
      </header>

      <SpellbookDataNotice />

      {status === 'loading' && (
        <p role="status" className="text-sm text-ink-300">
          {t('common.loading')}
        </p>
      )}
      {status === 'error' && (
        <div
          role="alert"
          className="notice notice-error flex flex-wrap items-center gap-2"
        >
          <span>{t('spellbook.form.loadError')}</span>
          <Button size="sm" onClick={retry}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {status === 'ready' && (
        <div className="flex flex-col gap-6">
          {!cls ? (
            <p role="alert" className="notice notice-warning">
              {t('spellbook.classMissing')}
            </p>
          ) : !profile ? (
            <p className="notice notice-warning">{t('spellbook.noCasting')}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="stat-tile">
                  <span className="stat-tile-label">{t('spellbook.stats.saveDc')}</span>
                  <span className="stat-tile-value">{profile.saveDc}</span>
                </div>
                <div className="stat-tile">
                  <span className="stat-tile-label">{t('spellbook.stats.attack')}</span>
                  <span className="stat-tile-value">
                    {formatModifier(profile.attackBonus)}
                  </span>
                </div>
                <div className="stat-tile">
                  <span className="stat-tile-label">
                    {t('spellbook.stats.proficiency')}
                  </span>
                  <span className="stat-tile-value">
                    {formatModifier(profile.proficiencyBonus)}
                  </span>
                </div>
                <div className="stat-tile">
                  <span className="stat-tile-label">
                    {t(`character.sheet.abilities.${profile.ability}`)}
                  </span>
                  <span className="stat-tile-value">{formatModifier(book.modifier)}</span>
                </div>
                {profile.cantrips > 0 && (
                  <Counter
                    label={t('spellbook.stats.cantrips')}
                    count={cantrips}
                    max={profile.cantrips}
                  />
                )}
                {profile.spellbookSize !== null && (
                  <Counter
                    label={t('spellbook.stats.inBook')}
                    count={leveled.length}
                    max={profile.spellbookSize}
                  />
                )}
                <Counter
                  label={t(
                    profile.kind === 'known'
                      ? 'spellbook.stats.known'
                      : 'spellbook.stats.prepared',
                  )}
                  count={prepared}
                  max={profile.limit}
                />
              </div>
              <SpellSlotsPanel book={book} profile={profile} />
            </>
          )}

          <div>
            <div
              role="tablist"
              aria-label={t('spellbook.tabs.label')}
              className="mb-4 flex flex-wrap gap-1 border-b border-ink-700"
            >
              {TABS.map((value, index) => (
                <button
                  key={value}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  type="button"
                  role="tab"
                  id={`spellbook-tab-${value}`}
                  aria-selected={tab === value}
                  aria-controls={`spellbook-panel-${value}`}
                  tabIndex={tab === value ? 0 : -1}
                  onClick={() => selectTab(value)}
                  onKeyDown={onTabKey}
                  className={`-mb-px min-h-10 border-b-2 px-3 text-sm font-semibold transition-colors ${tab === value ? 'border-arcane-400 text-ink-50' : 'border-transparent text-ink-400 hover:text-ink-200'}`}
                >
                  {t(`spellbook.tabs.${value}`)}
                </button>
              ))}
            </div>
            <div
              role="tabpanel"
              id={`spellbook-panel-${tab}`}
              aria-labelledby={`spellbook-tab-${tab}`}
            >
              {tab === 'book' ? (
                <BookSpells
                  book={book}
                  rows={rows}
                  profile={profile}
                  classLabel={classLabel}
                  subclassLabel={subclassLabel}
                  onBrowse={() => selectTab('list', true)}
                />
              ) : profile ? (
                <ClassSpellList
                  book={book}
                  spells={classSpells}
                  maxSpellLevel={profile.maxSpellLevel}
                  grantedIds={grantedIds}
                />
              ) : (
                <p className="empty-state">{t('spellbook.noCasting')}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {editing && (
        <SpellbookDialog
          title={t('spellbook.form.editTitle')}
          submitLabel={t('common.save')}
          initial={{
            name: book.name,
            edition: book.edition,
            classId: book.classId,
            subclass: book.subclass,
            level: book.level,
            modifier: book.modifier,
          }}
          catalog={catalog}
          status={status}
          retry={retry}
          onSubmit={(settings) => {
            useSpellbookStore.getState().updateSettings(book.id, settings);
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
