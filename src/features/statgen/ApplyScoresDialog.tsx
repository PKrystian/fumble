import { useId, useState, type FormEvent } from 'react';
import { ABILITY_KEYS, type Character } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { characterLabel, type Scores } from './model';

export function ApplyScoresDialog({
  scores,
  fixed,
  onApplied,
  onClose,
}: {
  scores: Scores;
  fixed?: { character: Character; apply: (scores: Scores) => void };
  onApplied: (character: Character, previous: Scores) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const selectId = useId();
  const characters = useCharacterStore((state) => state.characters);
  const order = useCharacterStore((state) => state.order);
  const list = order.flatMap((id) => (characters[id] ? [characters[id]] : []));
  const [chosen, setChosen] = useState(list[0]?.id ?? '');
  const character = fixed?.character ?? characters[chosen];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!character) return;
    const previous = { ...character.abilities };
    if (fixed) fixed.apply({ ...scores });
    else
      useCharacterStore
        .getState()
        .updateCharacter(character.id, { abilities: { ...scores } });
    onApplied(character, previous);
  };

  return (
    <FormDialog
      title={t('statgen.apply.title')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!character}>
            {t('statgen.apply.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {!fixed &&
          (list.length === 0 ? (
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
          ))}
        {character && (
          <>
            <p className="text-sm text-ink-300">
              {t('statgen.apply.hint', { name: characterLabel(character, t) })}
            </p>
            <div
              tabIndex={0}
              role="region"
              aria-label={t('statgen.apply.preview')}
              className="table-scroll"
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">{t('statgen.table.ability')}</th>
                    <th scope="col">{t('statgen.apply.current')}</th>
                    <th scope="col">{t('statgen.apply.new')}</th>
                  </tr>
                </thead>
                <tbody>
                  {ABILITY_KEYS.map((key) => (
                    <tr key={key}>
                      <th scope="row" className="font-medium">
                        {t(`character.sheet.abilities.${key}`)}
                      </th>
                      <td>{character.abilities[key]}</td>
                      <td
                        className={
                          character.abilities[key] === scores[key]
                            ? undefined
                            : 'font-semibold text-ink-50'
                        }
                      >
                        {scores[key]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </form>
    </FormDialog>
  );
}
