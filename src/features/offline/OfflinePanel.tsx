import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudDownload, Trash2, WifiOff } from 'lucide-react';
import { Button } from '@/features/ui/primitives';
import { panelClass } from '@/features/ui/styles';
import { useT } from '@/i18n/useT';
import {
  cachedPaths,
  downloadFiles,
  loadManifest,
  offlineScope,
  removeFiles,
  type DownloadProgress,
} from './downloads';
import { OFFLINE_GROUPS, type OfflineGroup, type OfflineManifest } from './manifest';
import { useOfflineStore } from './register';

type Load =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; manifest: OfflineManifest; cached: Set<string> };

interface StorageInfo {
  usage: number;
  quota: number;
  persisted: boolean;
}

function megabytes(bytes: number, locale: string): string {
  return (bytes / 1e6).toLocaleString(locale, {
    maximumFractionDigits: bytes < 1e7 ? 1 : 0,
    minimumFractionDigits: 0,
  });
}

async function readStorage(): Promise<StorageInfo | null> {
  const storage = navigator.storage;
  if (!storage?.estimate) return null;
  const [{ usage = 0, quota = 0 }, persisted] = await Promise.all([
    storage.estimate(),
    storage.persisted ? storage.persisted() : Promise.resolve(false),
  ]);
  return { usage, quota, persisted };
}

const REFRESH_MS = 3000;

export function OfflinePanel() {
  const { t, locale } = useT();
  const supported = useOfflineStore((state) => state.supported);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scope = offlineScope();
  const available = supported && typeof caches !== 'undefined';

  const refresh = useCallback(async () => {
    try {
      const manifest = await loadManifest(scope);
      setLoad({
        status: 'ready',
        manifest,
        cached: await cachedPaths(scope, manifest.files),
      });
    } catch {
      setLoad({ status: 'error' });
    }
    setStorage(await readStorage());
  }, [scope]);

  useEffect(() => {
    if (available) void refresh();
    return () => abort.current?.abort();
  }, [available, refresh]);

  const waiting =
    !progress &&
    load.status === 'ready' &&
    OFFLINE_GROUPS.some((group) => {
      const files = load.manifest.files.filter((file) => file.group === group);
      const cached = files.filter((file) => load.cached.has(file.path)).length;
      return cached > 0 && cached < files.length;
    });

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [waiting, refresh]);

  if (!available) {
    return (
      <section
        id="offline"
        className={panelClass('mt-6 p-5')}
        aria-labelledby="offline-title"
      >
        <WifiOff size={24} className="text-arcane-300" aria-hidden="true" />
        <h2 id="offline-title" className="mt-3 section-title">
          {t('offline.title')}
        </h2>
        <p className="mt-2 text-sm text-ink-300">{t('offline.unsupported')}</p>
      </section>
    );
  }

  const ready = load.status === 'ready' ? load : null;
  const groupFiles = (group: OfflineGroup) =>
    ready!.manifest.files.filter((file) => file.group === group);

  const download = async (groups: OfflineGroup[]) => {
    const wanted = new Set<OfflineGroup>(['app', ...groups]);
    const files = ready!.manifest.files.filter(
      (file) => wanted.has(file.group) && !ready!.cached.has(file.path),
    );
    const controller = new AbortController();
    abort.current = controller;
    setMessage(null);
    setProgress({ done: 0, total: files.length, failed: 0 });
    if (navigator.storage?.persist && !storage?.persisted)
      await navigator.storage.persist();
    const result = await downloadFiles(scope, files, {
      signal: controller.signal,
      onProgress: setProgress,
    });
    abort.current = null;
    setProgress(null);
    setMessage(
      controller.signal.aborted
        ? { text: t('offline.cancelled'), error: false }
        : result.failed
          ? { text: t('offline.failed', { count: result.failed }), error: true }
          : { text: t('offline.downloaded'), error: false },
    );
    await refresh();
  };

  const remove = async (group: OfflineGroup) => {
    await removeFiles(scope, groupFiles(group));
    setMessage({
      text: t('offline.removed', { group: t(`offline.groups.${group}.title`) }),
      error: false,
    });
    await refresh();
  };

  const busy = progress !== null;

  return (
    <section
      id="offline"
      className={panelClass('mt-6 p-5')}
      aria-labelledby="offline-title"
    >
      <WifiOff size={24} className="text-arcane-300" aria-hidden="true" />
      <h2 id="offline-title" className="mt-3 section-title">
        {t('offline.title')}
      </h2>
      <p className="mt-2 text-sm leading-6 text-ink-300">{t('offline.body')}</p>
      <p className="mt-2 text-sm leading-6 text-ink-400">{t('offline.limits')}</p>

      {load.status === 'loading' && (
        <p role="status" className="mt-4 text-sm text-ink-300">
          {t('common.loading')}
        </p>
      )}
      {load.status === 'error' && (
        <div
          role="alert"
          className="notice notice-error mt-4 flex flex-wrap items-center gap-2"
        >
          <span>{t('offline.manifestError')}</span>
          <Button size="sm" onClick={() => void refresh()}>
            {t('common.retry')}
          </Button>
        </div>
      )}
      {load.status === 'ready' && (
        <>
          <ul className="mt-4 flex flex-col gap-2">
            {OFFLINE_GROUPS.map((group) => {
              const files = groupFiles(group);
              if (files.length === 0) return null;
              const size = files.reduce((sum, file) => sum + file.size, 0);
              const cached = files.filter((file) => load.cached.has(file.path));
              const state =
                cached.length === 0
                  ? 'none'
                  : cached.length === files.length
                    ? 'complete'
                    : 'partial';
              return (
                <li
                  key={group}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-ink-700 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink-50">
                      {t(`offline.groups.${group}.title`)}
                    </p>
                    <p className="text-sm text-ink-300">
                      {t(`offline.groups.${group}.body`)}
                    </p>
                    <p className="text-xs text-ink-400 tabular-nums">
                      {t(`offline.state.${state}`, {
                        size: megabytes(size, locale),
                        percent: Math.round(
                          (cached.reduce((sum, file) => sum + file.size, 0) / size) * 100,
                        ),
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {state !== 'complete' && (
                      <Button
                        size="sm"
                        disabled={busy}
                        aria-label={t('offline.downloadGroup', {
                          group: t(`offline.groups.${group}.title`),
                        })}
                        onClick={() => void download([group])}
                      >
                        <CloudDownload size={16} aria-hidden="true" />
                        {t('offline.download')}
                      </Button>
                    )}
                    {group !== 'app' && state !== 'none' && (
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busy}
                        aria-label={t('offline.removeGroup', {
                          group: t(`offline.groups.${group}.title`),
                        })}
                        onClick={() => void remove(group)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                        {t('offline.remove')}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={busy || load.cached.size === load.manifest.files.length}
              onClick={() => void download([...OFFLINE_GROUPS])}
            >
              <CloudDownload size={16} aria-hidden="true" />
              {t('offline.downloadAll', {
                size: megabytes(
                  load.manifest.files.reduce((sum, file) => sum + file.size, 0),
                  locale,
                ),
              })}
            </Button>
            {busy && (
              <Button onClick={() => abort.current?.abort()}>{t('common.cancel')}</Button>
            )}
          </div>
          {progress && (
            <div className="mt-3 flex flex-col gap-1 text-sm text-ink-300">
              <label htmlFor="offline-progress">
                {t('offline.progress', { done: progress.done, total: progress.total })}
              </label>
              <progress
                id="offline-progress"
                className="progress-bar"
                max={Math.max(progress.total, 1)}
                value={progress.done}
              />
            </div>
          )}
        </>
      )}
      {storage && (
        <p className="mt-4 text-sm text-ink-400 tabular-nums">
          {t('offline.storage', {
            used: megabytes(storage.usage, locale),
            quota: megabytes(storage.quota, locale),
          })}{' '}
          {t(storage.persisted ? 'offline.persisted' : 'offline.notPersisted')}
        </p>
      )}
      <div className="mt-3 min-h-0" aria-live="polite" aria-atomic="true">
        {message && (
          <p className={message.error ? 'notice notice-error' : 'notice notice-success'}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
