import { useMemo, useState } from 'react';
import { BookOpen, Copy, Plus, Trash2, Upload } from 'lucide-react';
import { normalizeSearchText } from '@/data/compendium/searchText';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button, IconButton, SearchField } from '@/features/ui/primitives';
import { buttonClass, panelClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { bookSummary, useSpellbookCatalog, useVisibleSpellbookCatalog } from './catalog';
import type { Spellbook, SpellbookSettings } from './model';
import { SpellbookDataNotice } from './SpellbookDataNotice';
import { SpellbookDialog } from './SpellbookDialog';
import { useSpellbookStore } from './store';

export function SpellbookListPage() {
  const { t, locale } = useT();
  useSeo(t('seo.pageTitles.spellbooks'), t('seo.pageDescriptions.spellbooks'));
  const navigate = useNavigate();
  const books = useSpellbookStore((state) => state.data.books);
  const deleted = useSpellbookStore((state) => state.deleted);
  const blocked = useSpellbookStore((state) => state.blocked);
  const { status, catalog, retry } = useSpellbookCatalog();
  const choices = useVisibleSpellbookCatalog(catalog);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<{ text: string; undo: boolean } | null>(null);

  const filtered = useMemo(() => {
    const term = normalizeSearchText(query.trim());
    if (!term) return books;
    return books.filter((book) =>
      [book.name, bookSummary(book, catalog, t)].some((value) =>
        normalizeSearchText(value).includes(term),
      ),
    );
  }, [books, query, catalog, t]);

  const create = (settings: SpellbookSettings) => {
    const id = useSpellbookStore.getState().create(settings);
    if (id) navigate(`/spellbooks/${id}`);
  };

  const displayName = (book: Spellbook) => book.name.trim() || t('spellbook.defaultName');

  const remove = async (book: Spellbook) => {
    const ok = await confirmDialog(
      t('spellbook.list.deleteConfirm', { name: displayName(book) }),
      { tone: 'danger', confirmLabel: t('common.delete'), initialFocus: 'cancel' },
    );
    if (!ok) return;
    useSpellbookStore.getState().remove(book.id);
    setMessage({
      text: t('spellbook.list.deleted', { name: displayName(book) }),
      undo: true,
    });
  };

  const undo = () => {
    const id = useSpellbookStore.getState().undoRemove();
    if (!id) return;
    setMessage({ text: t('spellbook.list.restored'), undo: false });
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-spellbook-open="${id}"]`)?.focus(),
    );
  };

  const duplicate = (book: Spellbook) => {
    const id = useSpellbookStore
      .getState()
      .duplicate(book.id, t('spellbook.list.copyName', { name: displayName(book) }));
    if (!id) return;
    setMessage({
      text: t('spellbook.list.duplicated', { name: displayName(book) }),
      undo: false,
    });
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-spellbook-open="${id}"]`)?.focus(),
    );
  };

  return (
    <div className="page-shell">
      <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{t('spellbook.title')}</h1>
          <p className="page-description">{t('spellbook.description')}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Link to="/data" className={buttonClass({ className: 'w-full sm:w-auto' })}>
            <Upload size={16} aria-hidden="true" /> {t('spellbook.list.transfer')}
          </Link>
          <Button
            className="order-first w-full sm:order-none sm:w-auto"
            variant="primary"
            disabled={blocked}
            onClick={() => setCreating(true)}
          >
            <Plus size={16} aria-hidden="true" /> {t('spellbook.newBook')}
          </Button>
        </div>
      </header>

      <SpellbookDataNotice />

      {message && (
        <div
          role="status"
          className="notice notice-success mb-6 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{message.text}</span>
          {message.undo && deleted && (
            <Button size="sm" onClick={undo}>
              {t('spellbook.undo')}
            </Button>
          )}
        </div>
      )}

      {books.length === 0 ? (
        <div className="empty-state">{t('spellbook.list.empty')}</div>
      ) : (
        <>
          <section className="catalog-toolbar" aria-label={t('spellbook.list.toolbar')}>
            <SearchField
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onClear={() => setQuery('')}
              label={t('spellbook.list.searchLabel')}
              clearLabel={t('common.clearSearch')}
              placeholder={t('spellbook.list.searchPlaceholder')}
            />
            <p role="status" className="text-sm text-ink-300">
              {t('spellbook.list.resultCount', {
                count: filtered.length,
                total: books.length,
              })}
            </p>
          </section>
          {filtered.length === 0 ? (
            <div className="empty-state flex flex-col items-center gap-3">
              <p>{t('spellbook.list.noMatches')}</p>
              <Button size="sm" onClick={() => setQuery('')}>
                {t('common.clearSearch')}
              </Button>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((book) => {
                const name = displayName(book);
                return (
                  <li key={book.id} className="min-w-0">
                    <article
                      className={panelClass(
                        'flex h-full min-w-0 flex-col gap-3 p-4 transition-colors duration-150 hover:border-arcane-500 hover:bg-ink-800',
                      )}
                    >
                      <button
                        type="button"
                        data-spellbook-open={book.id}
                        onClick={() => navigate(`/spellbooks/${book.id}`)}
                        className="flex min-w-0 items-start gap-3 rounded-lg text-left"
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-ink-700 bg-ink-950">
                          <BookOpen
                            className="text-arcane-300"
                            size={22}
                            aria-hidden="true"
                          />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="font-display text-lg font-semibold text-ink-50 [overflow-wrap:anywhere]">
                            {name}
                          </span>
                          <span className="text-sm text-ink-300 [overflow-wrap:anywhere]">
                            {bookSummary(book, catalog, t)}
                          </span>
                          <span className="text-xs text-ink-400">
                            {t('spellbook.list.spellCount', {
                              count: book.spells.length,
                            })}
                            {' - '}
                            {t('spellbook.list.updated', {
                              date: new Date(book.updatedAt).toLocaleDateString(locale),
                            })}
                          </span>
                        </span>
                      </button>
                      <div className="mt-auto flex flex-wrap justify-end gap-1">
                        <IconButton
                          label={t('spellbook.list.duplicateLabel', { name })}
                          variant="ghost"
                          size="sm"
                          disabled={blocked}
                          onClick={() => duplicate(book)}
                        >
                          <Copy size={16} aria-hidden="true" />
                        </IconButton>
                        <IconButton
                          label={t('spellbook.list.deleteLabel', { name })}
                          variant="ghost"
                          size="sm"
                          className="hover:text-red-300"
                          disabled={blocked}
                          onClick={() => void remove(book)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </IconButton>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {creating && (
        <SpellbookDialog
          title={t('spellbook.form.createTitle')}
          submitLabel={t('spellbook.form.create')}
          initial={{
            name: '',
            edition: '2024',
            classId: '',
            subclass: '',
            level: 1,
            modifier: 3,
            multiclass: [],
          }}
          catalog={choices}
          status={status}
          retry={retry}
          onSubmit={create}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
