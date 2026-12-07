import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteRemote,
  DriveError,
  findRemote,
  readRemote,
  writeRemote,
} from './driveApi';

const fetchMock = vi.fn();
const file = { id: 'file-1', modifiedTime: '2026-12-07T10:00:00.000Z' };

function reply(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
  );
}

describe('drive api', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('finds the sync file in the app folder', async () => {
    fetchMock.mockReturnValueOnce(reply({ files: [file] }));
    await expect(findRemote('token')).resolves.toEqual(file);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const params = new URL(url).searchParams;
    expect(params.get('spaces')).toBe('appDataFolder');
    expect(params.get('q')).toBe("name='fumble-sync.json' and trashed=false");
    expect(init.headers).toEqual({ Authorization: 'Bearer token' });
  });

  it('returns null without a file and rejects malformed lists', async () => {
    fetchMock.mockReturnValueOnce(reply({ files: [] }));
    await expect(findRemote('token')).resolves.toBeNull();
    fetchMock.mockReturnValueOnce(reply({}));
    await expect(findRemote('token')).resolves.toBeNull();
    fetchMock.mockReturnValueOnce(reply({ files: [{ id: 1 }] }));
    await expect(findRemote('token')).rejects.toMatchObject({ status: 502 });
    fetchMock.mockReturnValueOnce(reply({ files: [null] }));
    await expect(findRemote('token')).rejects.toBeInstanceOf(DriveError);
  });

  it('reports the HTTP status of a failed request', async () => {
    fetchMock.mockReturnValueOnce(reply('no', 401));
    await expect(findRemote('token')).rejects.toMatchObject({
      status: 401,
      message: 'drive-401',
    });
  });

  it('reads file contents', async () => {
    fetchMock.mockReturnValueOnce(reply('{"app":"fumble"}'));
    await expect(readRemote('token', 'a/b')).resolves.toBe('{"app":"fumble"}');
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://www.googleapis.com/drive/v3/files/a%2Fb?alt=media',
    );
  });

  it('updates an existing file', async () => {
    fetchMock.mockReturnValueOnce(reply(file));
    await expect(writeRemote('token', '{}', 'file-1')).resolves.toEqual(file);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/upload/drive/v3/files/file-1?uploadType=media');
    expect(init).toMatchObject({ method: 'PATCH', body: '{}' });
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      Authorization: 'Bearer token',
    });
  });

  it('creates the file in the app folder', async () => {
    fetchMock.mockReturnValueOnce(reply(file));
    await expect(writeRemote('token', '{"x":1}', null)).resolves.toEqual(file);
    const [url, init] = fetchMock.mock.calls[0] as [
      string,
      RequestInit & { headers: Record<string, string>; body: string },
    ];
    expect(url).toContain('/upload/drive/v3/files?uploadType=multipart');
    const boundary = init.headers['Content-Type']!.split('boundary=')[1]!;
    expect(init.body).toContain(`--${boundary}`);
    expect(init.body).toContain('"parents":["appDataFolder"]');
    expect(init.body).toContain('{"x":1}');
    expect(init.body.endsWith(`--${boundary}--\r\n`)).toBe(true);
  });

  it('rejects a malformed upload response', async () => {
    fetchMock.mockReturnValueOnce(reply({ id: 'x' }));
    await expect(writeRemote('token', '{}', 'x')).rejects.toMatchObject({ status: 502 });
  });

  it('deletes the file', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response(null, { status: 204 })));
    await expect(deleteRemote('token', 'file-1')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: 'DELETE' });
  });
});
