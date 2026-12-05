import { Button } from '@/features/ui/primitives';
import { useT } from '@/i18n/useT';
import type { DataStatus } from './useLocalizedData';

export function DataStatusNotice({
  status,
  retry,
}: {
  status: DataStatus;
  retry: () => void;
}) {
  const { t } = useT();
  if (status === 'loading')
    return (
      <p role="status" className="text-sm text-ink-300">
        {t('common.loading')}
      </p>
    );
  if (status === 'error')
    return (
      <div role="alert" className="notice notice-error flex flex-wrap items-center gap-2">
        <span>{t('generators.loadError')}</span>
        <Button size="sm" onClick={retry}>
          {t('common.retry')}
        </Button>
      </div>
    );
  return null;
}
