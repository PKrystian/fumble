import { useEffect, useState } from 'react';
import { Cloud, Download, Trash2 } from 'lucide-react';
import { summarizeBackup } from '@/features/data/backup';
import type { BackupSelection } from '@/features/data/DataManagementPage';
import { confirmDialog } from '@/features/ui/confirmStore';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import { driveClientId } from './config';
import {
  checkDrive,
  connectDrive,
  deleteFromDrive,
  disconnectDrive,
  downloadFromDrive,
  setAutoSync,
  uploadToDrive,
  useDriveStore,
} from './driveStore';
import { loadGoogleAuth } from './googleAuth';

interface DrivePanelProps {
  disabled: boolean;
  onPreview: (selection: BackupSelection) => void;
  onUploaded: () => void;
}

type AuthLoad = 'loading' | 'ready' | 'error';

const SUCCESS_MESSAGES = new Set(['uploaded', 'deleted']);
const WARNING_MESSAGES = new Set(['remoteChanged', 'autoPaused', 'expired']);

function watchAuth(setAuth: (auth: AuthLoad) => void): void {
  loadGoogleAuth().then(
    () => setAuth('ready'),
    () => setAuth('error'),
  );
}

export function DrivePanel(props: DrivePanelProps) {
  if (!driveClientId()) return null;
  return <DrivePanelContent {...props} />;
}

function DrivePanelContent({ disabled, onPreview, onUploaded }: DrivePanelProps) {
  const { t, locale } = useT();
  const { token, activity, remote, plan, message, sync } = useDriveStore();
  const [auth, setAuth] = useState<AuthLoad>('loading');
  const busy = disabled || activity !== 'idle';
  const connected = token !== null;
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    );

  const retryAuth = () => {
    setAuth('loading');
    watchAuth(setAuth);
  };
  useEffect(() => watchAuth(setAuth), []);

  const upload = async () => {
    if (plan === 'conflict' || plan === 'download') {
      const accepted = await confirmDialog(t('drive.replaceRemoteConfirm'), {
        title: t('drive.replaceRemoteTitle'),
        confirmLabel: t('drive.replaceRemoteAction'),
        tone: 'danger',
        initialFocus: 'cancel',
      });
      if (!accepted) return;
    }
    if (await uploadToDrive(plan === 'conflict' || plan === 'download')) onUploaded();
  };

  const download = async () => {
    const result = await downloadFromDrive();
    if (!result) return;
    onPreview({
      backup: result.backup,
      summary: summarizeBackup(result.backup),
      filename: t('drive.previewName'),
      onRestored: result.markRestored,
    });
  };

  const remove = async () => {
    const accepted = await confirmDialog(t('drive.deleteConfirm'), {
      title: t('drive.deleteTitle'),
      confirmLabel: t('drive.deleteAction'),
      tone: 'danger',
      initialFocus: 'cancel',
    });
    if (accepted) await deleteFromDrive();
  };

  const uploadPrimary = plan === 'upload' || plan === null;

  return (
    <section
      className={panelClass('mt-6 p-5')}
      aria-labelledby="drive-title"
      aria-busy={activity !== 'idle'}
    >
      <Cloud size={24} className="text-arcane-300" aria-hidden="true" />
      <h2 id="drive-title" className="mt-3 section-title">
        {t('drive.title')}
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-300">{t('drive.body')}</p>
      <p className="mt-2 text-sm leading-6 text-ink-400">{t('drive.privacy')}</p>

      {!connected && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {auth === 'error' ? (
            <>
              <p role="alert" className="notice notice-error w-full">
                {t('drive.messages.authLoad')}
              </p>
              <Button onClick={retryAuth}>{t('drive.retryLoad')}</Button>
            </>
          ) : (
            <Button
              variant="primary"
              disabled={busy || auth !== 'ready'}
              onClick={() => void connectDrive()}
            >
              {t(auth === 'ready' ? 'drive.connect' : 'drive.loading')}
            </Button>
          )}
          {sync.syncedAt && (
            <p className="text-sm text-ink-400">
              {t('drive.lastSyncValue', { date: date(sync.syncedAt) })}
            </p>
          )}
        </div>
      )}

      {connected && (
        <>
          <dl className="mt-4 grid gap-x-4 gap-y-3 border-t border-ink-800 pt-4 text-sm grid-cols-1 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-ink-400">{t('drive.remoteCopy')}</dt>
              <dd className="font-semibold text-ink-50">
                {remote ? date(remote.modifiedTime) : t('drive.remoteNone')}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-ink-400">{t('drive.lastSync')}</dt>
              <dd className="font-semibold text-ink-50">
                {sync.syncedAt ? date(sync.syncedAt) : t('drive.never')}
              </dd>
            </div>
          </dl>
          {plan && remote !== undefined && (
            <p
              className={
                plan === 'conflict'
                  ? 'notice notice-warning mt-4'
                  : plan === 'inSync'
                    ? 'notice notice-success mt-4'
                    : 'notice mt-4'
              }
            >
              {t(remote === null ? 'drive.plans.first' : `drive.plans.${plan}`)}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              variant={
                uploadPrimary ? 'primary' : plan === 'inSync' ? 'secondary' : 'danger'
              }
              disabled={busy}
              onClick={() => void upload()}
            >
              {t(
                plan === 'conflict' || plan === 'download'
                  ? 'drive.replaceRemoteAction'
                  : 'drive.upload',
              )}
            </Button>
            <Button
              variant={plan === 'download' ? 'primary' : 'secondary'}
              disabled={busy || !remote}
              onClick={() => void download()}
            >
              <Download size={16} aria-hidden="true" /> {t('drive.download')}
            </Button>
            <Button disabled={busy} onClick={() => void checkDrive()}>
              {t('drive.check')}
            </Button>
            <Button
              variant="danger"
              disabled={busy || !remote}
              onClick={() => void remove()}
            >
              <Trash2 size={16} aria-hidden="true" /> {t('drive.deleteAction')}
            </Button>
            <Button disabled={busy} onClick={disconnectDrive}>
              {t('drive.disconnect')}
            </Button>
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 py-2 text-sm text-ink-200">
            <input
              type="checkbox"
              checked={sync.auto}
              onChange={(event) => setAutoSync(event.target.checked)}
              className="mt-1 accent-arcane-500"
            />
            <span>{t('drive.auto')}</span>
          </label>
        </>
      )}

      <div className="mt-3 empty:hidden" aria-live="polite" aria-atomic="true">
        {activity !== 'idle' && (
          <p className="notice">{t(`drive.activity.${activity}`)}</p>
        )}
        {activity === 'idle' && message && (
          <p
            role={
              SUCCESS_MESSAGES.has(message) || WARNING_MESSAGES.has(message)
                ? undefined
                : 'alert'
            }
            className={
              SUCCESS_MESSAGES.has(message)
                ? 'notice notice-success'
                : WARNING_MESSAGES.has(message)
                  ? 'notice notice-warning'
                  : 'notice notice-error'
            }
          >
            {t(`drive.messages.${message}`)}
          </p>
        )}
      </div>
    </section>
  );
}
