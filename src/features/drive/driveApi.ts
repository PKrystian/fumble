import { DRIVE_FILE_NAME } from './config';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FIELDS = 'id,modifiedTime';

export interface RemoteFile {
  id: string;
  modifiedTime: string;
}

export class DriveError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`drive-${status}`);
    this.status = status;
  }
}

async function call(token: string, url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new DriveError(response.status);
  return response;
}

function isRemoteFile(value: unknown): value is RemoteFile {
  if (typeof value !== 'object' || value === null) return false;
  const file = value as Partial<RemoteFile>;
  return typeof file.id === 'string' && typeof file.modifiedTime === 'string';
}

async function readFile(response: Response): Promise<RemoteFile> {
  const body: unknown = await response.json();
  if (!isRemoteFile(body)) throw new DriveError(502);
  return body;
}

export async function findRemote(token: string): Promise<RemoteFile | null> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${DRIVE_FILE_NAME}' and trashed=false`,
    fields: `files(${FIELDS})`,
    orderBy: 'modifiedTime desc',
    pageSize: '1',
  });
  const response = await call(token, `${API}/files?${params.toString()}`);
  const body = (await response.json()) as { files?: unknown[] };
  const file = body.files?.[0];
  if (file === undefined) return null;
  if (!isRemoteFile(file)) throw new DriveError(502);
  return file;
}

export async function readRemote(token: string, id: string): Promise<string> {
  const response = await call(token, `${API}/files/${encodeURIComponent(id)}?alt=media`);
  return response.text();
}

export async function writeRemote(
  token: string,
  text: string,
  id: string | null,
): Promise<RemoteFile> {
  if (id) {
    return readFile(
      await call(
        token,
        `${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: text,
        },
      ),
    );
  }
  const boundary = `fumble-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    name: DRIVE_FILE_NAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    text,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  return readFile(
    await call(token, `${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }),
  );
}

export async function deleteRemote(token: string, id: string): Promise<void> {
  await call(token, `${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
