import { Button } from '@/features/ui/primitives';
import { useOfflineStore } from '@/features/offline/register';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import type { DataStatus } from './useLocalizedData';

export function LoadErrorNotice({ text, retry }: { text: string; retry?: () => void }) {
  const { t } = useT();
  const online = useOfflineStore((state) => state.online);
  return (
    <div role="alert" className="notice notice-error flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-[1_1_9rem]">
        {text}
        {!online && (
          <>
            {' '}
            {t('offline.missingData')}{' '}
            <Link to="/data#offline" className="font-medium underline">
              {t('offline.openDownloads')}
            </Link>
          </>
        )}
      </span>
      {retry && (
        <Button size="sm" onClick={retry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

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
    return <LoadErrorNotice text={t('generators.loadError')} retry={retry} />;
  return null;
}
