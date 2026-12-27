import { Download } from 'lucide-react';
import { useState } from 'react';
import { downloadTextFile } from '@/features/storage/downloadFile';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { Link } from '@/i18n/path';
import { useT } from '@/i18n/useT';
import { PLAN_BACKUP_FILE, planBackupText } from './files';
import { usePlansStore } from './store';

export function PlansDataNotice() {
  const { t } = useT();
  const { data, saved, blocked, raw, retrySave, reload, replaceUnreadable } =
    usePlansStore();
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  if (saved && !blocked) return null;

  const download = (original: boolean) => {
    try {
      if (original) downloadTextFile(raw!, 'fumble-plans-original.json');
      else downloadTextFile(planBackupText(data), PLAN_BACKUP_FILE);
      setFeedback({ text: t('data.exported'), error: false });
    } catch {
      setFeedback({ text: t('data.exportError'), error: true });
    }
  };

  return (
    <div className="notice notice-error mb-6 space-y-3">
      <p role="alert">
        {t(blocked ? 'planner.storage.blocked' : 'planner.storage.unsaved')}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={blocked ? reload : retrySave}>
          {t(blocked ? 'planner.storage.retryRead' : 'planner.storage.retrySave')}
        </Button>
        {blocked ? (
          <>
            <Button disabled={raw === null} onClick={() => download(true)}>
              <Download size={16} aria-hidden="true" />{' '}
              {t('planner.storage.downloadOriginal')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                void confirmDialog(t('planner.storage.confirmReplace'), {
                  confirmLabel: t('planner.storage.replace'),
                  tone: 'danger',
                  initialFocus: 'cancel',
                }).then((accepted) => {
                  if (accepted) replaceUnreadable();
                });
              }}
            >
              {t('planner.storage.replace')}
            </Button>
          </>
        ) : (
          <Button onClick={() => download(false)}>
            <Download size={16} aria-hidden="true" /> {t('planner.storage.export')}
          </Button>
        )}
        <Link to="/data" className="document-link">
          {t('nav.data')}
        </Link>
      </div>
      {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </div>
  );
}
