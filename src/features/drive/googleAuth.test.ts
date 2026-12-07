import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRIVE_SCOPE } from './config';

type Callback = (response: Record<string, unknown>) => void;

async function load() {
  vi.resetModules();
  return import('./googleAuth');
}

function installGoogle(granted = true) {
  const config: { callback?: Callback; error_callback?: () => void } = {};
  const requestAccessToken = vi.fn();
  const revoke = vi.fn((_token: string, done: () => void) => done());
  const initTokenClient = vi.fn((options: typeof config) => {
    Object.assign(config, options);
    return { requestAccessToken };
  });
  Object.assign(window, {
    google: {
      accounts: {
        oauth2: { initTokenClient, hasGrantedAllScopes: () => granted, revoke },
      },
    },
  });
  return { config, initTokenClient, requestAccessToken, revoke };
}

describe('google auth', () => {
  beforeEach(() => {
    delete (window as { google?: unknown }).google;
    document.head.querySelectorAll('script').forEach((script) => script.remove());
  });
  afterEach(() => vi.useRealTimers());

  it('resolves at once when Google sign-in is already loaded', async () => {
    installGoogle();
    const { loadGoogleAuth } = await load();
    await expect(loadGoogleAuth()).resolves.toBeUndefined();
    expect(document.head.querySelector('script')).toBeNull();
  });

  it('loads the script once and resolves when it is ready', async () => {
    const { loadGoogleAuth, GOOGLE_AUTH_URL } = await load();
    const first = loadGoogleAuth();
    const second = loadGoogleAuth();
    const scripts = document.head.querySelectorAll('script');
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.src).toBe(GOOGLE_AUTH_URL);
    scripts[0]!.dispatchEvent(new Event('load'));
    await expect(first).resolves.toBeUndefined();
    expect(second).toBe(first);
  });

  it('rejects a failed load and allows a new attempt', async () => {
    const { loadGoogleAuth } = await load();
    const failed = loadGoogleAuth();
    document.head.querySelector('script')!.dispatchEvent(new Event('error'));
    await expect(failed).rejects.toThrow('drive-auth-load');
    expect(document.head.querySelector('script')).toBeNull();
    void loadGoogleAuth();
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
  });

  it('rejects a token request without Google sign-in', async () => {
    const { requestDriveToken } = await load();
    await expect(requestDriveToken('client')).rejects.toThrow('drive-auth-load');
  });

  it('returns a token that expires a minute early', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const google = installGoogle();
    const { requestDriveToken } = await load();
    const pending = requestDriveToken('client');
    expect(google.initTokenClient).toHaveBeenCalledWith(
      expect.objectContaining({ client_id: 'client', scope: DRIVE_SCOPE }),
    );
    expect(google.requestAccessToken).toHaveBeenCalled();
    google.config.callback!({ access_token: 'token', expires_in: 120 });
    await expect(pending).resolves.toEqual({
      accessToken: 'token',
      expiresAt: 1_060_000,
    });
  });

  it('uses an hour when Google gives no lifetime', async () => {
    vi.useFakeTimers({ now: 0 });
    const google = installGoogle();
    const { requestDriveToken } = await load();
    const pending = requestDriveToken('client');
    google.config.callback!({ access_token: 'token' });
    await expect(pending).resolves.toEqual({
      accessToken: 'token',
      expiresAt: 3_540_000,
    });
  });

  it('rejects denied, partial, and closed sign-ins', async () => {
    let google = installGoogle();
    const { requestDriveToken } = await load();
    let pending = requestDriveToken('client');
    google.config.callback!({ error: 'access_denied' });
    await expect(pending).rejects.toThrow('drive-auth-denied');

    pending = requestDriveToken('client');
    google.config.callback!({});
    await expect(pending).rejects.toThrow('drive-auth-denied');

    google = installGoogle(false);
    pending = requestDriveToken('client');
    google.config.callback!({ access_token: 'token' });
    await expect(pending).rejects.toThrow('drive-auth-scope');

    pending = requestDriveToken('client');
    google.config.error_callback!();
    await expect(pending).rejects.toThrow('drive-auth-closed');
  });

  it('revokes a token when Google sign-in is loaded', async () => {
    const { revokeDriveToken } = await load();
    expect(() => revokeDriveToken('token')).not.toThrow();
    const google = installGoogle();
    revokeDriveToken('token');
    expect(google.revoke).toHaveBeenCalledWith('token', expect.any(Function));
  });
});
