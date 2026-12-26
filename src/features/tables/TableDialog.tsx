import { useId, useState, type FormEvent } from 'react';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, TextInput } from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { DESCRIPTION_LIMIT, isDice, NAME_LIMIT, rangesShifted } from './model';

export interface TableSettings {
  name: string;
  dice: string;
  description: string;
  rows: string;
}

export function TableDialog({
  title,
  submitLabel,
  initial,
  withRows,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel: string;
  initial: TableSettings;
  withRows?: boolean;
  onSubmit: (settings: TableSettings) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const formId = useId();
  const nameId = useId();
  const diceId = useId();
  const diceHint = useId();
  const descriptionId = useId();
  const rowsId = useId();
  const [settings, setSettings] = useState(initial);
  const diceValid = isDice(settings.dice);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!diceValid) return;
    onSubmit({ ...settings, name: settings.name.trim(), dice: settings.dice.trim() });
  };

  return (
    <FormDialog
      draft={settings}
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={formId} variant="primary" disabled={!diceValid}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={nameId} className="field-label">
              {t('tables.form.name')}
            </label>
            <TextInput
              id={nameId}
              data-dialog-focus
              value={settings.name}
              maxLength={NAME_LIMIT}
              placeholder={t('tables.untitled')}
              onChange={(event) => setSettings({ ...settings, name: event.target.value })}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={diceId} className="field-label">
              {t('tables.form.dice')}
            </label>
            <TextInput
              id={diceId}
              value={settings.dice}
              placeholder={t('tables.form.dicePlaceholder')}
              aria-invalid={!diceValid || undefined}
              aria-describedby={diceHint}
              onChange={(event) => setSettings({ ...settings, dice: event.target.value })}
            />
          </div>
        </div>
        <p
          id={diceHint}
          className={`text-xs ${diceValid ? 'text-ink-400' : 'text-red-300'}`}
        >
          {t(diceValid ? 'tables.form.diceHint' : 'tables.form.diceInvalid')}
        </p>
        <div className="flex min-w-0 flex-col gap-1 text-sm">
          <label htmlFor={descriptionId} className="field-label">
            {t('tables.form.description')}
          </label>
          <textarea
            id={descriptionId}
            className={inputClass('resize-y')}
            rows={2}
            maxLength={DESCRIPTION_LIMIT}
            value={settings.description}
            onChange={(event) =>
              setSettings({ ...settings, description: event.target.value })
            }
          />
        </div>
        {withRows && (
          <div className="flex min-w-0 flex-col gap-1 text-sm">
            <label htmlFor={rowsId} className="field-label">
              {t('tables.form.rows')}
            </label>
            <textarea
              id={rowsId}
              className={inputClass('resize-y font-mono')}
              rows={8}
              value={settings.rows}
              placeholder={t('tables.form.rowsPlaceholder')}
              onChange={(event) => setSettings({ ...settings, rows: event.target.value })}
            />
            <span className="text-xs text-ink-400">{t('tables.form.rowsHint')}</span>
            {rangesShifted(settings.rows, settings.dice) && (
              <p role="status" className="notice text-xs">
                {t('tables.form.rowsShifted')}
              </p>
            )}
          </div>
        )}
      </form>
    </FormDialog>
  );
}
