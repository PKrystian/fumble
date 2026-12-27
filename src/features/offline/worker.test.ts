import { describe, expect, it, vi } from 'vitest';
import {
  ACTIVE_MANIFEST,
  FILES_CACHE,
  PAGES_CACHE,
  PENDING_MANIFEST,
  STATE_CACHE,
  cacheKey,
  classifyFile,
  needsRevision,
  readManifest,
  type OfflineManifest,
} from './manifest';
import { startServiceWorker } from './sw';
import { PAGE_LIMIT, createOfflineWorker } from './worker';

const SCOPE = 'https://fumble.test/';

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
  async match(request: RequestInfo | URL) {
    for (const cache of this.named.values()) {
      const hit = await cache.match(request);
      if (hit) return hit;
    }
    return undefined;
  }
}

const manifest: OfflineManifest = {
  version: 'v1',
  shell: ['index.html', 'assets/index-abcdefgh.js'],
  files: [
    { path: 'index.html', size: 10, group: 'app', rev: 'r1' },
    { path: 'pl/index.html', size: 10, group: 'app', rev: 'p1' },
    { path: 'assets/index-abcdefgh.js', size: 20, group: 'app' },
    { path: 'assets/spells-abcdefgh.json', size: 30, group: 'compendium' },
  ],
};

function navigation(url: string) {
  const request = new Request(url);
  Object.defineProperty(request, 'mode', { value: 'navigate' });
  return request;
}

function basic(body: string, status = 200) {
  const response = new Response(body, { status });
  Object.defineProperty(response, 'type', { value: 'basic' });
  return response;
}

function setup(responses: Record<string, () => Response | Promise<Response>> = {}) {
  const caches = new FakeCaches();
  const fetch = vi.fn(async (input: RequestInfo) => {
    const url = keyOf(input);
    const make = responses[url];
    if (!make) throw new TypeError('offline');
    return make();
  });
  const worker = createOfflineWorker({
    caches: caches as unknown as CacheStorage,
    fetch,
    scope: SCOPE,
  });
  return { caches, fetch, worker };
}

const serve = (
  extra: Record<string, () => Response> = {},
): Record<string, () => Response> => ({
  [`${SCOPE}offline-manifest.json`]: () => Response.json(manifest),
  [`${SCOPE}index.html`]: () => new Response('<html>en</html>'),
  [`${SCOPE}assets/index-abcdefgh.js`]: () => new Response('js'),
  ...extra,
});

async function installed(extra: Record<string, () => Response> = {}) {
  const context = setup(serve(extra));
  await context.worker.install();
  await context.worker.activate();
  return context;
}

describe('offline manifest helpers', () => {
  it('classifies build files', () => {
    expect(classifyFile('assets/transformers.web-abc.js')).toBeNull();
    expect(classifyFile('assets/ort-wasm.wasm')).toBeNull();
    expect(classifyFile('compendium/spells/index.html')).toBeNull();
    expect(classifyFile('sitemap-books.xml')).toBeNull();
    expect(classifyFile('.well-known/security.txt')).toBeNull();
    expect(classifyFile('sw.js')).toBeNull();
    expect(classifyFile('data/book/phb.json.gz')).toBe('books');
    expect(classifyFile('wiki-assets/a.webp')).toBe('wiki');
    expect(classifyFile('campaign-maps/b.jpg')).toBe('wiki');
    expect(classifyFile('assets/bestiary-abc123XY.json')).toBe('compendium');
    expect(classifyFile('bestiary-references-pl.json')).toBe('compendium');
    expect(classifyFile('assets/compendium-bestiary-pl-3-abc123XY.json')).toBe(
      'compendium',
    );
    expect(classifyFile('assets/compendium-spells-pl-3-abc123XY.json')).toBe('app');
    expect(classifyFile('assets/names-abc123XY.json')).toBe('app');
    expect(classifyFile('assets/index-abc123XY.js')).toBe('app');
    expect(classifyFile('search-index-en.json')).toBe('app');
    expect(needsRevision('assets/index-abc123XY.js')).toBe(false);
    expect(needsRevision('fonts/a.woff2')).toBe(true);
    expect(cacheKey(SCOPE, { path: 'a.js' })).toBe(`${SCOPE}a.js`);
    expect(cacheKey(SCOPE, { path: 'a.css', rev: 'x' })).toBe(`${SCOPE}a.css?__rev=x`);
  });

  it('validates manifests', () => {
    expect(readManifest(manifest)).toBe(manifest);
    for (const invalid of [
      null,
      'x',
      { ...manifest, version: 1 },
      { ...manifest, shell: 'index.html' },
      { ...manifest, shell: [1] },
      { ...manifest, files: {} },
      { ...manifest, files: [null] },
      { ...manifest, files: [{ path: 'a', size: '1', group: 'app' }] },
      { ...manifest, files: [{ path: 'a', size: 1, group: 'other' }] },
      { ...manifest, files: [{ path: 'a', size: 1, group: 'app', rev: 2 }] },
      { ...manifest, files: [{ path: 1, size: 1, group: 'app' }] },
    ])
      expect(readManifest(invalid)).toBeNull();
  });
});

describe('offline worker', () => {
  it('installs the shell and activates the manifest', async () => {
    const { caches, fetch, worker } = setup(serve());
    const files = await caches.open(FILES_CACHE);
    await files.put(`${SCOPE}assets/index-abcdefgh.js`, new Response('cached'));
    await files.put(`${SCOPE}old.js`, new Response('old'));
    await worker.activate();
    expect(
      await (await caches.open(STATE_CACHE)).match(SCOPE + ACTIVE_MANIFEST),
    ).toBeUndefined();
    await worker.install();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await files.match(`${SCOPE}index.html?__rev=r1`)).toBeDefined();
    expect(
      await (await caches.open(STATE_CACHE)).match(SCOPE + PENDING_MANIFEST),
    ).toBeDefined();
    await worker.activate();
    const state = await caches.open(STATE_CACHE);
    expect(await state.match(SCOPE + PENDING_MANIFEST)).toBeUndefined();
    expect(await (await state.match(SCOPE + ACTIVE_MANIFEST))!.json()).toEqual(manifest);
    expect([...files.store.keys()]).toEqual([
      `${SCOPE}assets/index-abcdefgh.js`,
      `${SCOPE}index.html?__rev=r1`,
    ]);
  });

  it('caches shell files that the manifest does not list', async () => {
    const { worker, caches } = setup({
      [`${SCOPE}offline-manifest.json`]: () =>
        Response.json({ version: 'v2', shell: ['extra.js'], files: [] }),
      [`${SCOPE}extra.js`]: () => new Response('extra'),
    });
    await worker.install();
    expect((await caches.open(FILES_CACHE)).store.has(`${SCOPE}extra.js`)).toBe(true);
  });

  it('fails the install on a bad manifest or shell file', async () => {
    await expect(setup().worker.install()).rejects.toThrow('offline');
    await expect(
      setup({
        [`${SCOPE}offline-manifest.json`]: () => new Response('', { status: 500 }),
      }).worker.install(),
    ).rejects.toThrow('HTTP 500');
    await expect(
      setup({
        [`${SCOPE}offline-manifest.json`]: () => Response.json({}),
      }).worker.install(),
    ).rejects.toThrow('invalid');
    await expect(
      setup(
        serve({ [`${SCOPE}index.html`]: () => new Response('', { status: 404 }) }),
      ).worker.install(),
    ).rejects.toThrow('Offline shell index.html: HTTP 404');
  });

  it('decides which requests to handle', () => {
    const { worker } = setup();
    expect(worker.handles(new Request(`${SCOPE}a.js`))).toBe(true);
    expect(worker.handles(new Request(`${SCOPE}a.js`, { method: 'POST' }))).toBe(false);
    expect(worker.handles(new Request('https://hf.co/model.bin'))).toBe(false);
    expect(
      worker.handles(new Request(`${SCOPE}a.mp3`, { headers: { range: 'bytes=0-' } })),
    ).toBe(false);
  });

  it('serves listed files from the cache and stores misses', async () => {
    const { worker, fetch, caches } = await installed({
      [`${SCOPE}assets/spells-abcdefgh.json`]: () => new Response('spells'),
    });
    const spells = new Request(`${SCOPE}assets/spells-abcdefgh.json`);
    expect(await (await worker.handle(spells)).text()).toBe('spells');
    fetch.mockClear();
    expect(await (await worker.handle(spells)).text()).toBe('spells');
    expect(fetch).not.toHaveBeenCalled();
    const missing = setup({
      [`${SCOPE}assets/spells-abcdefgh.json`]: () => new Response('', { status: 404 }),
    });
    await (
      await missing.caches.open(STATE_CACHE)
    ).put(SCOPE + ACTIVE_MANIFEST, Response.json(manifest));
    expect((await missing.worker.handle(spells)).status).toBe(404);
    expect((await missing.caches.open(FILES_CACHE)).store.size).toBe(0);
    expect((await caches.open(FILES_CACHE)).store.has(spells.url)).toBe(true);
  });

  it('keeps files that the page loaded before the worker took over', async () => {
    const spells = `${SCOPE}assets/spells-abcdefgh.json`;
    const urls = [
      spells,
      `${SCOPE}assets/unknown.js`,
      `${spells}?v=1`,
      `${SCOPE}pl/index.html`,
      'https://other.test/x.js',
    ];
    const { worker, fetch, caches } = await installed({
      [spells]: () => new Response('spells'),
    });
    fetch.mockClear();
    await worker.remembered(urls);
    expect(fetch.mock.calls.map(([request]) => keyOf(request))).toEqual([
      spells,
      `${SCOPE}pl/index.html`,
    ]);
    expect((await caches.open(FILES_CACHE)).store.has(spells)).toBe(true);
    const idle = setup();
    await idle.worker.remembered(urls);
    expect(idle.fetch).not.toHaveBeenCalled();
  });

  it('passes other requests to the network with a cache fallback', async () => {
    const { worker, caches } = await installed({
      [`${SCOPE}search-index-en.json`]: () => new Response('index'),
    });
    expect(
      await (await worker.handle(new Request(`${SCOPE}search-index-en.json`))).text(),
    ).toBe('index');
    await (await caches.open('other')).put(`${SCOPE}photo.png`, new Response('photo'));
    expect(await (await worker.handle(new Request(`${SCOPE}photo.png`))).text()).toBe(
      'photo',
    );
    await expect(worker.handle(new Request(`${SCOPE}missing.png`))).rejects.toThrow(
      'offline',
    );
    await expect(
      worker.handle(new Request(`${SCOPE}assets/spells-abcdefgh.json?x=1`)),
    ).rejects.toThrow('offline');
    const fresh = setup();
    await expect(fresh.worker.handle(new Request(`${SCOPE}a.js`))).rejects.toThrow(
      'offline',
    );
  });

  it('keeps visited pages and falls back to the shell offline', async () => {
    const pages: Record<string, () => Response> = {};
    for (let index = 0; index <= PAGE_LIMIT; index++)
      pages[`${SCOPE}page/${index}/`] = () => basic(`page ${index}`);
    pages[`${SCOPE}opaque/`] = () => new Response('opaque');
    const { worker, caches } = await installed(pages);
    const visit = (path: string) => worker.handle(navigation(SCOPE + path));
    for (let index = 0; index <= PAGE_LIMIT; index++) await visit(`page/${index}/`);
    expect(await (await visit('opaque/')).text()).toBe('opaque');
    const stored = (await caches.open(PAGES_CACHE)).store;
    expect(stored.size).toBe(PAGE_LIMIT);
    expect(stored.has(`${SCOPE}page/0/`)).toBe(false);
    expect(stored.has(`${SCOPE}opaque/`)).toBe(false);

    const offline = createOfflineWorker({
      caches: caches as unknown as CacheStorage,
      fetch: () => Promise.reject(new TypeError('offline')),
      scope: SCOPE,
    });
    const go = (path: string) =>
      offline.handle(navigation(SCOPE + path)).then((r) => r.text());
    expect(await go(`page/${PAGE_LIMIT}/`)).toBe(`page ${PAGE_LIMIT}`);
    expect(await go('character/x/')).toBe('<html>en</html>');
    expect(await go('pl/character/x/')).toBe('<html>en</html>');
    await (
      await caches.open(FILES_CACHE)
    ).put(`${SCOPE}pl/index.html?__rev=p1`, new Response('pl'));
    expect(await go('pl')).toBe('pl');
    expect(await go('pl/x/')).toBe('pl');
    await (await caches.open(FILES_CACHE)).delete(`${SCOPE}index.html?__rev=r1`);
    const missing = await offline.handle(navigation(`${SCOPE}x/`));
    expect(missing.status).toBe(503);
    const empty = createOfflineWorker({
      caches: new FakeCaches() as unknown as CacheStorage,
      fetch: () => Promise.reject(new TypeError('offline')),
      scope: SCOPE,
    });
    expect((await empty.handle(navigation(`${SCOPE}x/`))).status).toBe(503);
  });
});

describe('service worker events', () => {
  it('wires install, activate, messages, and fetches', async () => {
    const listeners = new Map<string, (event: never) => void>();
    const caches = new FakeCaches();
    const scope = {
      registration: { scope: SCOPE },
      caches: caches as unknown as CacheStorage,
      fetch: vi.fn(async (input: RequestInfo) => serve()[keyOf(input)]!()),
      skipWaiting: vi.fn(() => Promise.resolve()),
      clients: { claim: vi.fn(() => Promise.resolve()) },
      addEventListener: (type: string, listener: (event: never) => void) => {
        listeners.set(type, listener);
      },
    };
    startServiceWorker(scope as unknown as Parameters<typeof startServiceWorker>[0]);
    const fire = async (type: string, event: object) => {
      let pending: Promise<unknown> = Promise.resolve();
      listeners.get(type)!({
        ...event,
        waitUntil: (promise: Promise<unknown>) => (pending = promise),
        respondWith: (promise: Promise<unknown>) => (pending = promise),
      } as never);
      return pending;
    };
    await fire('install', {});
    await fire('activate', {});
    expect(scope.clients.claim).toHaveBeenCalled();
    await fire('message', { data: { type: 'OTHER' } });
    await fire('message', {});
    expect(scope.skipWaiting).not.toHaveBeenCalled();
    await fire('message', { data: { type: 'SKIP_WAITING' } });
    expect(scope.skipWaiting).toHaveBeenCalled();
    await fire('message', { data: { type: 'REMEMBER', urls: [`${SCOPE}index.html`] } });
    await fire('message', { data: { type: 'REMEMBER' } });
    const response = (await fire('fetch', {
      request: new Request(`${SCOPE}index.html`),
    })) as Response;
    expect(await response.text()).toBe('<html>en</html>');
    const outside = await fire('fetch', { request: new Request('https://hf.co/x') });
    expect(outside).toBeUndefined();
  });

  it('starts from the worker global', async () => {
    vi.resetModules();
    const start = vi.fn();
    vi.doMock('./sw', () => ({ startServiceWorker: start }));
    await import('./swEntry');
    expect(start).toHaveBeenCalledWith(self);
    vi.doUnmock('./sw');
  });
});
