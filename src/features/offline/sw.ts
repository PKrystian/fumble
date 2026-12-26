import { createOfflineWorker } from './worker';

interface WorkerScope {
  registration: { scope: string };
  caches: CacheStorage;
  fetch: typeof fetch;
  skipWaiting: () => Promise<void>;
  clients: { claim: () => Promise<void> };
  addEventListener: (type: string, listener: (event: never) => void) => void;
}

interface ExtendableEvent {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface MessageEvent extends ExtendableEvent {
  data?: { type?: string; urls?: string[] };
}

interface FetchEvent extends ExtendableEvent {
  request: Request;
  respondWith: (response: Promise<Response>) => void;
}

export function startServiceWorker(scope: WorkerScope) {
  const worker = createOfflineWorker({
    caches: scope.caches,
    fetch: (input, init) => scope.fetch(input, init),
    scope: scope.registration.scope,
  });
  scope.addEventListener('install', (event: ExtendableEvent) =>
    event.waitUntil(worker.install()),
  );
  scope.addEventListener('activate', (event: ExtendableEvent) =>
    event.waitUntil(worker.activate().then(() => scope.clients.claim())),
  );
  scope.addEventListener('message', (event: MessageEvent) => {
    if (event.data?.type === 'SKIP_WAITING') void scope.skipWaiting();
    if (event.data?.type === 'REMEMBER' && Array.isArray(event.data.urls))
      event.waitUntil(worker.remembered(event.data.urls));
  });
  scope.addEventListener('fetch', (event: FetchEvent) => {
    if (worker.handles(event.request)) event.respondWith(worker.handle(event.request));
  });
}
