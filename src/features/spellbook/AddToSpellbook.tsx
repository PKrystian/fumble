import { useId, useMemo, useState, type FormEvent } from 'react';
import { BookPlus } from 'lucide-react';
import type { SpellEntry } from '@/data/compendium/types';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import {
  bookContext,
  bookVersion,
  defaultClassFor,
  useSpellbookCatalog,
} from './catalog';
import type { Spellbook } from './model';
import { useSpellbookStore } from './store';

function AddDialog({
  spell,
  books,
  initialId,
  onAdded,
  onClose,
}: {
  spell: SpellEntry;
  books: Spellbook[];
  initialId: string;
  onAdded: (book: Spellbook, name: string) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const bookFieldId = useId();
  const classFieldId = useId();
  const { status, catalog, retry } = useSpellbookCatalog();
  const [bookId, setBookId] = useState(initialId);
  const [classChoice, setClassChoice] = useState<string | null>(null);
  const book = books.find((item) => item.id === bookId) ?? books[0]!;
  const version = bookVersion(spell, book, catalog);
  const context = useMemo(() => bookContext(catalog, book), [catalog, book]);
  const owned = book.spells.find((item) => item.id === version.id);
  const classId =
    owned?.classId ?? classChoice ?? defaultClassFor(version, book, catalog);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (owned || status !== 'ready') return;
    const added = useSpellbookStore.getState().addSpell(book.id, {
      id: version.id,
      name: version.name,
      level: version.level,
      prepared: false,
      classId,
    });
    if (added) onAdded(book, version.name);
  };

  return (
    <FormDialog
      title={t('spellbook.add.title', { name: spell.name })}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={status !== 'ready' || Boolean(owned)}
          >
            {t('spellbook.add.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={bookFieldId} className="field-label">
            {t('spellbook.add.book')}
          </label>
          <Select
            id={bookFieldId}
            data-dialog-focus
            value={book.id}
            onChange={(event) => {
              setBookId(event.target.value);
              setClassChoice(null);
            }}
          >
            {books.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name.trim() || t('spellbook.defaultName')}
              </option>
            ))}
          </Select>
        </div>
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
          <>
            <div className="flex min-w-0 flex-col gap-1 text-sm">
              <label htmlFor={classFieldId} className="field-label">
                {t('spellbook.add.class')}
              </label>
              <Select
                id={classFieldId}
                value={classId}
                disabled={Boolean(owned)}
                onChange={(event) => setClassChoice(event.target.value)}
              >
                {context.casters.map((caster) => (
                  <option key={caster.entry.classId} value={caster.entry.classId}>
                    {caster.label}
                  </option>
                ))}
                <option value="">{t('spellbook.add.extra')}</option>
              </Select>
              <span className="text-xs text-ink-400">
                {t(classId ? 'spellbook.add.classHint' : 'spellbook.add.extraHint')}
              </span>
            </div>
            {version.id !== spell.id && (
              <p className="text-sm text-ink-300">
                {t('spellbook.add.edition', {
                  edition: t(`spellbook.editions.${book.edition}`),
                })}
              </p>
            )}
            {owned && (
              <p role="status" className="notice">
                {t('spellbook.add.owned')}
              </p>
            )}
          </>
        )}
      </form>
    </FormDialog>
  );
}

export function AddToSpellbook({ spell }: { spell: SpellEntry }) {
  const { t } = useT();
  const books = useSpellbookStore((state) => state.data.books);
  const activeId = useSpellbookStore((state) => state.data.activeId);
  const blocked = useSpellbookStore((state) => state.blocked);
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<{ id: string; text: string } | null>(null);

  if (blocked || books.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button onClick={() => setOpen(true)}>
          <BookPlus size={16} aria-hidden="true" />
          {t('spellbook.add.open')}
        </Button>
      </div>
      <div role="status" className="min-h-0 text-sm">
        {added && (
          <span className="text-ink-300">
            {added.text}{' '}
            <Link to={`/spellbooks/${added.id}`} className="document-link">
              {t('spellbook.add.openBook')}
            </Link>
          </span>
        )}
      </div>
      {open && (
        <AddDialog
          spell={spell}
          books={books}
          initialId={
            books.some((book) => book.id === activeId) ? activeId! : books[0]!.id
          }
          onAdded={(book, name) => {
            setOpen(false);
            setAdded({
              id: book.id,
              text: t('spellbook.add.done', {
                name,
                book: book.name.trim() || t('spellbook.defaultName'),
              }),
            });
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
