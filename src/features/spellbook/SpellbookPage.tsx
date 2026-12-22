import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, Pencil, SquareStack } from 'lucide-react';
import { useParams } from 'react-router-dom';
import type { SpellEntry } from '@/data/compendium/types';
import { formatModifier } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { Button } from '@/features/ui/primitives';
import { buttonClass } from '@/features/ui/styles';
import { useUrlSearchState } from '@/features/ui/useUrlSearchState';
import { Link } from '@/i18n/path';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleHomebrew';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { BookSpells, type BookRow } from './BookSpells';
import { editionSpells, englishName, grantedSpells, onSpellList } from './casting';
import {
  bookKeep,
  bookSummary,
  useBookContext,
  useSpellbookCatalog,
  useVisibleSpellbookCatalog,
  type ClassContext,
} from './catalog';
import { ClassSpellList } from './ClassSpellList';
import type { Spellbook } from './model';
import { SpellbookDataNotice } from './SpellbookDataNotice';
import { SpellbookDialog } from './SpellbookDialog';
import { SpellSlotsPanel } from './SpellSlotsPanel';
import { useSpellbookStore } from './store';
import { ShareButton } from '@/features/share/ShareButton';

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

interface CasterCounts {
  cantrips: number;
  leveled: number;
  prepared: number;
}

function CasterStats({
  caster,
  counts,
  proficiency,
}: {
  caster: ClassContext;
  counts: CasterCounts;
  proficiency: boolean;
}) {
  const { t } = useT();
  const profile = caster.profile!;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="stat-tile">
        <span className="stat-tile-label">{t('spellbook.stats.saveDc')}</span>
        <span className="stat-tile-value">{profile.saveDc}</span>
      </div>
      <div className="stat-tile">
        <span className="stat-tile-label">{t('spellbook.stats.attack')}</span>
        <span className="stat-tile-value">{formatModifier(profile.attackBonus)}</span>
      </div>
      {proficiency && (
        <div className="stat-tile">
          <span className="stat-tile-label">{t('spellbook.stats.proficiency')}</span>
          <span className="stat-tile-value">
            {formatModifier(profile.proficiencyBonus)}
          </span>
        </div>
      )}
      <div className="stat-tile">
        <span className="stat-tile-label">
          {t(`character.sheet.abilities.${profile.ability}`)}
        </span>
        <span className="stat-tile-value">{formatModifier(caster.entry.modifier)}</span>
      </div>
      {profile.cantrips > 0 && (
        <Counter
          label={t('spellbook.stats.cantrips')}
          count={counts.cantrips}
          max={profile.cantrips}
        />
      )}
      {profile.spellbookSize !== null && (
        <Counter
          label={t('spellbook.stats.inBook')}
          count={counts.leveled}
          max={profile.spellbookSize}
        />
      )}
      <Counter
        label={t(
          profile.kind === 'known' ? 'spellbook.stats.known' : 'spellbook.stats.prepared',
        )}
        count={counts.prepared}
        max={profile.limit}
      />
    </div>
  );
}

function listsSpell(caster: ClassContext, spell: SpellEntry): boolean {
  return onSpellList(
    spell,
    caster.profile!.listClass,
    englishName(caster.cls!),
    caster.subclassName,
    caster.profile!.spellList,
  );
}

function SpellbookView({ book }: { book: Spellbook }) {
  const { t, locale } = useT();
  const { status, catalog, retry } = useSpellbookCatalog();
  const choices = useVisibleSpellbookCatalog(catalog, bookKeep(book));
  const context = useBookContext(catalog, book);
  const { params, update } = useUrlSearchState();
  const [editing, setEditing] = useState(false);
  const blocked = useSpellbookStore((state) => state.blocked);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const tab: Tab = params.get('tab') === 'list' ? 'list' : 'book';
  const { cls, casters, classes } = context;
  const multiclass = classes.length > 1;

  const edition = useMemo(
    () => (catalog ? editionSpells(catalog.spells, book.edition) : []),
    [catalog, book.edition],
  );
  const choiceIds = useMemo(
    () => new Set(choices?.spells.map((spell) => spell.id)),
    [choices],
  );
  const byId = useMemo(
    () => new Map(catalog?.spells.map((spell) => [spell.id, spell]) ?? []),
    [catalog],
  );
  const granted = useMemo(() => {
    if (!catalog) return [];
    const seen = new Set<string>();
    const result: Array<{ spell: SpellEntry; label: string }> = [];
    for (const item of classes) {
      if (!item.cls) continue;
      for (const { spell, origin } of grantedSpells(
        item.cls,
        item.subclass,
        { level: item.entry.level, edition: book.edition },
        catalog.spells,
      )) {
        if (seen.has(spell.id)) continue;
        seen.add(spell.id);
        result.push({
          spell,
          label: origin === 'class' ? item.label : item.localizedSubclass!,
        });
      }
    }
    return result;
  }, [catalog, classes, book.edition]);
  const active = useMemo(
    () => granted.filter(({ spell }) => !book.hiddenGranted.includes(spell.id)),
    [granted, book.hiddenGranted],
  );
  const grantedIds = useMemo(
    () => new Set(active.map(({ spell }) => spell.id)),
    [active],
  );
  const lists = useMemo(
    () =>
      casters.map((caster) => ({
        classId: caster.entry.classId,
        label: caster.label,
        maxSpellLevel: caster.profile!.maxSpellLevel,
        spells: edition.filter(
          (spell) =>
            grantedIds.has(spell.id) ||
            ((choiceIds.has(spell.id) || isFumbleHomebrew(caster.cls!)) &&
              listsSpell(caster, spell)),
        ),
      })),
    [casters, edition, grantedIds, choiceIds],
  );
  const casterById = new Map(casters.map((caster) => [caster.entry.classId, caster]));

  const rows: BookRow[] = [
    ...active.map(({ spell, label }) => ({
      id: spell.id,
      name: spell.name,
      level: spell.level,
      entry: spell,
      own: book.spells.find((item) => item.id === spell.id),
      granted: label,
      offList: false,
      extra: false,
      preparing: false,
      classLabel: undefined,
    })),
    ...book.spells
      .filter((spell) => !grantedIds.has(spell.id))
      .map((spell) => {
        const entry = byId.get(spell.id);
        const caster = casterById.get(spell.classId);
        return {
          id: spell.id,
          name: entry?.name ?? spell.name,
          level: entry?.level ?? spell.level,
          entry,
          own: spell,
          granted: undefined,
          offList:
            status === 'ready' &&
            Boolean(caster) &&
            (!entry || !listsSpell(caster!, entry)),
          extra: spell.classId === '',
          extraSource: spell.classId === '' ? spell.source : undefined,
          preparing: caster?.profile!.kind === 'prepared',
          classLabel: multiclass ? caster?.label : undefined,
        };
      }),
  ];
  const counts = (classId: string): CasterCounts => {
    const own = rows.filter((row) => !row.granted && row.own?.classId === classId);
    const leveled = own.filter((row) => row.level > 0);
    return {
      cantrips: own.length - leveled.length,
      leveled: leveled.length,
      prepared:
        casterById.get(classId)?.profile!.kind === 'known'
          ? leveled.length
          : leveled.filter((row) => row.own?.prepared).length,
    };
  };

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
          <LinkedCharacters bookId={book.id} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          {rows.length > 0 && (
            <Link
              to={{
                pathname: '/spell-cards',
                search: `spells=${[...rows]
                  .sort(
                    (a, b) => a.level - b.level || a.name.localeCompare(b.name, locale),
                  )
                  .map((row) => row.id)
                  .join(',')}`,
              }}
              className={buttonClass({ className: 'w-full sm:w-auto' })}
            >
              <SquareStack size={16} aria-hidden="true" /> {t('spellbook.printCards')}
            </Link>
          )}
          <Button disabled={blocked} onClick={() => setEditing(true)}>
            <Pencil size={16} aria-hidden="true" /> {t('spellbook.edit')}
          </Button>
          <ShareButton entry={{ kind: 'spellbook', data: book }} />
        </div>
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
          ) : casters.length === 0 ? (
            <p className="notice notice-warning">{t('spellbook.noCasting')}</p>
          ) : (
            <>
              {classes.some((item) => !item.cls) && (
                <p role="alert" className="notice notice-warning">
                  {t('spellbook.multiclass.missing')}
                </p>
              )}
              {multiclass ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="stat-tile">
                      <span className="stat-tile-label">
                        {t('spellbook.stats.characterLevel')}
                      </span>
                      <span className="stat-tile-value">{context.characterLevel}</span>
                    </div>
                    <div className="stat-tile">
                      <span className="stat-tile-label">
                        {t('spellbook.stats.proficiency')}
                      </span>
                      <span className="stat-tile-value">
                        {formatModifier(context.proficiencyBonus)}
                      </span>
                    </div>
                  </div>
                  {casters.map((caster) => (
                    <section
                      key={caster.entry.classId}
                      aria-label={caster.label}
                      className="flex flex-col gap-3"
                    >
                      <h2 className="panel-title">
                        {t('spellbook.classLevel', {
                          name: caster.label,
                          level: caster.entry.level,
                        })}
                      </h2>
                      <CasterStats
                        caster={caster}
                        counts={counts(caster.entry.classId)}
                        proficiency={false}
                      />
                    </section>
                  ))}
                </>
              ) : (
                <CasterStats
                  caster={casters[0]!}
                  counts={counts(casters[0]!.entry.classId)}
                  proficiency
                />
              )}
              <SpellSlotsPanel book={book} context={context} />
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
                  onBrowse={() => selectTab('list', true)}
                />
              ) : lists.length > 0 ? (
                <ClassSpellList book={book} lists={lists} grantedIds={grantedIds} />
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
            multiclass: book.multiclass,
          }}
          catalog={choices}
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

function LinkedCharacters({ bookId }: { bookId: string }) {
  const { t } = useT();
  const characters = useCharacterStore((state) => state.characters);
  const linked = Object.values(characters).filter(
    (character) => character.spellbookId === bookId,
  );
  if (linked.length === 0) return null;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-ink-300">
      {t('spellbook.linkedCharacters')}
      {linked.map((character) => (
        <Link
          key={character.id}
          to={`/character/${character.id}`}
          className="text-arcane-300 underline underline-offset-4 hover:text-arcane-200"
        >
          {character.name.trim() || t('character.unnamed')}
        </Link>
      ))}
    </p>
  );
}
