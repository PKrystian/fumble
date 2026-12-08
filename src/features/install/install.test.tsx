import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstallPanel } from './InstallPanel';
import {
  installApp,
  installMode,
  useInstallStore,
  watchInstall,
  type InstallPromptEvent,
} from './installStore';

function promptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', {
    cancelable: true,
  }) as InstallPromptEvent;
  Object.assign(event, {
    prompt: vi.fn(() => Promise.resolve()),
    userChoice: Promise.resolve({ outcome }),
  });
  return event;
}

function mount(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

const agent = navigator.userAgent;

function setAgent(userAgent: string, maxTouchPoints = 0) {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent });
  Object.defineProperty(navigator, 'maxTouchPoints', {
    configurable: true,
    value: maxTouchPoints,
  });
}

describe('app install', () => {
  beforeEach(() => {
    useInstallStore.setState({ prompt: null, installed: false, ios: false });
  });
  afterEach(() => {
    setAgent(agent);
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'standalone');
  });

  it('works out the install mode', () => {
    const prompt = promptEvent('accepted');
    expect(installMode({ prompt: null, installed: true, ios: true })).toBe('installed');
    expect(installMode({ prompt, installed: false, ios: true })).toBe('prompt');
    expect(installMode({ prompt: null, installed: false, ios: true })).toBe('ios');
    expect(installMode({ prompt: null, installed: false, ios: false })).toBe('none');
  });

  it('detects the platform and listens for the browser install events', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    setAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    watchInstall();
    expect(useInstallStore.getState()).toMatchObject({ installed: false, ios: true });
    setAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5);
    watchInstall();
    expect(useInstallStore.getState().ios).toBe(true);
    setAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true });
    watchInstall();
    expect(useInstallStore.getState()).toMatchObject({ installed: true, ios: false });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    Reflect.deleteProperty(navigator, 'standalone');
    watchInstall();
    expect(useInstallStore.getState().installed).toBe(true);
    vi.stubGlobal('matchMedia', undefined);
    watchInstall();
    expect(useInstallStore.getState().installed).toBe(false);

    const event = promptEvent('accepted');
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(useInstallStore.getState().prompt).toBe(event);
    window.dispatchEvent(new Event('appinstalled'));
    expect(useInstallStore.getState()).toMatchObject({ installed: true, prompt: null });
  });

  it('shows the browser install prompt', async () => {
    expect(await installApp()).toBe(false);
    const accepted = promptEvent('accepted');
    useInstallStore.setState({ prompt: accepted });
    expect(await installApp()).toBe(true);
    expect(accepted.prompt).toHaveBeenCalledOnce();
    expect(useInstallStore.getState()).toMatchObject({ installed: true, prompt: null });
    useInstallStore.setState({ installed: false, prompt: promptEvent('dismissed') });
    expect(await installApp()).toBe(false);
    expect(useInstallStore.getState()).toMatchObject({ installed: false, prompt: null });
  });

  it('explains install for every case', async () => {
    mount(<InstallPanel />);
    expect(screen.getByText(/does not offer a one-click install/)).toBeVisible();
    act(() => useInstallStore.setState({ ios: true }));
    expect(
      screen.getByText('Tap the Share button at the bottom or top of Safari.'),
    ).toBeVisible();
    const event = promptEvent('accepted');
    act(() => useInstallStore.setState({ prompt: event }));
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Install app' })),
    );
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(screen.getByText('Fumble is installed on this device.')).toBeVisible();
  });
});
