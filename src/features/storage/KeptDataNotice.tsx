import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { dismissKeptNotice, useKeptDataStore } from './keptData';
import { keptLabelKey } from './keptLabels';

export function KeptDataNotice() {
  const { t } = useT();
  const notice = useKeptDataStore((state) => state.notices[0]);
  if (!notice) return null;
  const labelKey = keptLabelKey(notice.key);

  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-lg border border-red-400/50 bg-ink-900 p-3 text-sm text-red-200 shadow-xl"
    >
      <p>
        {t(`data.kept.${notice.reason}`, {
          tool: labelKey ? t(labelKey) : notice.key,
        })}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {notice.reason === 'newer' ? (
          <Button size="sm" onClick={() => window.location.reload()}>
            {t('data.kept.reload')}
          </Button>
        ) : (
          <Link
            to="/data"
            className="font-medium text-ink-50 underline"
            onClick={() => dismissKeptNotice(notice.key)}
          >
            {t('nav.data')}
          </Link>
        )}
        <Button size="sm" onClick={() => dismissKeptNotice(notice.key)}>
          {t('common.close')}
        </Button>
      </div>
    </div>
  );
}
