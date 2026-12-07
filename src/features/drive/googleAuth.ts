import { DRIVE_SCOPE } from './config';

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/gsi/client';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface TokenClient {
  requestAccessToken(): void;
}

interface GoogleOauth {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback: () => void;
  }): TokenClient;
  hasGrantedAllScopes(response: TokenResponse, scope: string): boolean;
  revoke(token: string, done: () => void): void;
}

type GoogleWindow = Window & { google?: { accounts?: { oauth2?: GoogleOauth } } };

export interface DriveToken {
  accessToken: string;
  expiresAt: number;
}

function oauth(): GoogleOauth | undefined {
  return (window as GoogleWindow).google?.accounts?.oauth2;
}

let loading: Promise<void> | null = null;

export function loadGoogleAuth(): Promise<void> {
  if (oauth()) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GOOGLE_AUTH_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('drive-auth-load'));
    };
    document.head.append(script);
  });
  return loading;
}

export function requestDriveToken(clientId: string): Promise<DriveToken> {
  const api = oauth();
  if (!api) return Promise.reject(new Error('drive-auth-load'));
  return new Promise((resolve, reject) => {
    api
      .initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        callback: (response) => {
          if (response.error || !response.access_token) {
            reject(new Error('drive-auth-denied'));
          } else if (!api.hasGrantedAllScopes(response, DRIVE_SCOPE)) {
            reject(new Error('drive-auth-scope'));
          } else {
            resolve({
              accessToken: response.access_token,
              expiresAt: Date.now() + ((response.expires_in ?? 3600) - 60) * 1000,
            });
          }
        },
        error_callback: () => reject(new Error('drive-auth-closed')),
      })
      .requestAccessToken();
  });
}

export function revokeDriveToken(token: string): void {
  oauth()?.revoke(token, () => undefined);
}
