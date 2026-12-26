import {
  ACTIVE_MANIFEST,
  FILES_CACHE,
  MANIFEST_FILE,
  PAGES_CACHE,
  PENDING_MANIFEST,
  STATE_CACHE,
  cacheKey,
  readManifest,
  type OfflineFile,
  type OfflineManifest,
} from './manifest';

export interface WorkerEnvironment {
  caches: CacheStorage;
  fetch: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
  scope: string;
}

export const PAGE_LIMIT = 200;

function offlineResponse(): Response {
  return new Response('Offline', {
    status: 503,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

export function createOfflineWorker({ caches, fetch, scope }: WorkerEnvironment) {
  let active: { manifest: OfflineManifest; files: Map<string, OfflineFile> } | null =
    null;

  const remember = (manifest: OfflineManifest) => {
    active = {
      manifest,
      files: new Map(manifest.files.map((file) => [file.path, file])),
    };
    return active;
  };

  const storedManifest = async (key: string) => {
    const response = await (await caches.open(STATE_CACHE)).match(scope + key);
    return response ? readManifest(await response.json()) : null;
  };

  const current = async () => {
    if (active) return active;
    const manifest = await storedManifest(ACTIVE_MANIFEST);
    return manifest ? remember(manifest) : null;
  };

  const install = async () => {
    const response = await fetch(scope + MANIFEST_FILE, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Offline manifest: HTTP ${response.status}`);
    const manifest = readManifest(await response.json());
    if (!manifest) throw new Error('Offline manifest is invalid');
    const files = new Map(manifest.files.map((file) => [file.path, file]));
    const cache = await caches.open(FILES_CACHE);
    await Promise.all(
      manifest.shell.map(async (path) => {
        const key = cacheKey(scope, files.get(path) ?? { path });
        if (await cache.match(key)) return;
        const file = await fetch(scope + path, { cache: 'no-cache' });
        if (!file.ok) throw new Error(`Offline shell ${path}: HTTP ${file.status}`);
        await cache.put(key, file);
      }),
    );
    await (
      await caches.open(STATE_CACHE)
    ).put(
      scope + PENDING_MANIFEST,
      new Response(JSON.stringify(manifest), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  };

  const activate = async () => {
    const state = await caches.open(STATE_CACHE);
    const manifest = await storedManifest(PENDING_MANIFEST);
    if (!manifest) return;
    await state.put(
      scope + ACTIVE_MANIFEST,
      new Response(JSON.stringify(manifest), {
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await state.delete(scope + PENDING_MANIFEST);
    remember(manifest);
    const keep = new Set(manifest.files.map((file) => cacheKey(scope, file)));
    const cache = await caches.open(FILES_CACHE);
    for (const request of await cache.keys())
      if (!keep.has(request.url)) await cache.delete(request);
  };

  const navigate = async (request: Request) => {
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') {
        const pages = await caches.open(PAGES_CACHE);
        await pages.put(request.url, response.clone());
        const keys = await pages.keys();
        for (const old of keys.slice(0, Math.max(0, keys.length - PAGE_LIMIT)))
          await pages.delete(old);
      }
      return response;
    } catch {
      const page = await (await caches.open(PAGES_CACHE)).match(request.url);
      if (page) return page;
      const state = await current();
      const path = new URL(request.url).pathname.slice(new URL(scope).pathname.length);
      const shells = path === 'pl' || path.startsWith('pl/') ? ['pl/', ''] : [''];
      const files = await caches.open(FILES_CACHE);
      for (const prefix of shells) {
        const file = state?.files.get(`${prefix}index.html`);
        const shell = file && (await files.match(cacheKey(scope, file)));
        if (shell) return shell;
      }
      return offlineResponse();
    }
  };

  const listed = async (request: Request, file: OfflineFile) => {
    const cache = await caches.open(FILES_CACHE);
    const key = cacheKey(scope, file);
    const hit = await cache.match(key);
    if (hit) return hit;
    const response = await fetch(request);
    if (response.status === 200) await cache.put(key, response.clone());
    return response;
  };

  const other = async (request: Request) => {
    try {
      return await fetch(request);
    } catch (error) {
      const hit = await caches.match(request);
      if (hit) return hit;
      throw error;
    }
  };

  const handles = (request: Request) =>
    request.method === 'GET' &&
    request.url.startsWith(scope) &&
    !request.headers.has('range');

  const handle = async (request: Request): Promise<Response> => {
    if (request.mode === 'navigate') return navigate(request);
    const url = new URL(request.url);
    const path = url.pathname.slice(new URL(scope).pathname.length);
    const state = await current();
    const file = url.search ? undefined : state?.files.get(path);
    return file ? listed(request, file) : other(request);
  };

  const remembered = async (urls: readonly string[]) => {
    const state = await current();
    if (!state) return;
    const root = new URL(scope).pathname.length;
    await Promise.allSettled(
      urls
        .filter((url) => url.startsWith(scope))
        .map(async (url) => {
          const { pathname, search } = new URL(url);
          const file = search ? undefined : state.files.get(pathname.slice(root));
          if (file) await listed(new Request(url), file);
        }),
    );
  };

  return { install, activate, handles, handle, remembered };
}
