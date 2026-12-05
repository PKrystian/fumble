import {
  ACTIVE_MANIFEST,
  FILES_CACHE,
  MANIFEST_FILE,
  STATE_CACHE,
  cacheKey,
  readManifest,
  type OfflineFile,
  type OfflineManifest,
} from './manifest';

export function offlineScope(base = import.meta.env.BASE_URL): string {
  return new URL(base, window.location.origin).href;
}

export async function loadManifest(scope: string): Promise<OfflineManifest> {
  const stored = await (await caches.open(STATE_CACHE)).match(scope + ACTIVE_MANIFEST);
  const response = stored ?? (await fetch(scope + MANIFEST_FILE, { cache: 'no-cache' }));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const manifest = readManifest(await response.json());
  if (!manifest) throw new Error('Invalid offline manifest');
  return manifest;
}

export async function cachedPaths(
  scope: string,
  files: OfflineFile[],
): Promise<Set<string>> {
  const keys = new Set(
    (await (await caches.open(FILES_CACHE)).keys()).map((request) => request.url),
  );
  return new Set(
    files.filter((file) => keys.has(cacheKey(scope, file))).map((f) => f.path),
  );
}

export interface DownloadProgress {
  done: number;
  total: number;
  failed: number;
}

export async function downloadFiles(
  scope: string,
  files: OfflineFile[],
  {
    signal,
    onProgress,
    concurrency = 4,
  }: {
    signal: AbortSignal;
    onProgress: (progress: DownloadProgress) => void;
    concurrency?: number;
  },
): Promise<DownloadProgress> {
  const cache = await caches.open(FILES_CACHE);
  const progress: DownloadProgress = { done: 0, total: files.length, failed: 0 };
  const queue = [...files];
  const next = async (): Promise<void> => {
    const file = queue.shift();
    if (!file || signal.aborted) return;
    try {
      const response = await fetch(scope + file.path, { signal });
      if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
      await cache.put(cacheKey(scope, file), response);
    } catch {
      if (!signal.aborted) progress.failed += 1;
    }
    if (!signal.aborted) {
      progress.done += 1;
      onProgress({ ...progress });
    }
    return next();
  };
  await Promise.all(Array.from({ length: concurrency }, next));
  return progress;
}

export async function removeFiles(scope: string, files: OfflineFile[]): Promise<void> {
  const cache = await caches.open(FILES_CACHE);
  await Promise.all(files.map((file) => cache.delete(cacheKey(scope, file))));
}
