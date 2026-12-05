import { RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { applyUpdate, useOfflineStore } from './register';

const TOAST =
  'fixed bottom-4 left-4 right-4 z-[80] flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-ink-900 p-3 text-sm shadow-xl md:left-auto md:max-w-md print:hidden';

export function OfflineNotices() {
  const { t } = useT();
  const online = useOfflineStore((state) => state.online);
  const dismissed = useOfflineStore((state) => state.dismissedOffline);
  const waiting = useOfflineStore((state) => state.waiting);

  if (!online && !dismissed) {
    return (
      <div role="status" className={`${TOAST} border-ember-500/60 text-ember-200`}>
        <span className="flex min-w-0 flex-1 items-start gap-2">
          <WifiOff size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {t('offline.offlineNotice')}{' '}
            <Link to="/data#offline" className="font-medium text-ink-50 underline">
              {t('offline.title')}
            </Link>
          </span>
        </span>
        <Button
          size="sm"
          onClick={() => useOfflineStore.setState({ dismissedOffline: true })}
        >
          {t('common.close')}
        </Button>
      </div>
    );
  }
  if (!waiting) return null;
  return (
    <div role="status" className={`${TOAST} border-arcane-500/60 text-ink-100`}>
      <span className="min-w-0 flex-1">{t('offline.updateReady')}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => applyUpdate()}>
          <RefreshCw size={14} aria-hidden="true" />
          {t('offline.reload')}
        </Button>
        <Button size="sm" onClick={() => useOfflineStore.setState({ waiting: null })}>
          {t('offline.later')}
        </Button>
      </div>
    </div>
  );
}
