import { RotateCcw } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { Choice } from './Choice';
import { Button } from './primitives';
import {
  READING_FONTS,
  READING_SIZES,
  READING_SPACINGS,
  useReadingStore,
} from './readingStore';

export function ReadingSettings() {
  const { t } = useT();
  const font = useReadingStore((state) => state.font);
  const size = useReadingStore((state) => state.size);
  const spacing = useReadingStore((state) => state.spacing);
  const store = useReadingStore.getState;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-300">{t('reading.description')}</p>
      <Choice
        legend={t('reading.font')}
        values={READING_FONTS}
        value={font}
        label={(item) => t(`reading.fonts.${item}`)}
        onChange={(item) => store().set({ font: item })}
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
      <Button className="self-start" onClick={() => store().reset()}>
        <RotateCcw size={16} aria-hidden="true" /> {t('reading.reset')}
      </Button>
    </div>
  );
}
