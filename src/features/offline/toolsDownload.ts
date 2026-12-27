import { cachedPaths, downloadFiles, loadManifest, offlineScope } from './downloads';

export const TOOLS_DELAY = 10_000;

interface ConnectionInfo {
  saveData?: boolean;
  effectiveType?: string;
}

function mayDownload(): boolean {
  const { connection } = navigator as Navigator & { connection?: ConnectionInfo };
  return (
    navigator.onLine !== false &&
    !connection?.saveData &&
    !/2g|3g/.test(connection?.effectiveType ?? '')
  );
}

export async function downloadTools(): Promise<void> {
  if (typeof caches === 'undefined' || !mayDownload()) return;
  try {
    const scope = offlineScope();
    const { files } = await loadManifest(scope);
    const tools = files.filter((file) => file.group === 'app');
    const cached = await cachedPaths(scope, tools);
    await downloadFiles(
      scope,
      tools.filter((file) => !cached.has(file.path)),
      { signal: new AbortController().signal, onProgress: () => {}, concurrency: 2 },
    );
  } catch {
    return;
  }
}

export function scheduleToolsDownload(registration: ServiceWorkerRegistration | null) {
  if (!registration) return;
  void navigator.serviceWorker.ready.then(() =>
    window.setTimeout(() => void downloadTools(), TOOLS_DELAY),
  );
}
