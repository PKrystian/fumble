import { create } from 'zustand';

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode = 'installed' | 'prompt' | 'ios' | 'none';

interface InstallState {
  prompt: InstallPromptEvent | null;
  installed: boolean;
  ios: boolean;
}

function standalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function appleMobile(): boolean {
  const { userAgent, maxTouchPoints } = navigator;
  return (
    /iPhone|iPad|iPod/.test(userAgent) ||
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  );
}

export const useInstallStore = create<InstallState>(() => ({
  prompt: null,
  installed: false,
  ios: false,
}));

export function installMode(state: InstallState): InstallMode {
  if (state.installed) return 'installed';
  if (state.prompt) return 'prompt';
  return state.ios ? 'ios' : 'none';
}

export function useInstallMode(): InstallMode {
  return useInstallStore(installMode);
}

export function watchInstall(): void {
  useInstallStore.setState({ installed: standalone(), ios: appleMobile() });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    useInstallStore.setState({ prompt: event as InstallPromptEvent });
  });
  window.addEventListener('appinstalled', () =>
    useInstallStore.setState({ installed: true, prompt: null }),
  );
}

export async function installApp(): Promise<boolean> {
  const { prompt } = useInstallStore.getState();
  if (!prompt) return false;
  useInstallStore.setState({ prompt: null });
  await prompt.prompt();
  const { outcome } = await prompt.userChoice;
  if (outcome === 'accepted') useInstallStore.setState({ installed: true });
  return outcome === 'accepted';
}
