import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadTools, scheduleToolsDownload, TOOLS_DELAY } from './toolsDownload';

const downloads = vi.hoisted(() => ({
  downloadFiles: vi.fn(async () => {}),
  cachedPaths: vi.fn(async () => new Set(['index.html'])),
  loadManifest: vi.fn(),
  offlineScope: () => 'http://localhost/',
}));
vi.mock('./downloads', () => downloads);

const files = [
  { path: 'index.html', size: 1, group: 'app' },
  { path: 'app.js', size: 1, group: 'app' },
  { path: 'spells.json', size: 1, group: 'compendium' },
];
const connection = (value: unknown) =>
  Object.defineProperty(navigator, 'connection', { value, configurable: true });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.stubGlobal('caches', {});
  downloads.loadManifest.mockResolvedValue({ files });
});
afterEach(() => {
  connection(undefined);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('background download of the tools', () => {
  it('downloads only missing files of the interface', async () => {
    await downloadTools();
    expect(downloads.downloadFiles).toHaveBeenCalledWith(
      'http://localhost/',
      [files[1]],
      expect.objectContaining({ concurrency: 2 }),
    );
    const { onProgress } = (
      downloads.downloadFiles.mock.calls[0] as unknown as [
        string,
        unknown,
        { onProgress: () => void },
      ]
    )[2];
    expect(onProgress()).toBeUndefined();
  });

  it('skips slow, metered and missing connections', async () => {
    for (const value of [{ saveData: true }, { effectiveType: '3g' }]) {
      connection(value);
      await downloadTools();
    }
    connection({ effectiveType: '4g' });
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await downloadTools();
    vi.unstubAllGlobals();
    await downloadTools();
    expect(downloads.loadManifest).not.toHaveBeenCalled();
  });

  it('stays quiet when the download fails', async () => {
    downloads.loadManifest.mockRejectedValue(new Error('offline'));
    await expect(downloadTools()).resolves.toBeUndefined();
  });

  it('starts a while after the service worker is ready', async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'serviceWorker', {
      value: { ready: Promise.resolve() },
      configurable: true,
    });
    scheduleToolsDownload(null);
    scheduleToolsDownload({} as ServiceWorkerRegistration);
    await vi.advanceTimersByTimeAsync(TOOLS_DELAY - 1);
    expect(downloads.loadManifest).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(downloads.loadManifest).toHaveBeenCalledOnce();
  });
});
