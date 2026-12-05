import { BookOpenText, RotateCcw } from 'lucide-react';
import { useId, useState } from 'react';
import { useT } from '@/i18n/useT';
import { FormDialog } from './FormDialog';
import { Button } from './primitives';
import {
  READING_FONTS,
  READING_SIZES,
  READING_SPACINGS,
  useReadingStore,
} from './readingStore';

function Choice<T extends string | number>({
  legend,
  values,
  value,
  label,
  onChange,
  focus = false,
}: {
  legend: string;
  values: readonly T[];
  value: T;
  label: (value: T) => string;
  onChange: (value: T) => void;
  focus?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold text-ink-100">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {values.map((item) => (
          <label
            key={item}
            className="flex min-h-10 items-center gap-2 text-sm text-ink-100"
          >
            <input
              type="radio"
              name={name}
              className="accent-arcane-500"
              checked={item === value}
              data-dialog-focus={focus && item === value ? true : undefined}
              onChange={() => onChange(item)}
            />
            {label(item)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ReadingSettings({ compact = false }: { compact?: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const font = useReadingStore((state) => state.font);
  const size = useReadingStore((state) => state.size);
  const spacing = useReadingStore((state) => state.spacing);
  const store = useReadingStore.getState;
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        aria-label={t('reading.title')}
        title={t('reading.title')}
        iconOnly={compact}
        className={compact ? '' : 'w-full justify-start'}
      >
        <BookOpenText size={16} aria-hidden="true" />
        {!compact && <span>{t('reading.button')}</span>}
      </Button>
      {open && (
        <FormDialog
          title={t('reading.title')}
          onClose={() => setOpen(false)}
          actions={
            <Button onClick={() => store().reset()}>
              <RotateCcw size={16} aria-hidden="true" /> {t('reading.reset')}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-ink-300">{t('reading.description')}</p>
            <Choice
              legend={t('reading.font')}
              values={READING_FONTS}
              value={font}
              label={(item) => t(`reading.fonts.${item}`)}
              onChange={(item) => store().set({ font: item })}
              focus
            />
            <Choice
              legend={t('reading.size')}
              values={READING_SIZES}
              value={size}
              label={(item) => `${item}%`}
              onChange={(item) => store().set({ size: item })}
            />
            <Choice
              legend={t('reading.spacing')}
              values={READING_SPACINGS}
              value={spacing}
              label={(item) => t(`reading.spacings.${item}`)}
              onChange={(item) => store().set({ spacing: item })}
            />
            <p className="reading-preview rounded-lg border border-ink-700 bg-ink-950 p-3 text-sm text-ink-100">
              {t('reading.preview')}
            </p>
          </div>
        </FormDialog>
      )}
    </>
  );
}
