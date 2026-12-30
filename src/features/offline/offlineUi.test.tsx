import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_MANIFEST,
  FILES_CACHE,
  STATE_CACHE,
  type OfflineManifest,
} from './manifest';
import { downloadFiles, loadManifest, offlineScope } from './downloads';
import { OfflineNotices } from './OfflineNotices';
import { OfflinePanel } from './OfflinePanel';
import {
  applyUpdate,
  registerServiceWorker,
  useOfflineStore,
  watchConnection,
} from './register';

const SCOPE = 'http://localhost:3000/';

const keyOf = (request: RequestInfo | URL) =>
  typeof request === 'string'
    ? request
    : request instanceof URL
      ? request.href
      : request.url;

class FakeCache {
  store = new Map<string, Response>();
  async match(request: RequestInfo | URL) {
    return this.store.get(keyOf(request))?.clone();
  }
  async put(request: RequestInfo | URL, response: Response) {
    this.store.set(keyOf(request), response);
  }
  async delete(request: RequestInfo | URL) {
    return this.store.delete(keyOf(request));
  }
  async keys() {
    return [...this.store.keys()].map((url) => new Request(url));
  }
}

class FakeCaches {
  named = new Map<string, FakeCache>();
  async open(name: string) {
    if (!this.named.has(name)) this.named.set(name, new FakeCache());
    return this.named.get(name)!;
  }
}

const manifest: OfflineManifest = {
  version: 'v1',
  shell: ['index.html'],
  files: [
    { path: 'index.html', size: 1_000, group: 'app', rev: 'r1' },
    { path: 'assets/app-abcdefgh.js', size: 2_000_000, group: 'app' },
    { path: 'assets/spells-abcdefgh.json', size: 30_000_000, group: 'compendium' },
    { path: 'assets/items-abcdefgh.json', size: 5_000_000, group: 'compendium' },
    { path: 'wiki-assets/map.webp', size: 500_000, group: 'wiki', rev: 'w1' },
  ],
};

let caches: FakeCaches;
let fetchMock: ReturnType<typeof vi.fn>;

function stubFetch(handler: (url: string, init?: RequestInit) => Promise<Response>) {
  fetchMock = vi.fn((input: RequestInfo, init?: RequestInit) =>
    handler(keyOf(input), init),
  );
  vi.stubGlobal('fetch', fetchMock);
}

const serveAll = (url: string) =>
  Promise.resolve(
    url.endsWith('offline-manifest.json')
      ? Response.json(manifest)
      : new Response('file'),
  );

function stubStorage(persisted = false) {
  const storage = {
    estimate: vi.fn(() => Promise.resolve({ usage: 12_000_000, quota: 1_000_000_000 })),
    persisted: vi.fn(() => Promise.resolve(persisted)),
    persist: vi.fn(() => Promise.resolve(true)),
  };
  Object.defineProperty(navigator, 'storage', { configurable: true, value: storage });
  return storage;
}

function mountPanel() {
  render(
    <MemoryRouter>
      <OfflinePanel />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  caches = new FakeCaches();
  vi.stubGlobal('caches', caches);
  useOfflineStore.setState({
    supported: true,
    online: true,
    controlled: false,
    waiting: null,
    dismissedOffline: false,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'storage', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: undefined,
  });
  delete (navigator as Partial<Navigator> & { serviceWorker?: unknown }).serviceWorker;
});

describe('offline downloads', () => {
  it('resolves the scope and reads the manifest', async () => {
    expect(offlineScope()).toBe(SCOPE);
    expect(offlineScope('/fumble/')).toBe(`${SCOPE}fumble/`);
    stubFetch(serveAll);
    expect(await loadManifest(SCOPE)).toEqual(manifest);
    await (
      await caches.open(STATE_CACHE)
    ).put(SCOPE + ACTIVE_MANIFEST, Response.json({ ...manifest, version: 'stored' }));
    expect((await loadManifest(SCOPE)).version).toBe('stored');
    caches = new FakeCaches();
    vi.stubGlobal('caches', caches);
    stubFetch(() => Promise.resolve(new Response('', { status: 404 })));
    await expect(loadManifest(SCOPE)).rejects.toThrow('HTTP 404');
    stubFetch(() => Promise.resolve(Response.json({})));
    await expect(loadManifest(SCOPE)).rejects.toThrow('Invalid offline manifest');
  });

  it('stops downloading when aborted', async () => {
    const controller = new AbortController();
    stubFetch(() => {
      controller.abort();
      return Promise.reject(new Error('aborted'));
    });
    const progress = vi.fn();
    const result = await downloadFiles(SCOPE, manifest.files, {
      signal: controller.signal,
      onProgress: progress,
      concurrency: 1,
    });
    expect(result).toEqual({ done: 0, total: 5, failed: 0 });
    expect(progress).not.toHaveBeenCalled();
  });
});

describe('OfflinePanel', () => {
  it('explains when the browser cannot work offline', () => {
    useOfflineStore.setState({ supported: false });
    mountPanel();
    expect(screen.getByText(/cannot keep Fumble for offline use/)).toBeInTheDocument();
  });

  it('needs the Cache API', () => {
    vi.stubGlobal('caches', undefined);
    mountPanel();
    expect(screen.getByText(/cannot keep Fumble for offline use/)).toBeInTheDocument();
  });

  it('downloads groups, reports storage, and removes optional groups', async () => {
    const storage = stubStorage();
    stubFetch(serveAll);
    mountPanel();
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    const compendium = await screen.findByText('Compendium');
    expect(screen.queryByText('Books and adventures')).toBeNull();
    const row = compendium.closest('li')!;
    expect(row).toHaveTextContent('Not downloaded, 35 MB');
    expect(
      screen.getByText('This site uses 12 MB of about 1,000 MB available to it.', {
        exact: false,
      }),
    ).toHaveTextContent('The browser may clear this data');

    fireEvent.click(within(row).getByRole('button', { name: 'Download Compendium' }));
    expect(
      await screen.findByText('Download complete. Fumble works offline in this browser.'),
    ).toBeInTheDocument();
    expect(storage.persist).toHaveBeenCalled();
    expect(row).toHaveTextContent('Available offline, 35 MB');
    const files = await caches.open(FILES_CACHE);
    expect(files.store.has(`${SCOPE}index.html?__rev=r1`)).toBe(true);
    expect(files.store.has(`${SCOPE}wiki-assets/map.webp?__rev=w1`)).toBe(false);
    const wiki = screen.getByText('Wiki and maps').closest('li')!;
    expect(wiki).toHaveTextContent('Not downloaded, 0.5 MB');
    expect(
      within(screen.getByText('Tools and interface').closest('li')!).queryByRole(
        'button',
      ),
    ).toBeNull();

    fireEvent.click(within(row).getByRole('button', { name: 'Remove Compendium' }));
    expect(
      await screen.findByText('Compendium removed from offline storage.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(row).toHaveTextContent('Not downloaded'));

    await files.put(`${SCOPE}assets/spells-abcdefgh.json`, new Response('x'));
    fireEvent.click(screen.getByRole('button', { name: 'Download Wiki and maps' }));
    await screen.findByText('Download complete. Fumble works offline in this browser.');
    await waitFor(() => expect(row).toHaveTextContent('86% downloaded, 35 MB in total'));
    fireEvent.click(screen.getByRole('button', { name: /Download everything/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Download everything/ })).toBeDisabled(),
    );
  });

  it('follows a download that goes on in the background', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    stubStorage();
    stubFetch(serveAll);
    const files = await caches.open(FILES_CACHE);
    await files.put(`${SCOPE}assets/spells-abcdefgh.json`, new Response('x'));
    mountPanel();
    const row = (await screen.findByText('Compendium')).closest('li')!;
    await waitFor(() => expect(row).toHaveTextContent('86% downloaded'));
    await files.put(`${SCOPE}assets/items-abcdefgh.json`, new Response('x'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });
    await waitFor(() => expect(row).toHaveTextContent('Available offline'));
    vi.useRealTimers();
  });

  it('reports failures, cancellation, and an unreadable manifest', async () => {
    stubStorage(true);
    let fail = true;
    stubFetch((url) =>
      url.endsWith('offline-manifest.json')
        ? fail
          ? Promise.resolve(new Response('', { status: 500 }))
          : Promise.resolve(Response.json(manifest))
        : Promise.resolve(new Response('', { status: 404 })),
    );
    mountPanel();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The list of offline files could not be loaded.');
    fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await screen.findByText('Compendium');
    expect(screen.getByText(/keeps this data when space runs low/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Download everything \(38 MB\)/ }),
    );
    expect(
      await screen.findByText(
        '5 files could not be downloaded. Check the connection and download again to finish.',
      ),
    ).toBeInTheDocument();

    let release: () => void = () => undefined;
    stubFetch(
      (_url, init) =>
        new Promise((resolve, reject) => {
          release = () => resolve(new Response('file'));
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Download everything/ }));
    expect(await screen.findByText('Downloading 0 of 5 files')).toBeInTheDocument();
    expect(
      screen.getByRole('progressbar', { name: 'Downloading 0 of 5 files' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByText(
        'Download stopped. Files already downloaded stay available.',
      ),
    ).toBeInTheDocument();
    release();
  });

  it('works without the storage manager', async () => {
    stubFetch(serveAll);
    mountPanel();
    await screen.findByText('Compendium');
    expect(screen.queryByText(/This site uses/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Download everything/ }));
    expect(await screen.findByText(/Download complete/)).toBeInTheDocument();
  });

  it('reads storage without persistence support', async () => {
    Object.defineProperty(navigator, 'storage', {
      configurable: true,
      value: { estimate: () => Promise.resolve({}) },
    });
    stubFetch(serveAll);
    mountPanel();
    expect(
      await screen.findByText(/This site uses 0 MB of about 0 MB/),
    ).toBeInTheDocument();
  });
});

describe('offline notices', () => {
  function mountNotices() {
    render(
      <MemoryRouter>
        <OfflineNotices />
      </MemoryRouter>,
    );
  }

  it('shows the offline notice until dismissed', () => {
    mountNotices();
    expect(screen.queryByRole('status')).toBeNull();
    act(() => useOfflineStore.setState({ online: false }));
    expect(screen.getByRole('status')).toHaveTextContent('You are offline.');
    expect(screen.getByRole('link', { name: 'Offline use' })).toHaveAttribute(
      'href',
      '/data/#offline',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers an update', () => {
    const postMessage = vi.fn();
    const listeners: Array<() => void> = [];
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        addEventListener: (_type: string, listener: () => void) =>
          listeners.push(listener),
      },
    });
    mountNotices();
    act(() =>
      useOfflineStore.setState({ waiting: { postMessage } as unknown as ServiceWorker }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'A new version of Fumble is ready.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByRole('status')).toBeNull();
    act(() =>
      useOfflineStore.setState({ waiting: { postMessage } as unknown as ServiceWorker }),
    );
    const reload = vi.fn();
    act(() => applyUpdate(reload));
    expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    listeners.forEach((listener) => listener());
    listeners.forEach((listener) => listener());
    expect(reload).toHaveBeenCalledTimes(1);
    applyUpdate(reload);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it('uses the page reload by default', () => {
    const listeners: Array<() => void> = [];
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { addEventListener: (_t: string, l: () => void) => listeners.push(l) },
    });
    const reload = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      reload,
    } as unknown as Location);
    useOfflineStore.setState({
      waiting: { postMessage: vi.fn() } as unknown as ServiceWorker,
    });
    mountNotices();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    listeners[0]!();
    expect(reload).toHaveBeenCalled();
  });
});

describe('service worker registration', () => {
  it('skips registration in development or without support', async () => {
    expect(await registerServiceWorker(false)).toBeNull();
    expect(await registerServiceWorker(true)).toBeNull();
  });

  it('registers and offers waiting updates', async () => {
    const containerListeners = new Map<string, () => void>();
    const registrationListeners = new Map<string, () => void>();
    const waiting = { state: 'installed' } as unknown as ServiceWorker;
    const installingListeners: Array<() => void> = [];
    const installing = {
      state: 'installing',
      addEventListener: (_t: string, l: () => void) => installingListeners.push(l),
    } as unknown as ServiceWorker & { state: string };
    const registration = {
      waiting,
      installing: null as ServiceWorker | null,
      addEventListener: (type: string, listener: () => void) =>
        registrationListeners.set(type, listener),
    };
    const container = {
      controller: null as object | null,
      register: vi.fn(() => Promise.resolve(registration)),
      addEventListener: (type: string, listener: () => void) =>
        containerListeners.set(type, listener),
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: container,
    });
    expect(await registerServiceWorker(true, '/base/')).toBe(registration);
    expect(container.register).toHaveBeenCalledWith('/base/sw.js', { scope: '/base/' });
    expect(useOfflineStore.getState()).toMatchObject({
      controlled: false,
      waiting: null,
    });
    containerListeners.get('controllerchange')!();
    expect(useOfflineStore.getState().controlled).toBe(true);
    const postMessage = vi.fn();
    container.controller = { postMessage };
    const entries = vi
      .spyOn(performance, 'getEntriesByType')
      .mockReturnValue([{ name: 'https://fumble.test/a.js' }] as PerformanceEntryList);
    containerListeners.get('controllerchange')!();
    expect(postMessage).toHaveBeenCalledWith({
      type: 'REMEMBER',
      urls: ['https://fumble.test/a.js'],
    });
    entries.mockRestore();

    container.controller = {};
    registrationListeners.get('updatefound')!();
    registration.installing = installing;
    registrationListeners.get('updatefound')!();
    installingListeners[0]!();
    expect(useOfflineStore.getState().waiting).toBeNull();
    (installing as { state: string }).state = 'installed';
    installingListeners[0]!();
    expect(useOfflineStore.getState().waiting).toBe(installing);

    await registerServiceWorker(true, '/');
    expect(useOfflineStore.getState()).toMatchObject({ controlled: true, waiting });
    containerListeners.get('controllerchange')!();
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it('marks failed registration as unsupported', async () => {
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        controller: null,
        register: () => Promise.reject(new Error('blocked')),
        addEventListener: () => undefined,
      },
    });
    expect(await registerServiceWorker(true)).toBeNull();
    expect(useOfflineStore.getState().supported).toBe(false);
  });

  it('follows the connection', () => {
    watchConnection();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    useOfflineStore.setState({ dismissedOffline: true });
    window.dispatchEvent(new Event('offline'));
    expect(useOfflineStore.getState()).toMatchObject({
      online: false,
      dismissedOffline: false,
    });
    online.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(useOfflineStore.getState().online).toBe(true);
  });
});
