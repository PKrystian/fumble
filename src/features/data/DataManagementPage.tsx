import { useEffect, useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { confirmDialog } from '@/features/ui/confirmStore';
import { useT } from '@/i18n/useT';
import { useSeo } from '@/seo/useSeo';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useEncounterStore } from '@/features/dm/encounterStore';
import { useInitiativeStore } from '@/features/initiative/store';
import { useCharacterStore } from '@/features/character/store';
import { DdbImportPanel } from './DdbImportPanel';
import { VttImportPanel } from './VttImportPanel';
import { Link } from '@/i18n/path';
import {
  HOMEBREW_KEY,
  useHomebrewStore,
  withHomebrewWrite,
} from '@/features/homebrew/store';
import {
  MAX_FULL_BACKUP_BYTES,
  SUMMARY_GROUPS,
  backupFilename,
  parseBackup,
  restoreBackup,
  serializeBackup,
  storageUsage,
  summarizeBackup,
  type BackupSummary,
  type FumbleBackup,
} from './backup';
import { currentBackup } from './currentBackup';
import { readBackupReminder, recordFullBackup } from './backupReminder';
import { ToolBackups } from './ToolBackups';
import { KeptDataPanel } from './KeptDataPanel';
import { OfflinePanel } from '@/features/offline/OfflinePanel';
import { useSessionSaveStatus } from '@/features/session-log/persistence';
import { DrivePanel } from '@/features/drive/DrivePanel';
import { imageUsage, storeImagesIn } from '@/features/storage/imageStore';

type Status =
  | 'idle'
  | 'exported'
  | 'restored'
  | 'invalid'
  | 'invalidData'
  | 'unsupportedVersion'
  | 'tooLarge'
  | 'tooManyKeys'
  | 'readError'
  | 'exportError'
  | 'storageError';
export interface BackupSelection {
  backup: FumbleBackup;
  summary: BackupSummary;
  filename: string;
  onRestored?: () => void;
}
type Selection = BackupSelection;

function readCurrent() {
  try {
    const backup = currentBackup();
    return {
      summary: summarizeBackup(backup),
      keys: Object.keys(backup.data).length,
      usage: storageUsage(localStorage),
      images: imageUsage().bytes,
      lastBackupAt: readBackupReminder().lastBackupAt,
    };
  } catch {
    return null;
  }
}

function downloadCurrent() {
  const blob = new Blob([serializeBackup(currentBackup())], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = backupFilename();
  try {
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}

function importError(error: unknown): Status {
  if (error instanceof SyntaxError) return 'invalid';
  if (error instanceof Error) {
    const statuses: Record<string, Status> = {
      'backup-invalid': 'invalid',
      'backup-invalid-data': 'invalidData',
      'backup-version': 'unsupportedVersion',
      'backup-too-large': 'tooLarge',
      'backup-too-many-keys': 'tooManyKeys',
    };
    return statuses[error.message] ?? 'readError';
  }
  return 'readError';
}

const RESTORED_KEY = 'fumble-restored';

function restoreMark(change?: 'add' | 'remove'): boolean {
  try {
    if (change === 'add') sessionStorage.setItem(RESTORED_KEY, '1');
    if (change === 'remove') sessionStorage.removeItem(RESTORED_KEY);
    return sessionStorage.getItem(RESTORED_KEY) !== null;
  } catch {
    return false;
  }
}

function BackupContents({ summary }: { summary: BackupSummary }) {
  const { t } = useT();
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
      {SUMMARY_GROUPS.filter((group, index) => index < 3 || summary[group] > 0).map(
        (group) => (
          <div key={group} className="min-w-0">
            <dt className="text-ink-400">{t(`data.counts.${group}`)}</dt>
            <dd className="font-semibold text-ink-50 tabular-nums">{summary[group]}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

export function DataManagementPage() {
  const { locale, t } = useT();
  const encounterBlocked = useEncounterStore((state) => state.blocked);
  const initiativeStatus = useInitiativeStore((state) => state.status);
  const homebrewStatus = useHomebrewStore((state) => state.status);
  const sessionState = useSessionSaveStatus().state;
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLHeadingElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const operation = useRef(0);
  const [current, setCurrent] = useState(readCurrent);
  const [status, setStatus] = useState<Status>(() =>
    restoreMark() ? 'restored' : 'idle',
  );
  useEffect(() => {
    restoreMark('remove');
  }, []);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [busy, setBusy] = useState(false);
  const [emptyAccepted, setEmptyAccepted] = useState(false);
  useSeo(t('seo.pageTitles.data'), t('seo.pageDescriptions.data'), false);

  useEffect(() => {
    useInitiativeStore.getState().checkStorage();
    useHomebrewStore.getState().checkStorage();
    useCharacterStore.getState().checkStorage();
  }, []);

  useEffect(
    () => () => {
      operation.current += 1;
    },
    [],
  );
  useEffect(() => {
    if (selection) previewRef.current?.focus();
  }, [selection]);

  const exportData = () => {
    try {
      downloadCurrent();
      recordFullBackup();
      setCurrent(readCurrent());
      setStatus('exported');
    } catch (error) {
      setStatus(
        error instanceof Error && error.message === 'backup-too-large'
          ? 'tooLarge'
          : error instanceof Error && error.message === 'backup-too-many-keys'
            ? 'tooManyKeys'
            : 'exportError',
      );
    }
  };

  const selectFile = async (file: File) => {
    const token = ++operation.current;
    setStatus('idle');
    setSelection(null);
    setEmptyAccepted(false);
    setBusy(true);
    try {
      if (file.size > MAX_FULL_BACKUP_BYTES) throw new Error('backup-too-large');
      const text = await file.text();
      if (token !== operation.current) return;
      const backup = parseBackup(text, MAX_FULL_BACKUP_BYTES);
      setSelection({ backup, summary: summarizeBackup(backup), filename: file.name });
    } catch (error) {
      if (token === operation.current) setStatus(importError(error));
    } finally {
      if (token === operation.current) setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const restoreData = async (selected: Selection) => {
    const token = ++operation.current;
    setStatus('idle');
    setBusy(true);
    const empty = Object.keys(selected.backup.data).length === 0;
    try {
      const homebrewBefore = localStorage.getItem(HOMEBREW_KEY);
      const accepted = await confirmDialog(
        t(empty ? 'data.emptyConfirm' : 'data.importConfirm', {
          filename: selected.filename,
        }),
        {
          title: t('data.confirmTitle'),
          confirmLabel: t('data.importAction'),
          tone: 'danger',
          initialFocus: 'cancel',
        },
      );
      if (token !== operation.current) return;
      if (!accepted) {
        setBusy(false);
        return;
      }
      await storeImagesIn(Object.values(selected.backup.data).join('\n'));
      await withHomebrewWrite(() => {
        if (localStorage.getItem(HOMEBREW_KEY) !== homebrewBefore)
          throw new Error('homebrew-conflict');
        restoreBackup(localStorage, selected.backup);
      });
      selected.onRestored?.();
      restoreMark('add');
      window.location.reload();
    } catch {
      setStatus('storageError');
      setBusy(false);
    }
  };

  const empty = selection && Object.keys(selection.backup.data).length === 0;

  return (
    <div className="page-shell page-shell-reading">
      <h1 className="page-title">{t('data.title')}</h1>
      <p className="page-description">{t('data.description')}</p>
      <p className="mt-3 text-sm leading-6 text-ink-400">{t('data.localOnly')}</p>
      {encounterBlocked && (
        <p role="status" className="notice mt-3">
          {t('data.encounterRecovery')}
        </p>
      )}
      {(homebrewStatus === 'unreadable' || homebrewStatus === 'conflict') && (
        <p role="status" className="notice mt-3">
          {t('homebrew.backupRecovery')}{' '}
          <Link to="/homebrew" className="back-link">
            {t('nav.homebrew')}
          </Link>
        </p>
      )}
      {(sessionState === 'unreadable' || sessionState === 'conflict') && (
        <p role="status" className="notice mt-3">
          {t('data.sessionsRecovery')}{' '}
          <Link to="/session-log" className="back-link">
            {t('nav.sessionLog')}
          </Link>
        </p>
      )}
      {initiativeStatus === 'unreadable' && (
        <p role="status" className="notice mt-3">
          {t('initiative.fullBackupRecovery')}{' '}
          <Link to="/dm/initiative" className="back-link">
            {t('initiative.title')}
          </Link>
        </p>
      )}

      <section className={panelClass('mt-8 p-5')} aria-labelledby="current-data-title">
        <h2 id="current-data-title" className="section-title">
          {t('data.currentTitle')}
        </h2>
        {current ? (
          <>
            <BackupContents summary={current.summary} />
            {current.keys === 0 && (
              <p className="mt-4 text-sm text-ink-300">{t('data.currentEmpty')}</p>
            )}
            <dl className="mt-4 grid gap-x-4 gap-y-3 border-t border-ink-800 pt-4 text-sm grid-cols-1 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-ink-400">{t('data.lastBackup')}</dt>
                <dd className="font-semibold text-ink-50">
                  {current.lastBackupAt === null
                    ? t('data.lastBackupNever')
                    : new Intl.DateTimeFormat(locale, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(current.lastBackupAt))}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-ink-400">{t('data.usage')}</dt>
                <dd className="font-semibold text-ink-50 tabular-nums">
                  {current.usage < 0.01
                    ? t('data.usageLow')
                    : t('data.usageValue', {
                        percent: Math.min(100, Math.round(current.usage * 100)),
                      })}
                </dd>
                <dd className="text-ink-400">{t('data.usageHelp')}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-ink-400">{t('data.images')}</dt>
                <dd className="font-semibold text-ink-50 tabular-nums">
                  {current.images === 0
                    ? t('data.imagesNone')
                    : t('data.imagesValue', {
                        size: new Intl.NumberFormat(locale, {
                          maximumFractionDigits: 1,
                        }).format(Math.max(0.1, current.images / 1_048_576)),
                      })}
                </dd>
                <dd className="text-ink-400">{t('data.imagesHelp')}</dd>
              </div>
            </dl>
            {current.usage >= 0.8 && (
              <p className="notice notice-warning mt-4">{t('data.usageWarning')}</p>
            )}
          </>
        ) : (
          <p role="alert" className="notice notice-error mt-4">
            {t('data.currentError')}
          </p>
        )}
      </section>

      <div className="mt-6 grid gap-4 grid-cols-1 sm:grid-cols-2">
        <section className={panelClass('p-5')}>
          <Download size={24} className="text-arcane-300" aria-hidden="true" />
          <h2 className="mt-3 section-title">{t('data.exportTitle')}</h2>
          <p className="mt-2 text-sm leading-6 text-ink-300">{t('data.exportBody')}</p>
          <Button onClick={exportData} disabled={busy} variant="primary" className="mt-5">
            <Download size={16} aria-hidden="true" /> {t('data.exportAction')}
          </Button>
        </section>
        <section className={panelClass('p-5')}>
          <Upload size={24} className="text-arcane-300" aria-hidden="true" />
          <h2 className="mt-3 section-title">{t('data.importTitle')}</h2>
          <p className="mt-2 text-sm leading-6 text-ink-300">{t('data.importBody')}</p>
          <p id="backup-file-help" className="mt-2 text-sm text-ink-400">
            {t('data.fileHelp')}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label={t('data.chooseFile')}
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void selectFile(file);
            }}
          />
          <Button
            ref={chooseRef}
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            aria-describedby="backup-file-help"
            className="mt-5"
          >
            {t('data.chooseFile')}
          </Button>
        </section>
      </div>

      {selection && (
        <section
          className={panelClass('mt-6 p-5')}
          aria-labelledby="backup-preview-title"
          aria-busy={busy}
        >
          <h2
            ref={previewRef}
            tabIndex={-1}
            id="backup-preview-title"
            className="section-title"
          >
            {t('data.previewTitle')}
          </h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-ink-400">{t('data.filename')}</dt>
              <dd className="break-words text-ink-50 [overflow-wrap:anywhere]">
                {selection.filename}
              </dd>
            </div>
            <div>
              <dt className="text-ink-400">{t('data.exportedAt')}</dt>
              <dd className="text-ink-50">
                {new Intl.DateTimeFormat(locale, {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(new Date(selection.backup.exportedAt))}
              </dd>
            </div>
            <div>
              <dt className="text-ink-400">{t('data.fileVersion')}</dt>
              <dd className="text-ink-50">{selection.backup.version}</dd>
            </div>
          </dl>
          <BackupContents summary={selection.summary} />
          <p className="notice notice-warning mt-5">
            {t(empty ? 'data.emptyWarning' : 'data.replaceWarning')}
          </p>
          <p className="mt-4 text-sm leading-6 text-ink-300">{t('data.safetyBody')}</p>
          <Button onClick={exportData} disabled={busy} className="mt-3">
            {t('data.safetyAction')}
          </Button>
          {empty && (
            <label className="mt-4 flex cursor-pointer items-start gap-3 py-2 text-sm text-ink-200">
              <input
                type="checkbox"
                checked={emptyAccepted}
                disabled={busy}
                onChange={(event) => setEmptyAccepted(event.target.checked)}
                className="mt-1 accent-arcane-500"
              />
              <span>{t('data.emptyAccept')}</span>
            </label>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              disabled={busy}
              onClick={() => {
                setSelection(null);
                setStatus('idle');
                chooseRef.current?.focus();
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={busy || Boolean(empty && !emptyAccepted)}
              onClick={() => void restoreData(selection)}
            >
              {t('data.importAction')}
            </Button>
          </div>
        </section>
      )}
      <div className="mt-5 empty:hidden" aria-live="polite" aria-atomic="true">
        {busy && <p className="notice">{t('data.processing')}</p>}
        {(status === 'exported' || status === 'restored') && (
          <p className="notice notice-success">{t(`data.${status}`)}</p>
        )}
        {status !== 'idle' && status !== 'exported' && status !== 'restored' && (
          <p role="alert" className="notice notice-error">
            {t(`data.${status}`)}
          </p>
        )}
      </div>

      <KeptDataPanel />

      <DrivePanel
        disabled={busy}
        onPreview={(selected) => {
          setStatus('idle');
          setEmptyAccepted(false);
          setSelection(selected);
        }}
        onUploaded={() => setCurrent(readCurrent())}
      />

      <OfflinePanel />

      <DdbImportPanel />

      <VttImportPanel />

      {!selection && <ToolBackups onChange={() => setCurrent(readCurrent())} />}
    </div>
  );
}
