import { useId, useState, type FormEvent } from 'react';
import type { Character } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { characterLabel } from '@/features/statgen/model';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { appendNotes } from './lifegen';

export function AddToNotesDialog({
  text,
  onAdded,
  onClose,
}: {
  text: string;
  onAdded: (character: Character) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const selectId = useId();
  const characters = useCharacterStore((state) => state.characters);
  const order = useCharacterStore((state) => state.order);
  const list = order.flatMap((id) => (characters[id] ? [characters[id]] : []));
  const [chosen, setChosen] = useState(list[0]?.id ?? '');
  const character = characters[chosen];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!character) return;
    useCharacterStore
      .getState()
      .updateCharacter(character.id, { notes: appendNotes(character.notes, text) });
    onAdded(character);
  };

  return (
    <FormDialog
      draft={chosen}
      title={t('backstory.notes.title')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!character}>
            {t('backstory.notes.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {list.length === 0 ? (
          <p className="text-sm text-ink-300">{t('statgen.apply.noCharacters')}</p>
        ) : (
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={selectId} className="field-label">
              {t('statgen.apply.character')}
            </label>
            <Select
              id={selectId}
              data-dialog-focus
              value={chosen}
              onChange={(event) => setChosen(event.target.value)}
            >
              {list.map((item) => (
                <option key={item.id} value={item.id}>
                  {characterLabel(item, t)}
                </option>
              ))}
            </Select>
          </div>
        )}
        {character && (
          <p className="text-sm text-ink-300">
            {t('backstory.notes.hint', { name: characterLabel(character, t) })}
          </p>
        )}
      </form>
    </FormDialog>
  );
}
