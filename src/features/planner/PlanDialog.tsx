import { useId, useState, type FormEvent } from 'react';
import type { ClassEntry } from '@/data/compendium/types';
import { NumberField } from '@/features/character/fields';
import {
  ownShape,
  abilityModifier,
  abilityScore,
  clamp,
} from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { characterLabel } from '@/features/statgen/model';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import {
  CON_RANGE,
  matchingClass,
  NAME_LIMIT,
  planStart,
  type PlanSettings,
  type PlanStart,
} from './model';

export function PlanDialog({
  title,
  submitLabel,
  initial,
  classOptions,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel: string;
  initial: PlanSettings;
  classOptions?: (edition: PlanSettings['edition']) => ClassEntry[];
  onSubmit: (settings: PlanSettings, classId: string, start?: PlanStart) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const nameId = useId();
  const editionId = useId();
  const characterId = useId();
  const classId = useId();
  const characters = useCharacterStore((state) => state.characters);
  const order = useCharacterStore((state) => state.order);
  const list = order.flatMap((id) => (characters[id] ? [characters[id]] : []));
  const [settings, setSettings] = useState(initial);
  const options = classOptions?.(settings.edition) ?? [];
  const [chosen, setChosen] = useState('');
  const firstClass =
    options.find((item) => item.id === chosen)?.id ?? options[0]?.id ?? '';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const character = characters[settings.characterId];
    const start = classOptions && character && planStart(character, options, firstClass);
    onSubmit(
      { ...settings, name: settings.name.trim() },
      firstClass,
      ...(start ? [start] : []),
    );
  };

  const pickCharacter = (id: string) => {
    const character = characters[id];
    if (!character || !classOptions) {
      setSettings({ ...settings, characterId: id });
      return;
    }
    const edition = character.edition ?? settings.edition;
    setSettings({
      ...settings,
      characterId: id,
      name: settings.name.trim() ? settings.name : character.name.slice(0, NAME_LIMIT),
      edition,
      con: clamp(
        abilityModifier(abilityScore(ownShape(character), 'con')),
        CON_RANGE.min,
        CON_RANGE.max,
      ),
    });
    const own = matchingClass(classOptions(edition), character.className);
    if (own) setChosen(own.id);
  };

  return (
    <FormDialog
      draft={[settings, chosen]}
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary">
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={nameId} className="field-label">
            {t('planner.form.name')}
          </label>
          <TextInput
            id={nameId}
            data-dialog-focus
            value={settings.name}
            maxLength={NAME_LIMIT}
            placeholder={t('planner.untitled')}
            onChange={(event) => setSettings({ ...settings, name: event.target.value })}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={editionId} className="field-label">
              {t('planner.form.edition')}
            </label>
            <Select
              id={editionId}
              value={settings.edition}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  edition: event.target.value as PlanSettings['edition'],
                })
              }
            >
              <option value="2024">{t('spellbook.editions.2024')}</option>
              <option value="2014">{t('spellbook.editions.2014')}</option>
            </Select>
          </div>
          {classOptions && (
            <div className="flex min-w-0 flex-col gap-1 text-sm">
              <label htmlFor={classId} className="field-label">
                {t('planner.form.class')}
              </label>
              <Select
                id={classId}
                value={firstClass}
                onChange={(event) => setChosen(event.target.value)}
              >
                {options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={characterId} className="field-label">
              {t('planner.form.character')}
            </label>
            <Select
              id={characterId}
              value={characters[settings.characterId] ? settings.characterId : ''}
              onChange={(event) => pickCharacter(event.target.value)}
            >
              <option value="">{t('planner.form.noCharacter')}</option>
              {list.map((item) => (
                <option key={item.id} value={item.id}>
                  {characterLabel(item, t)}
                </option>
              ))}
            </Select>
          </div>
          <NumberField
            label={t('planner.form.con')}
            value={settings.con}
            min={CON_RANGE.min}
            max={CON_RANGE.max}
            onChange={(con) => setSettings({ ...settings, con })}
          />
        </div>
      </form>
    </FormDialog>
  );
}
