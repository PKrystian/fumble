import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NPCS_KEY } from '@/features/npcs/model';
import { useNpcsStore } from '@/features/npcs/store';

const downloads = vi.hoisted(() => vi.fn());
vi.mock('@/features/storage/downloadFile', () => ({ downloadTextFile: downloads }));

import { TOOL_BACKUPS } from './toolBackupAdapters';

const tool = () => TOOL_BACKUPS.find((item) => item.id === 'npcs')!;
const t = (key: string) => key;

describe('backup of a stored tool', () => {
  beforeEach(() => {
    localStorage.clear();
    downloads.mockReset();
    useNpcsStore.setState({ npcs: [], activeId: null });
  });

  it('downloads and restores one tool', async () => {
    useNpcsStore.getState().add();
    expect(tool().count()).toBe(1);
    expect(tool().available()).toBe(true);
    tool().download();
    const [text, filename] = downloads.mock.calls[0]!;
    expect(filename).toBe('fumble-npcs-backup.json');
    useNpcsStore.setState({ npcs: [], activeId: null });
    const restore = tool().parse(text, t);
    expect(restore.empty).toBe(false);
    expect(restore.details).toEqual([{ label: 'data.counts.npcs', value: 1 }]);
    expect(await restore.apply()).toBe(true);
    expect(useNpcsStore.getState().npcs).toHaveLength(1);
  });

  it('reads the tool from a full backup', () => {
    useNpcsStore.getState().add();
    const text = JSON.stringify({
      app: 'fumble',
      version: 1,
      exportedAt: '2026-12-25T00:00:00.000Z',
      data: { [NPCS_KEY]: localStorage.getItem(NPCS_KEY) },
    });
    expect(tool().parse(text, t).details[0]!.value).toBe(1);
  });

  it('rejects other files and reports unreadable or unsaved data', async () => {
    const file = (value: object) =>
      JSON.stringify({ version: 1, exportedAt: '2026-12-25T00:00:00.000Z', ...value });
    expect(() => tool().parse(file({ app: 'fumble-factions' }), t)).toThrow();
    expect(() => tool().parse('{"app":"fumble-npcs"}', t)).toThrow();
    expect(() =>
      tool().parse(file({ app: 'fumble-npcs', stored: { state: 1 } }), t),
    ).toThrow();
    expect(() => tool().parse('x'.repeat(10 * 1024 * 1024 + 1), t)).toThrow(
      'backup-too-large',
    );
    expect(tool().count()).toBe(0);
    localStorage.setItem(NPCS_KEY, '{broken');
    expect(tool().available()).toBe(false);
    expect(tool().count()).toBe(0);
    localStorage.removeItem(NPCS_KEY);
    const empty = tool().parse(
      file({
        app: 'fumble-npcs',
        stored: { state: { npcs: [], activeId: null }, version: 1 },
      }),
      t,
    );
    expect(empty.empty).toBe(true);
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(await empty.apply()).toBe(false);
    write.mockRestore();
  });
});
