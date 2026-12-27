import { useId, useState, type FormEvent } from 'react';
import { X, Plus } from 'lucide-react';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, TextInput } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import type { Character } from './model';
import { FOLDER_MAX, TAG_LIMIT, TAG_MAX, addTags, cleanFolder, hasTag } from './organize';

export function OrganizeDialog({
  character,
  name,
  folders,
  tags: knownTags,
  onSave,
  onClose,
}: {
  character: Character;
  name: string;
  folders: string[];
  tags: string[];
  onSave: (patch: Pick<Character, 'folder' | 'tags'>) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const id = useId();
  const [folder, setFolder] = useState(character.folder);
  const [tags, setTags] = useState(character.tags);
  const [draft, setDraft] = useState('');
  const full = tags.length >= TAG_LIMIT;

  const commitDraft = () => {
    if (!draft.trim()) return;
    setTags((current) => addTags(current, draft));
    setDraft('');
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({ folder: cleanFolder(folder), tags: addTags(tags, draft) });
  };

  return (
    <FormDialog
      draft={[folder, tags, draft]}
      title={t('character.organize.title', { name })}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={id} variant="primary">
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-1">
          <span className="field-label">{t('character.organize.folder')}</span>
          <TextInput
            data-dialog-focus
            list={`${id}-folders`}
            maxLength={FOLDER_MAX}
            value={folder}
            placeholder={t('character.organize.folderPlaceholder')}
            onChange={(event) => setFolder(event.target.value)}
          />
          <datalist id={`${id}-folders`}>
            {folders.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
        </label>
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-tag`} className="field-label">
            {t('character.organize.tags')}
          </label>
          {tags.length > 0 && (
            <ul
              className="flex flex-wrap gap-1.5"
              aria-label={t('character.organize.tags')}
            >
              {tags.map((tag) => (
                <li key={tag} className="badge border-arcane-500 pr-0.5 text-arcane-200">
                  <span>{tag}</span>
                  <button
                    type="button"
                    className="inline-flex size-6 items-center justify-center rounded-full hover:bg-ink-800"
                    aria-label={t('character.organize.removeTag', { tag })}
                    title={t('character.organize.removeTag', { tag })}
                    onClick={() =>
                      setTags((current) => current.filter((item) => item !== tag))
                    }
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <TextInput
              id={`${id}-tag`}
              className="min-w-0 flex-1"
              list={`${id}-tags`}
              maxLength={TAG_MAX * 4}
              disabled={full}
              value={draft}
              placeholder={t('character.organize.tagPlaceholder')}
              aria-describedby={`${id}-tag-hint`}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitDraft();
                }
              }}
            />
            <Button disabled={full || !draft.trim()} onClick={commitDraft}>
              <Plus size={16} aria-hidden="true" /> {t('character.organize.addTag')}
            </Button>
          </div>
          <datalist id={`${id}-tags`}>
            {knownTags
              .filter((tag) => !hasTag(tags, tag))
              .map((tag) => (
                <option key={tag} value={tag} />
              ))}
          </datalist>
          <p id={`${id}-tag-hint`} className="text-xs text-ink-400">
            {t(full ? 'character.organize.tagsFull' : 'character.organize.tagHint', {
              limit: TAG_LIMIT,
            })}
          </p>
        </div>
      </form>
    </FormDialog>
  );
}
