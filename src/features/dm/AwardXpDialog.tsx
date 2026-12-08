import { useId, useState, type FormEvent } from 'react';
import { clampXp, isDmCharacter, type Character } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';

function xpShare(total: number, count: number): number {
  return count > 0 ? Math.floor(total / count) : 0;
}

export function AwardXpDialog({
  total,
  onAwarded,
  onClose,
}: {
  total: number;
  onAwarded: (share: number, count: number) => void;
  onClose: () => void;
}) {
  const { t, locale } = useT();
  const formId = useId();
  const characters = useCharacterStore((state) => state.characters);
  const order = useCharacterStore((state) => state.order);
  const party = order.flatMap((id) => {
    const character = characters[id];
    return character && !isDmCharacter(character) ? [character] : [];
  });
  const [chosen, setChosen] = useState<string[]>(() => party.map((item) => item.id));
  const share = xpShare(total, chosen.length);
  const format = (xp: number) => xp.toLocaleString(locale);
  const name = (character: Character) => character.name.trim() || t('character.unnamed');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!chosen.length) return;
    const store = useCharacterStore.getState();
    for (const character of party.filter((item) => chosen.includes(item.id))) {
      store.updateCharacter(character.id, { xp: clampXp(character.xp + share) });
    }
    onAwarded(share, chosen.length);
  };

  return (
    <FormDialog
      title={t('encounter.award.title')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!chosen.length}>
            {t('encounter.award.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {party.length === 0 ? (
          <p className="text-sm text-ink-300">{t('encounter.award.noCharacters')}</p>
        ) : (
          <>
            <p className="text-sm text-ink-300" role="status">
              {t('encounter.award.summary', {
                total: format(total),
                share: format(share),
                count: chosen.length,
              })}
            </p>
            <fieldset className="space-y-2">
              <legend className="field-label">{t('encounter.award.characters')}</legend>
              {party.map((character, index) => (
                <label key={character.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-arcane-500"
                    data-dialog-focus={index === 0 ? true : undefined}
                    checked={chosen.includes(character.id)}
                    onChange={(event) =>
                      setChosen((current) =>
                        event.target.checked
                          ? [...current, character.id]
                          : current.filter((id) => id !== character.id),
                      )
                    }
                  />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {name(character)}
                  </span>
                  <span className="tabular-nums text-ink-400">
                    {t('encounter.award.current', { xp: format(character.xp) })}
                  </span>
                </label>
              ))}
            </fieldset>
          </>
        )}
      </form>
    </FormDialog>
  );
}
