import { useId, useState, type FormEvent } from 'react';
import { NumberField } from '@/features/character/fields';
import { useCharacterStore } from '@/features/character/store';
import { characterLabel } from '@/features/statgen/model';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import { BASTION_NAME_LIMIT, LEVEL_RANGE, type BastionSettings } from './model';

export function BastionDialog({
  title,
  submitLabel,
  initial,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel: string;
  initial: BastionSettings;
  onSubmit: (settings: BastionSettings) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const nameId = useId();
  const characterId = useId();
  const characters = useCharacterStore((state) => state.characters);
  const order = useCharacterStore((state) => state.order);
  const list = order.flatMap((id) => (characters[id] ? [characters[id]] : []));
  const [settings, setSettings] = useState(initial);
  const linked = characters[settings.characterId];
  const characterLevel =
    linked && linked.level >= LEVEL_RANGE.min
      ? Math.min(linked.level, LEVEL_RANGE.max)
      : null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({ ...settings, name: settings.name.trim() });
  };

  return (
    <FormDialog
      draft={settings}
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
            {t('bastion.form.name')}
          </label>
          <TextInput
            id={nameId}
            data-dialog-focus
            value={settings.name}
            maxLength={BASTION_NAME_LIMIT}
            placeholder={t('bastion.defaultName')}
            onChange={(event) => setSettings({ ...settings, name: event.target.value })}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={characterId} className="field-label">
            {t('bastion.form.character')}
          </label>
          <Select
            id={characterId}
            value={linked ? settings.characterId : ''}
            onChange={(event) => {
              const next = characters[event.target.value];
              setSettings({
                ...settings,
                characterId: event.target.value,
                ...(next && next.level >= LEVEL_RANGE.min
                  ? { level: Math.min(next.level, LEVEL_RANGE.max) }
                  : {}),
              });
            }}
          >
            <option value="">{t('bastion.form.noCharacter')}</option>
            {list.map((item) => (
              <option key={item.id} value={item.id}>
                {characterLabel(item, t)}
              </option>
            ))}
          </Select>
        </div>
        <NumberField
          label={t('bastion.form.level')}
          value={settings.level}
          min={LEVEL_RANGE.min}
          max={LEVEL_RANGE.max}
          onChange={(level) => setSettings({ ...settings, level })}
          hint={
            characterLevel !== null && characterLevel !== settings.level
              ? t('bastion.form.characterLevel', { level: characterLevel })
              : t('bastion.form.levelHint')
          }
        />
      </form>
    </FormDialog>
  );
}
