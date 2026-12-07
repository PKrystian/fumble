import { afterEach, describe, expect, it, vi } from 'vitest';
import { driveClientId } from './config';

describe('drive config', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('reads a trimmed client id', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', ' client.apps ');
    expect(driveClientId()).toBe('client.apps');
  });

  it('returns an empty id when the build has none', () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', undefined);
    expect(driveClientId()).toBe('');
  });
});
