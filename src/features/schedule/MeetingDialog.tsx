import { useId, useState } from 'react';
import { FormDialog } from '@/features/ui/FormDialog';
import { Button, Select, TextInput } from '@/features/ui/primitives';
import { inputClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import {
  REPEAT_LIMIT,
  REPEAT_STEPS,
  TEXT_LIMITS,
  isDate,
  isHours,
  type MeetingFields,
} from './model';

export function MeetingDialog({
  initial,
  campaigns,
  editing,
  onSave,
  onClose,
}: {
  initial: MeetingFields;
  campaigns: string[];
  editing: boolean;
  onSave: (fields: MeetingFields, step: number, count: number) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const id = useId();
  const [fields, setFields] = useState(initial);
  const [hours, setHours] = useState(initial.hours === null ? '' : String(initial.hours));
  const [step, setStep] = useState(0);
  const [count, setCount] = useState('4');
  const [attempted, setAttempted] = useState(false);
  const parsedHours = hours.trim() ? Number(hours.replace(',', '.')) : null;
  const parsedCount = Number(count);
  const errors = {
    date: !isDate(fields.date),
    hours: !isHours(parsedHours),
    count:
      step > 0 &&
      !(Number.isInteger(parsedCount) && parsedCount >= 2 && parsedCount <= REPEAT_LIMIT),
  };
  const set = (patch: Partial<MeetingFields>) => setFields({ ...fields, ...patch });
  const field = (key: keyof typeof errors) => ({
    id: id + '-' + key,
    'aria-invalid': (attempted && errors[key]) || undefined,
    'aria-describedby': attempted && errors[key] ? id + '-' + key + '-error' : undefined,
  });
  const error = (key: keyof typeof errors, message: string) =>
    attempted &&
    errors[key] && (
      <p id={id + '-' + key + '-error'} className="text-sm text-red-300">
        {message}
      </p>
    );
  const save = () => {
    setAttempted(true);
    const invalid = (Object.keys(errors) as (keyof typeof errors)[]).find(
      (key) => errors[key],
    );
    if (invalid) {
      document.getElementById(id + '-' + invalid)?.focus();
      return;
    }
    onSave(
      {
        ...fields,
        hours: parsedHours,
        title: fields.title.trim(),
        campaign: fields.campaign.trim(),
        place: fields.place.trim(),
      },
      step,
      step > 0 ? parsedCount : 1,
    );
  };

  return (
    <FormDialog
      draft={[fields, hours, step, count]}
      title={t(editing ? 'schedule.editTitle' : 'schedule.addTitle')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={save}>
            {t(editing ? 'common.save' : 'schedule.add')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        <div className="min-w-0 space-y-1">
          <label className="field-label block" htmlFor={id + '-date'}>
            {t('schedule.date')}
          </label>
          <TextInput
            {...field('date')}
            data-dialog-focus
            type="date"
            max="9999-12-31"
            value={fields.date}
            onChange={(event) => set({ date: event.target.value })}
          />
          {error('date', t('schedule.invalidDate'))}
        </div>
        <div className="min-w-0 space-y-1">
          <label className="field-label block" htmlFor={id + '-time'}>
            {t('schedule.time')}
          </label>
          <TextInput
            id={id + '-time'}
            type="time"
            value={fields.time}
            onChange={(event) => set({ time: event.target.value })}
          />
        </div>
        <div className="min-w-0 space-y-1">
          <label className="field-label block" htmlFor={id + '-hours'}>
            {t('schedule.hours')}
          </label>
          <TextInput
            {...field('hours')}
            inputMode="decimal"
            value={hours}
            placeholder="4"
            onChange={(event) => setHours(event.target.value)}
          />
          {error('hours', t('schedule.invalidHours'))}
        </div>
        <label className="block min-w-0 space-y-1 sm:col-span-2">
          <span className="field-label">{t('schedule.meetingTitle')}</span>
          <TextInput
            value={fields.title}
            maxLength={TEXT_LIMITS.title}
            placeholder={t('schedule.titlePlaceholder')}
            onChange={(event) => set({ title: event.target.value })}
          />
        </label>
        <label className="block min-w-0 space-y-1">
          <span className="field-label">{t('schedule.campaign')}</span>
          <TextInput
            value={fields.campaign}
            maxLength={TEXT_LIMITS.campaign}
            list={id + '-campaigns'}
            onChange={(event) => set({ campaign: event.target.value })}
          />
          <datalist id={id + '-campaigns'}>
            {campaigns.map((campaign) => (
              <option key={campaign} value={campaign} />
            ))}
          </datalist>
        </label>
        <label className="block min-w-0 space-y-1 sm:col-span-3">
          <span className="field-label">{t('schedule.place')}</span>
          <TextInput
            value={fields.place}
            maxLength={TEXT_LIMITS.place}
            placeholder={t('schedule.placePlaceholder')}
            onChange={(event) => set({ place: event.target.value })}
          />
        </label>
        <div className="min-w-0 space-y-1 sm:col-span-3">
          <label className="field-label block" htmlFor={id + '-plan'}>
            {t('schedule.plan')}
          </label>
          <textarea
            id={id + '-plan'}
            rows={3}
            value={fields.plan}
            maxLength={TEXT_LIMITS.plan}
            aria-describedby={id + '-plan-hint'}
            className={inputClass('resize-y')}
            onChange={(event) => set({ plan: event.target.value })}
          />
          <p id={id + '-plan-hint'} className="text-xs text-ink-400">
            {t('schedule.planHint')}
          </p>
        </div>
        <div className="min-w-0 space-y-1 sm:col-span-3">
          <label className="field-label block" htmlFor={id + '-recap'}>
            {t('schedule.recap')}
          </label>
          <textarea
            id={id + '-recap'}
            rows={4}
            value={fields.recap}
            maxLength={TEXT_LIMITS.recap}
            aria-describedby={id + '-recap-hint'}
            className={inputClass('resize-y')}
            onChange={(event) => set({ recap: event.target.value })}
          />
          <p id={id + '-recap-hint'} className="text-xs text-ink-400">
            {t('schedule.recapHint')}
          </p>
        </div>
        {!editing && (
          <>
            <label className="block min-w-0 space-y-1">
              <span className="field-label">{t('schedule.repeat')}</span>
              <Select
                value={step}
                onChange={(event) => setStep(Number(event.target.value))}
              >
                {REPEAT_STEPS.map((value) => (
                  <option key={value} value={value}>
                    {t('schedule.repeats.' + value)}
                  </option>
                ))}
              </Select>
            </label>
            {step > 0 && (
              <div className="min-w-0 space-y-1">
                <label className="field-label block" htmlFor={id + '-count'}>
                  {t('schedule.count')}
                </label>
                <TextInput
                  {...field('count')}
                  inputMode="numeric"
                  value={count}
                  onChange={(event) => setCount(event.target.value)}
                />
                {error('count', t('schedule.invalidCount', { limit: REPEAT_LIMIT }))}
              </div>
            )}
          </>
        )}
      </div>
    </FormDialog>
  );
}
