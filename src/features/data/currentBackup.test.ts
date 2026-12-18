import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOK_READING_KEY } from '@/features/books/readingData';
import { ENCOUNTER_KEY } from '@/features/dm/encounterModel';
import { INITIATIVE_KEY } from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { currentBackup } from './currentBackup';

const h = vi.hoisted(() => ({
  data: {} as Record<string, string>,
  reading: { status: 'ready', data: null as unknown },
  encounter: { blocked: false, saved: true, data: {} },
  empty: {},
}));

vi.mock('./backupFile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./backupFile')>()),
  createBackup: () => ({
    app: 'fumble',
    version: 1,
    exportedAt: '2026-12-07T10:00:00.000Z',
    data: { ...h.data },
  }),
}));
vi.mock('@/features/books/readingStore', () => ({
  useBookReading: { getState: () => h.reading },
}));
vi.mock('@/features/books/readingData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/books/readingData')>()),
  emptyBookReading: h.empty,
  serializeBookReading: () => 'reading',
  parseBookReading: (raw: string) => (raw === 'bad' ? null : {}),
}));
vi.mock('@/features/initiative/model', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/initiative/model')>()),
  parseStoredInitiative: (raw: string) => (raw === 'bad' ? null : {}),
}));
vi.mock('@/features/dm/encounterModel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/dm/encounterModel')>()),
  parseStoredEncounter: (raw: string) => (raw === 'bad' ? null : {}),
}));
vi.mock('@/features/dm/encounterStore', () => ({
  useEncounterStore: { getState: () => h.encounter },
  serializeEncounter: () => 'encounter',
}));

describe('current backup', () => {
  beforeEach(() => {
    h.data = {};
    h.reading = { status: 'ready', data: h.empty };
    h.encounter = { blocked: false, saved: true, data: {} };
  });

  it('adds reading progress and an encounter draft that are not saved yet', () => {
    h.reading = { status: 'unsaved', data: { positions: {} } };
    h.encounter = { blocked: false, saved: false, data: {} };
    useInitiativeStore.setState({ dirty: true });
    const { data } = currentBackup();
    useInitiativeStore.setState({ dirty: false });
    expect(data[INITIATIVE_KEY]).toEqual(expect.any(String));
    expect(data[BOOK_READING_KEY]).toBe('reading');
    expect(data[ENCOUNTER_KEY]).toBe('encounter');
  });

  it('drops unreadable stored entries', () => {
    h.data = {
      [BOOK_READING_KEY]: 'bad',
      [INITIATIVE_KEY]: 'bad',
      [ENCOUNTER_KEY]: 'bad',
    };
    h.encounter = { blocked: true, saved: true, data: {} };
    const { data } = currentBackup();
    expect(data).not.toHaveProperty(BOOK_READING_KEY);
    expect(data).not.toHaveProperty(INITIATIVE_KEY);
    expect(data).not.toHaveProperty(ENCOUNTER_KEY);
  });

  it('keeps readable stored entries', () => {
    h.data = { [BOOK_READING_KEY]: 'ok', [INITIATIVE_KEY]: 'ok', [ENCOUNTER_KEY]: 'ok' };
    h.encounter = { blocked: true, saved: true, data: {} };
    const { data } = currentBackup();
    expect(data).toMatchObject({
      [BOOK_READING_KEY]: 'ok',
      [INITIATIVE_KEY]: 'ok',
      [ENCOUNTER_KEY]: 'ok',
    });
  });
});
