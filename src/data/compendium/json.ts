import JsonWorker from './jsonWorker?worker';

interface WorkerResponse {
  ok: boolean;
  value?: unknown;
}

function fetchJson<T>(url: string): Promise<T> {
  return fetch(url).then((response) => {
    if (!response.ok) throw new Error(`Failed to load JSON: ${url}`);
    return response.json() as Promise<T>;
  });
}

function loadInWorker<T>(request: string | string[], label: string): Promise<T> | null {
  let worker: Worker;
  try {
    worker = new JsonWorker();
  } catch {
    return null;
  }
  return new Promise<T>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      worker.terminate();
      if (event.data.ok) {
        resolve(event.data.value as T);
        return;
      }
      reject(new Error(`Failed to load JSON: ${label}`));
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error(`Failed to load JSON: ${label}`));
    };
    worker.postMessage(request);
  });
}

export function loadJson<T>(url: string, offload = false): Promise<T> {
  if (!offload || typeof Worker === 'undefined') return fetchJson<T>(url);
  return loadInWorker<T>(url, url) ?? fetchJson<T>(url);
}

export function loadJsonList<T>(urls: string[], offload = false): Promise<T[]> {
  const onMainThread = () => Promise.all(urls.map((url) => fetchJson<T>(url)));
  if (!offload || typeof Worker === 'undefined') return onMainThread();
  return loadInWorker<T[]>(urls, urls[0] ?? '') ?? onMainThread();
}
