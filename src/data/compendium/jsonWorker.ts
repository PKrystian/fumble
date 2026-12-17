interface WorkerResponse {
  ok: boolean;
  value?: unknown;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new Error();
  return response.json();
}

self.onmessage = async (event: MessageEvent<string | string[]>) => {
  try {
    const value = Array.isArray(event.data)
      ? await Promise.all(event.data.map(fetchJson))
      : await fetchJson(event.data);
    self.postMessage({ ok: true, value } satisfies WorkerResponse);
  } catch {
    self.postMessage({ ok: false } satisfies WorkerResponse);
  }
};

export {};
