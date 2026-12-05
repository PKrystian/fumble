import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSpellbook,
  emptySlots,
  isSpellbook,
  isSpellbookData,
  serializeSpellbooks,
  SPELLBOOK_LIMIT,
  SPELLBOOK_SPELL_LIMIT,
  SPELLBOOKS_KEY,
  type SpellbookSettings,
} from './model';
import { parseSpellbookFile, spellbookBackupText } from './files';

const settings: SpellbookSettings = {
  name: 'Mira',
  edition: '2024',
  classId: 'wizard',
  subclass: '',
  level: 5,
  modifier: 4,
  multiclass: [],
};
const spell = (id: string, level = 1) => ({
  id,
  name: id,
  level,
  prepared: false,
  classId: 'wizard',
});

async function freshStore() {
  vi.resetModules();
  return (await import('./store')).useSpellbookStore;
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('spellbook model', () => {
  it('validates stored books strictly', () => {
    const book = createSpellbook(settings, [spell('fireball', 3)], 10);
    expect(isSpellbook(book)).toBe(true);
    expect(book.slotsUsed).toEqual(emptySlots());
    for (const broken of [
      null,
      { ...book, id: '' },
      { ...book, edition: '5e' },
      { ...book, level: 21 },
      { ...book, modifier: 11 },
      { ...book, spells: [spell('a'), spell('a')] },
      { ...book, spells: [{ ...spell('a'), level: 10 }] },
      { ...book, spells: [{ ...spell('a'), id: '' }] },
      { ...book, hiddenGranted: [1] },
      { ...book, slotsUsed: [0] },
      { ...book, pactUsed: -1 },
      { ...book, createdAt: 1.5 },
      {
        ...book,
        spells: Array.from({ length: SPELLBOOK_SPELL_LIMIT + 1 }, (_, i) =>
          spell(`s${i}`),
        ),
      },
    ])
      expect(isSpellbook(broken)).toBe(false);
    expect(isSpellbookData({ books: [book], activeId: book.id })).toBe(true);
    expect(isSpellbookData({ books: [book], activeId: 'missing' })).toBe(false);
    expect(isSpellbookData({ books: [book, book], activeId: null })).toBe(false);
    expect(isSpellbookData({ books: 'x', activeId: null })).toBe(false);
    expect(isSpellbookData([])).toBe(false);
  });

  it('round-trips tool backups and full Fumble backups', () => {
    const data = { books: [createSpellbook(settings)], activeId: null };
    const file = parseSpellbookFile(spellbookBackupText(data));
    expect(file.data).toEqual(data);
    expect(file.version).toBe(1);
    const full = JSON.stringify({
      app: 'fumble',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { [SPELLBOOKS_KEY]: serializeSpellbooks(data) },
    });
    expect(parseSpellbookFile(full).data).toEqual(data);
    expect(() => parseSpellbookFile('[]')).toThrow('spellbook-backup-invalid');
    expect(() =>
      parseSpellbookFile(
        JSON.stringify({
          app: 'fumble',
          version: 1,
          exportedAt: new Date().toISOString(),
          data: {},
        }),
      ),
    ).toThrow('spellbook-backup-invalid');
    expect(() => parseSpellbookFile('null')).toThrow('spellbook-backup-invalid');
    expect(() =>
      parseSpellbookFile(
        JSON.stringify({ app: 'fumble-spellbooks', version: 1, exportedAt: 'soon' }),
      ),
    ).toThrow('spellbook-backup-invalid');
    expect(() => parseSpellbookFile(' '.repeat(10 * 1024 * 1024 + 1))).toThrow(
      'spellbook-backup-too-large',
    );
  });
});

describe('spellbook store', () => {
  it('creates, edits, duplicates and removes books with undo', async () => {
    const store = await freshStore();
    const id = store.getState().create(settings, [spell('shield')])!;
    expect(store.getState().data.activeId).toBe(id);
    expect(JSON.parse(localStorage.getItem(SPELLBOOKS_KEY)!).state.books).toHaveLength(1);
    store.getState().updateSettings(id, { ...settings, name: 'Renamed', level: 7 });
    expect(store.getState().data.books[0]).toMatchObject({ name: 'Renamed', level: 7 });
    store.getState().updateSettings('missing', settings);
    const copy = store.getState().duplicate(id, 'Copy')!;
    expect(store.getState().data.books.map((book) => book.name)).toEqual([
      'Renamed',
      'Copy',
    ]);
    expect(store.getState().duplicate('missing', 'x')).toBeNull();
    store.getState().setActive(copy);
    store.getState().setActive('missing');
    expect(store.getState().data.activeId).toBe(copy);
    store.getState().remove(copy);
    expect(store.getState().data.activeId).toBe(id);
    expect(store.getState().deleted?.book.id).toBe(copy);
    store.getState().remove('missing');
    expect(store.getState().undoRemove()).toBe(copy);
    expect(store.getState().undoRemove()).toBeNull();
    store.getState().remove(id);
    expect(store.getState().data.activeId).toBe(copy);
    store.getState().remove(copy);
    expect(store.getState().data).toEqual({ books: [], activeId: null });
  });

  it('manages spells, granted spells, slots and rests', async () => {
    const store = await freshStore();
    const id = store.getState().create(settings)!;
    const state = () => store.getState().data.books[0]!;
    expect(store.getState().addSpell(id, spell('fireball', 3))).toBe(true);
    expect(store.getState().addSpell(id, spell('fireball', 3))).toBe(false);
    expect(store.getState().addSpell('missing', spell('x'))).toBe(false);
    store.getState().setPrepared(id, 'fireball', true);
    expect(state().spells[0]!.prepared).toBe(true);
    store.getState().removeSpell(id, 'fireball');
    store.getState().removeSpell(id, 'fireball');
    expect(state().spells).toEqual([]);
    store.getState().hideGranted(id, 'bless');
    store.getState().hideGranted(id, 'bless');
    expect(state().hiddenGranted).toEqual(['bless']);
    store.getState().showGranted(id);
    store.getState().showGranted(id);
    expect(state().hiddenGranted).toEqual([]);
    store.getState().spendSlot(id, 1, 2);
    store.getState().spendSlot(id, 1, 2);
    store.getState().spendSlot(id, 1, 2);
    store.getState().spendSlot(id, 0, 2);
    store.getState().spendSlot(id, 10, 2);
    expect(state().slotsUsed[0]).toBe(2);
    store.getState().recoverSlot(id, 1);
    expect(state().slotsUsed[0]).toBe(1);
    store.getState().recoverSlot(id, 2);
    store.getState().spendPact(id, 1);
    store.getState().spendPact(id, 1);
    expect(state().pactUsed).toBe(1);
    store.getState().rest(id, 'short');
    expect(state()).toMatchObject({ pactUsed: 0 });
    expect(state().slotsUsed[0]).toBe(1);
    store.getState().spendPact(id, 2);
    store.getState().recoverPact(id);
    store.getState().recoverPact(id);
    expect(state().pactUsed).toBe(0);
    store.getState().rest(id, 'long');
    expect(state().slotsUsed).toEqual(emptySlots());
  });

  it('changes only the targeted book', async () => {
    const store = await freshStore();
    const first = store.getState().create(settings)!;
    const second = store.getState().create({ ...settings, name: 'Other' })!;
    store.getState().addSpell(second, spell('shield'));
    store.getState().setPrepared(second, 'shield', true);
    const [a, b] = store.getState().data.books;
    expect(a!.id).toBe(first);
    expect(a!.spells).toEqual([]);
    expect(b!.spells).toEqual([{ ...spell('shield'), prepared: true }]);
  });

  it('respects collection limits', async () => {
    const store = await freshStore();
    const books = Array.from({ length: SPELLBOOK_LIMIT }, () =>
      createSpellbook(settings),
    );
    store.getState().replaceData({ books, activeId: null });
    expect(store.getState().create(settings)).toBeNull();
    expect(store.getState().duplicate(books[0]!.id, 'x')).toBeNull();
    const full = createSpellbook(
      settings,
      Array.from({ length: SPELLBOOK_SPELL_LIMIT }, (_, i) => spell(`s${i}`)),
    );
    store.getState().replaceData({ books: [full], activeId: null });
    expect(store.getState().addSpell(full.id, spell('extra'))).toBe(false);
  });

  it('keeps unreadable data blocked until it is replaced', async () => {
    localStorage.setItem(SPELLBOOKS_KEY, '{broken');
    const store = await freshStore();
    expect(store.getState()).toMatchObject({
      blocked: true,
      saved: false,
      raw: '{broken',
    });
    expect(store.getState().create(settings)).toBeNull();
    expect(localStorage.getItem(SPELLBOOKS_KEY)).toBe('{broken');
    store.getState().reload();
    expect(store.getState().blocked).toBe(true);
    store.getState().replaceUnreadable();
    expect(store.getState()).toMatchObject({ blocked: false, saved: true, raw: null });
    expect(store.getState().create(settings)).not.toBeNull();
  });

  it('reports failed writes and retries them', async () => {
    const store = await freshStore();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.getState().create(settings);
    expect(store.getState().saved).toBe(false);
    store.getState().replaceUnreadable();
    expect(store.getState().data.books).toHaveLength(1);
    setItem.mockRestore();
    store.getState().retrySave();
    expect(store.getState().saved).toBe(true);
  });

  it('follows changes from other tabs only when saved', async () => {
    const store = await freshStore();
    store.getState().create(settings);
    localStorage.setItem(
      SPELLBOOKS_KEY,
      serializeSpellbooks({ books: [], activeId: null }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: SPELLBOOKS_KEY }));
    expect(store.getState().data.books).toEqual([]);
    store.setState({ saved: false });
    localStorage.setItem(
      SPELLBOOKS_KEY,
      serializeSpellbooks({ books: [createSpellbook(settings)], activeId: null }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: SPELLBOOKS_KEY }));
    expect(store.getState().data.books).toEqual([]);
  });

  it('reads an empty store without window storage access errors', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const store = await freshStore();
    expect(store.getState()).toMatchObject({ blocked: true, raw: null });
  });

  it('blocks every change while stored data is unreadable', async () => {
    const kept = createSpellbook(settings);
    localStorage.setItem(
      SPELLBOOKS_KEY,
      serializeSpellbooks({ books: [kept], activeId: null }),
    );
    const store = await freshStore();
    store.getState().remove(kept.id);
    store.setState({ blocked: true });
    store.getState().undoRemove();
    expect(store.getState().data.books).toEqual([]);
    store.setState({ blocked: false });
    store.getState().create(settings);
    store.setState({ blocked: true });
    store.getState().remove(store.getState().data.books[0]!.id);
    expect(store.getState().data.books).toHaveLength(1);
    store.getState().replaceData({ books: [], activeId: null });
    expect(store.getState().data.books).toHaveLength(1);
    expect(
      store.getState().duplicate(store.getState().data.books[0]!.id, 'Copy'),
    ).toBeNull();
  });

  it('keeps the active book when another book is removed', async () => {
    const store = await freshStore();
    const first = store.getState().create(settings)!;
    const second = store.getState().create(settings)!;
    store.getState().remove(first);
    expect(store.getState().data.activeId).toBe(second);
  });

  it('blocks stored data with an invalid shape', async () => {
    localStorage.setItem(SPELLBOOKS_KEY, JSON.stringify({ state: {}, version: 1 }));
    const store = await freshStore();
    expect(store.getState().blocked).toBe(true);
  });

  it('starts empty without a browser window', async () => {
    vi.stubGlobal('window', undefined);
    try {
      const store = await freshStore();
      expect(store.getState()).toMatchObject({ blocked: false, saved: true });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
