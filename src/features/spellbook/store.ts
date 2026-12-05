import { create } from 'zustand';
import { followStoredChanges, writeLocalStorage } from '@/features/storage/safeStorage';
import {
  createSpellbook,
  emptySpellbooks,
  readSpellbookBackup,
  reassignSpells,
  SLOT_BONUS_RANGE,
  SPELL_LEVELS,
  SPELLBOOK_LIMIT,
  SPELLBOOK_SPELL_LIMIT,
  SPELLBOOKS_KEY,
  serializeSpellbooks,
  type Spellbook,
  type SpellbookData,
  type SpellbookSettings,
  type SpellbookSpell,
} from './model';

function readSpellbooks() {
  let raw: string | null = null;
  try {
    raw =
      typeof window === 'undefined' ? null : window.localStorage.getItem(SPELLBOOKS_KEY);
    if (raw === null)
      return { data: emptySpellbooks(), saved: true, blocked: false, raw: null };
    const data = readSpellbookBackup(JSON.parse(raw));
    if (!data) throw new Error('invalid-spellbooks');
    return { data, saved: true, blocked: false, raw: null };
  } catch {
    return { data: emptySpellbooks(), saved: false, blocked: true, raw };
  }
}

interface DeletedSpellbook {
  book: Spellbook;
  index: number;
}

interface SpellbookState {
  data: SpellbookData;
  saved: boolean;
  blocked: boolean;
  raw: string | null;
  deleted: DeletedSpellbook | null;
  create: (settings: SpellbookSettings, spells?: SpellbookSpell[]) => string | null;
  updateSettings: (id: string, settings: SpellbookSettings) => void;
  duplicate: (id: string, name: string) => string | null;
  remove: (id: string) => void;
  undoRemove: () => string | null;
  setActive: (id: string) => void;
  addSpell: (id: string, spell: SpellbookSpell) => boolean;
  removeSpell: (id: string, spellId: string) => void;
  setPrepared: (id: string, spellId: string, prepared: boolean) => void;
  hideGranted: (id: string, spellId: string) => void;
  showGranted: (id: string) => void;
  spendSlot: (id: string, level: number, max: number) => void;
  recoverSlot: (id: string, level: number) => void;
  spendPact: (id: string, max: number) => void;
  recoverPact: (id: string) => void;
  rest: (id: string, kind: 'short' | 'long') => void;
  setSlotBonus: (id: string, slotBonus: number[], pactBonus: number) => void;
  retrySave: () => void;
  reload: () => void;
  replaceUnreadable: () => void;
  replaceData: (data: SpellbookData) => void;
}

export const useSpellbookStore = create<SpellbookState>((set, get) => {
  const commit = (data: SpellbookData) => {
    if (get().blocked) return false;
    const saved = writeLocalStorage(SPELLBOOKS_KEY, serializeSpellbooks(data));
    set({ data, saved });
    return true;
  };
  const edit = (id: string, change: (book: Spellbook) => Spellbook | null) => {
    const { data } = get();
    const current = data.books.find((book) => book.id === id);
    const next = current && change(current);
    if (!next) return false;
    return commit({
      ...data,
      books: data.books.map((book) =>
        book.id === id ? { ...next, updatedAt: Date.now() } : book,
      ),
    });
  };
  const setUsed = (book: Spellbook, level: number, delta: number, max: number) => {
    if (level < 1 || level > SPELL_LEVELS) return null;
    const next = book.slotsUsed[level - 1]! + delta;
    if (next < 0 || (delta > 0 && next > max)) return null;
    return {
      ...book,
      slotsUsed: book.slotsUsed.map((value, index) =>
        index === level - 1 ? next : value,
      ),
    };
  };

  return {
    ...readSpellbooks(),
    deleted: null,
    create: (settings, spells = []) => {
      const { data } = get();
      if (data.books.length >= SPELLBOOK_LIMIT) return null;
      const book = createSpellbook(settings, spells);
      return commit({ books: [...data.books, book], activeId: book.id }) ? book.id : null;
    },
    updateSettings: (id, settings) =>
      edit(id, (book) => reassignSpells({ ...book, ...settings })),
    duplicate: (id, name) => {
      const { data } = get();
      const index = data.books.findIndex((book) => book.id === id);
      if (index < 0 || data.books.length >= SPELLBOOK_LIMIT) return null;
      const source = data.books[index]!;
      const now = Date.now();
      const copy = {
        ...source,
        id: crypto.randomUUID(),
        name,
        createdAt: now,
        updatedAt: now,
      };
      const books = [...data.books];
      books.splice(index + 1, 0, copy);
      return commit({ ...data, books }) ? copy.id : null;
    },
    remove: (id) => {
      const { data } = get();
      const index = data.books.findIndex((book) => book.id === id);
      if (index < 0) return;
      const books = data.books.filter((book) => book.id !== id);
      if (
        commit({
          books,
          activeId: data.activeId === id ? (books[0]?.id ?? null) : data.activeId,
        })
      )
        set({ deleted: { book: data.books[index]!, index } });
    },
    undoRemove: () => {
      const { data, deleted } = get();
      if (!deleted || data.books.some((book) => book.id === deleted.book.id)) return null;
      const books = [...data.books];
      books.splice(Math.min(deleted.index, books.length), 0, deleted.book);
      if (!commit({ ...data, books })) return null;
      set({ deleted: null });
      return deleted.book.id;
    },
    setActive: (id) => {
      const { data } = get();
      if (data.activeId !== id && data.books.some((book) => book.id === id))
        commit({ ...data, activeId: id });
    },
    addSpell: (id, spell) => {
      const { data } = get();
      const book = data.books.find((item) => item.id === id);
      if (
        !book ||
        book.spells.length >= SPELLBOOK_SPELL_LIMIT ||
        book.spells.some((item) => item.id === spell.id)
      )
        return false;
      return commit({
        books: data.books.map((item) =>
          item.id === id
            ? { ...item, spells: [...item.spells, spell], updatedAt: Date.now() }
            : item,
        ),
        activeId: id,
      });
    },
    removeSpell: (id, spellId) =>
      void edit(id, (book) =>
        book.spells.some((spell) => spell.id === spellId)
          ? { ...book, spells: book.spells.filter((spell) => spell.id !== spellId) }
          : null,
      ),
    setPrepared: (id, spellId, prepared) =>
      void edit(id, (book) => ({
        ...book,
        spells: book.spells.map((spell) =>
          spell.id === spellId ? { ...spell, prepared } : spell,
        ),
      })),
    hideGranted: (id, spellId) =>
      void edit(id, (book) =>
        book.hiddenGranted.includes(spellId)
          ? null
          : { ...book, hiddenGranted: [...book.hiddenGranted, spellId] },
      ),
    showGranted: (id) =>
      void edit(id, (book) =>
        book.hiddenGranted.length ? { ...book, hiddenGranted: [] } : null,
      ),
    spendSlot: (id, level, max) => void edit(id, (book) => setUsed(book, level, 1, max)),
    recoverSlot: (id, level) => void edit(id, (book) => setUsed(book, level, -1, 0)),
    spendPact: (id, max) =>
      void edit(id, (book) =>
        book.pactUsed < max ? { ...book, pactUsed: book.pactUsed + 1 } : null,
      ),
    recoverPact: (id) =>
      void edit(id, (book) =>
        book.pactUsed > 0 ? { ...book, pactUsed: book.pactUsed - 1 } : null,
      ),
    rest: (id, kind) =>
      void edit(id, (book) => ({
        ...book,
        pactUsed: 0,
        slotsUsed: kind === 'long' ? book.slotsUsed.map(() => 0) : book.slotsUsed,
      })),
    setSlotBonus: (id, slotBonus, pactBonus) => {
      const clamp = (value: number) =>
        Math.min(SLOT_BONUS_RANGE.max, Math.max(SLOT_BONUS_RANGE.min, Math.trunc(value)));
      void edit(id, (book) => ({
        ...book,
        slotBonus: Array.from({ length: SPELL_LEVELS }, (_, index) =>
          clamp(slotBonus[index] ?? 0),
        ),
        pactBonus: clamp(pactBonus),
      }));
    },
    retrySave: () => void commit(get().data),
    replaceData: (data) => {
      if (commit(data)) set({ deleted: null });
    },
    reload: () => set(readSpellbooks()),
    replaceUnreadable: () => {
      const data = emptySpellbooks();
      if (writeLocalStorage(SPELLBOOKS_KEY, serializeSpellbooks(data)))
        set({ data, saved: true, blocked: false, raw: null, deleted: null });
    },
  };
});

followStoredChanges(SPELLBOOKS_KEY, () => {
  const state = useSpellbookStore.getState();
  if (state.saved && !state.blocked) state.reload();
});
