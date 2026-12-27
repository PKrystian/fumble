import { create } from 'zustand';

interface OfflineState {
  supported: boolean;
  online: boolean;
  controlled: boolean;
  waiting: ServiceWorker | null;
  dismissedOffline: boolean;
}

export const useOfflineStore = create<OfflineState>(() => ({
  supported: import.meta.env.PROD && 'serviceWorker' in navigator,
  online: navigator.onLine !== false,
  controlled: false,
  waiting: null,
  dismissedOffline: false,
}));

let reloadOnChange = false;

export function applyUpdate(reload: () => void = () => window.location.reload()) {
  const { waiting } = useOfflineStore.getState();
  if (!waiting) return;
  reloadOnChange = true;
  const onChange = () => {
    if (reloadOnChange) reload();
    reloadOnChange = false;
  };
  navigator.serviceWorker.addEventListener('controllerchange', onChange, { once: true });
  waiting.postMessage({ type: 'SKIP_WAITING' });
  useOfflineStore.setState({ waiting: null });
}

export function watchConnection() {
  const update = () =>
    useOfflineStore.setState({ online: navigator.onLine, dismissedOffline: false });
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
}

function rememberLoadedFiles(container: ServiceWorkerContainer) {
  container.controller?.postMessage({
    type: 'REMEMBER',
    urls: performance.getEntriesByType('resource').map((entry) => entry.name),
  });
}

export async function registerServiceWorker(
  enabled = import.meta.env.PROD,
  base = import.meta.env.BASE_URL,
): Promise<ServiceWorkerRegistration | null> {
  if (!enabled || !('serviceWorker' in navigator)) return null;
  const container = navigator.serviceWorker;
  useOfflineStore.setState({ controlled: Boolean(container.controller) });
  const firstVisit = !container.controller;
  container.addEventListener('controllerchange', () => {
    useOfflineStore.setState({ controlled: true });
    if (firstVisit) rememberLoadedFiles(container);
  });
  try {
    const registration = await container.register(`${base}sw.js`, { scope: base });
    const offer = (worker: ServiceWorker | null) => {
      if (worker && container.controller) useOfflineStore.setState({ waiting: worker });
    };
    offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') offer(worker);
      });
    });
    return registration;
  } catch {
    useOfflineStore.setState({ supported: false });
    return null;
  }
}
