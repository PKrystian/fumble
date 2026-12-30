import { useEffect, useId, useRef, useState } from 'react';
import { NotebookPen, Star, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { inputClass, panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { bookmarkKey, NOTE_MAX, type BookmarkTarget } from './model';
import { useBookmark, useBookmarkStore } from './store';

export function FavoriteButton({ target }: { target: BookmarkTarget }) {
  const { t } = useT();
  const bookmark = useBookmark(target.category, target.id);
  const [failed, setFailed] = useState(false);
  const favorite = bookmark?.favorite === true;
  return (
    <>
      <Button
        size="sm"

        aria-pressed={favorite}
        aria-label={t(favorite ? 'bookmarks.favorited' : 'bookmarks.favorite')}
        title={t(favorite ? 'bookmarks.favorited' : 'bookmarks.favorite')}
        onClick={() => setFailed(!useBookmarkStore.getState().toggleFavorite(target))}
      >
        <Star
          size={16}
          aria-hidden="true"
          className={favorite ? 'fill-current text-amber-300' : undefined}
        />
      </Button>
      {failed && (
        <p role="alert" className="notice notice-error w-full">
          {t('bookmarks.full')}
        </p>
      )}
    </>
  );
}

export function NoteButton({
  target,
  onOpen,
}: {
  target: BookmarkTarget;
  onOpen: () => void;
}) {
  const { t } = useT();
  const bookmark = useBookmark(target.category, target.id);
  if (bookmark?.note) return null;
  return (
    <Button
      size="sm"
      aria-label={t('bookmarks.addNote')}
      title={t('bookmarks.addNote')}
      onClick={onOpen}
    >
      <NotebookPen size={16} aria-hidden="true" />
    </Button>
  );
}

const readNote = (category: string, id: string) =>
  useBookmarkStore.getState().bookmarks[bookmarkKey(category, id)]?.note ?? '';

export function EntryNote({
  target,
  editing,
  onEditingChange,
}: {
  target: BookmarkTarget;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
}) {
  const { t } = useT();
  const id = useId();
  const note = useBookmark(target.category, target.id)?.note ?? '';
  const [draft, setDraft] = useState(note);
  const [failed, setFailed] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  const original = useRef(note);
  const { category, id: entryId } = target;

  useEffect(() => {
    if (!editing) return;
    const stored = readNote(category, entryId);
    original.current = stored;
    setDraft(stored);
    setFailed(false);
    field.current?.focus();
  }, [editing, category, entryId]);

  if (!editing && !note) return null;

  const store = (value: string) => {
    const ok = useBookmarkStore.getState().setNote(target, value);
    setFailed(!ok);
    return ok;
  };
  const save = (value: string) => {
    if (store(value)) onEditingChange(false);
  };

  return (
    <section className={panelClass('mb-4 space-y-3 p-4')} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="panel-title">
        {t('bookmarks.noteTitle')}
      </h2>
      {editing ? (
        <>
          <label htmlFor={`${id}-note`} className="sr-only">
            {t('bookmarks.noteLabel', { name: target.name })}
          </label>
          <textarea
            ref={field}
            id={`${id}-note`}
            rows={6}
            className={inputClass('resize-y')}
            maxLength={NOTE_MAX}
            aria-describedby={`${id}-hint`}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              store(event.target.value);
            }}
          />
          <p id={`${id}-hint`} className="text-xs text-ink-400">
            {t('bookmarks.noteHint', { count: draft.length, max: NOTE_MAX })}
          </p>
          {failed && (
            <p role="alert" className="notice notice-error">
              {t('bookmarks.full')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => save(original.current)}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" variant="primary" onClick={() => save(draft)}>
              {t('common.save')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="whitespace-pre-wrap text-sm text-ink-100 [overflow-wrap:anywhere]">
            {note}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onEditingChange(true)}>
              <Pencil size={16} aria-hidden="true" /> {t('bookmarks.editNote')}
            </Button>
            <Button variant="danger" size="sm" onClick={() => save('')}>
              <Trash2 size={16} aria-hidden="true" /> {t('bookmarks.deleteNote')}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
