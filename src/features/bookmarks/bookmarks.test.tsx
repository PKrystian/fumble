import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateBackupEntry } from '@/features/data/backupValidation';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { FavoritesPage } from './FavoritesPage';
import {
  BOOKMARKS_KEY,
  BOOKMARK_LIMIT,
  NOTE_MAX,
  bookmarkKey,
  cleanName,
  isBookmarksBackup,
  readBookmark,
  readBookmarks,
  type Bookmark,
} from './model';
import { useBookmarkStore } from './store';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
vi.mock('@/features/compendium/referenceHint', () => ({
  loadReferenceNames: (id: string) =>
    id === 'spells'
      ? Promise.resolve(new Map([['fireball', 'Fireball']]))
      : Promise.reject(new Error('offline')),
}));

const spell = { category: 'spells', id: 'fireball', name: 'Fireball' };

function mark(changes: Partial<Bookmark> = {}): Bookmark {
  return { ...spell, favorite: true, note: '', updatedAt: 1, ...changes };
}

function many(count: number) {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => {
      const item = mark({ id: `s${index}` });
      return [bookmarkKey(item.category, item.id), item];
    }),
  );
}

describe('bookmark model', () => {
  it('reads valid bookmarks only', () => {
    expect(readBookmark(mark())).toEqual(mark());
    expect(readBookmark(mark({ favorite: false, note: 'Hi' }))).not.toBeNull();
    expect(readBookmark(mark({ favorite: false, note: '  ' }))).toBeNull();
    expect(readBookmark(mark({ id: 'a/b' }))).toBeNull();
    expect(readBookmark(mark({ id: ' x' }))).toBeNull();
    expect(readBookmark(mark({ category: '' }))).toBeNull();
    expect(readBookmark(mark({ name: 'x'.repeat(201) }))).toBeNull();
    expect(readBookmark(mark({ note: 'x'.repeat(NOTE_MAX + 1) }))).toBeNull();
    expect(readBookmark({ ...mark(), favorite: 'yes' })).toBeNull();
    expect(readBookmark(mark({ updatedAt: -1 }))).toBeNull();
    expect(readBookmark(null)).toBeNull();
    expect(readBookmarks({ 'spells/fireball': mark() })).toEqual({
      'spells/fireball': mark(),
    });
    expect(readBookmarks({ wrong: mark() })).toBeNull();
    expect(readBookmarks([])).toBeNull();
    expect(readBookmarks(many(BOOKMARK_LIMIT + 1))).toBeNull();
    expect(cleanName('  Fire   ball ')).toBe('Fire ball');
  });

  it('validates backups', () => {
    const backup = { version: 1, state: { bookmarks: { 'spells/fireball': mark() } } };
    expect(isBookmarksBackup(backup)).toBe(true);
    expect(isBookmarksBackup({ version: 1, state: {} })).toBe(true);
    expect(isBookmarksBackup({ version: 2, state: {} })).toBe(false);
    expect(isBookmarksBackup({ version: 1, state: { other: 1 } })).toBe(false);
    expect(isBookmarksBackup({ version: 1 })).toBe(false);
    expect(() => validateBackupEntry(BOOKMARKS_KEY, backup)).not.toThrow();
    expect(() => validateBackupEntry(BOOKMARKS_KEY, { version: 1, state: [] })).toThrow(
      'backup-invalid-data',
    );
  });
});

describe('bookmark store', () => {
  beforeEach(() => useBookmarkStore.setState({ bookmarks: {} }));

  it('toggles favorites and notes and drops empty bookmarks', () => {
    const store = () => useBookmarkStore.getState();
    expect(store().toggleFavorite(spell)).toBe(true);
    expect(store().bookmarks['spells/fireball']).toMatchObject({
      favorite: true,
      note: '',
    });
    expect(store().setNote(spell, 'x'.repeat(NOTE_MAX + 10))).toBe(true);
    expect(store().bookmarks['spells/fireball']!.note).toHaveLength(NOTE_MAX);
    store().toggleFavorite(spell);
    expect(store().bookmarks['spells/fireball']).toMatchObject({ favorite: false });
    store().setNote(spell, '');
    expect(store().bookmarks).toEqual({});
    store().setNote(spell, 'Note');
    store().remove('spells/fireball');
    expect(store().bookmarks).toEqual({});
  });

  it('refuses new bookmarks past the limit and keeps existing ones editable', () => {
    useBookmarkStore.setState({ bookmarks: many(BOOKMARK_LIMIT) });
    const store = useBookmarkStore.getState();
    expect(store.toggleFavorite(spell)).toBe(false);
    expect(store.setNote(spell, 'x')).toBe(false);
    expect(store.setNote({ ...spell, id: 's1' }, 'kept')).toBe(true);
  });

  it('reads stored bookmarks and ignores broken data', async () => {
    localStorage.setItem(
      BOOKMARKS_KEY,
      JSON.stringify({ version: 1, state: { bookmarks: { 'spells/fireball': mark() } } }),
    );
    await useBookmarkStore.persist.rehydrate();
    expect(Object.keys(useBookmarkStore.getState().bookmarks)).toEqual([
      'spells/fireball',
    ]);
    localStorage.setItem(
      BOOKMARKS_KEY,
      JSON.stringify({ version: 1, state: { bookmarks: 3 } }),
    );
    await useBookmarkStore.persist.rehydrate();
    expect(useBookmarkStore.getState().bookmarks).toEqual({});
    localStorage.setItem(
      BOOKMARKS_KEY,
      JSON.stringify({ version: 1, state: { bookmarks: { 'spells/fireball': mark() } } }),
    );
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: BOOKMARKS_KEY }));
    });
    expect(Object.keys(useBookmarkStore.getState().bookmarks)).toEqual([
      'spells/fireball',
    ]);
    localStorage.removeItem(BOOKMARKS_KEY);
  });
});

describe('FavoritesPage', () => {
  const renderPage = () =>
    render(
      <MemoryRouter>
        <FavoritesPage />
        <ConfirmDialog />
      </MemoryRouter>,
    );

  beforeEach(() => useBookmarkStore.setState({ bookmarks: {} }));

  it('explains how to add favorites when empty', () => {
    renderPage();
    expect(screen.getByText(/Nothing here yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the Compendium' })).toHaveAttribute(
      'href',
      '/compendium/',
    );
  });

  it('names entries in the current language', async () => {
    useBookmarkStore.setState({
      bookmarks: {
        'spells/fireball': mark({ name: 'Kula Ognia' }),
        'items/rope': mark({ category: 'items', id: 'rope', name: 'Lina' }),
      },
    });
    const { unmount } = renderPage();
    expect(await screen.findByRole('link', { name: 'Fireball' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lina' })).toBeInTheDocument();
    unmount();
    renderPage().unmount();
    await act(async () => undefined);
  });

  it('groups, filters, searches, and removes bookmarks', async () => {
    useBookmarkStore.setState({
      bookmarks: {
        'spells/fireball': mark(),
        'spells/shield': mark({ id: 'shield', name: 'Shield', note: 'Reaction +5 AC' }),
        'bestiary/goblin': mark({
          category: 'bestiary',
          id: 'goblin',
          name: 'Goblin',
          favorite: false,
          note: 'Ambush at the bridge',
        }),
        'custom/thing': mark({ category: 'custom', id: 'thing', name: '' }),
      },
    });
    renderPage();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
    ).toEqual(['Bestiary', 'custom', 'Spells']);
    expect(screen.getByRole('link', { name: 'Fireball' })).toHaveAttribute(
      'href',
      '/compendium/spells/fireball/',
    );
    expect(screen.getByRole('link', { name: 'thing' })).toBeInTheDocument();

    const views = screen.getByRole('group', { name: 'Show' });
    fireEvent.click(within(views).getByRole('button', { name: 'With notes' }));
    expect(screen.queryByRole('link', { name: 'Fireball' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Goblin' })).toBeInTheDocument();
    fireEvent.click(within(views).getByRole('button', { name: 'Favorites' }));
    expect(screen.queryByRole('link', { name: 'Goblin' })).toBeNull();
    fireEvent.click(within(views).getByRole('button', { name: 'All' }));

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bridge' } });
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Goblin',
    ]);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(screen.getByText('No entries match.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: 'Remove from favorites' }));
    expect(useBookmarkStore.getState().bookmarks['spells/shield']).toMatchObject({
      favorite: false,
      note: 'Reaction +5 AC',
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed Shield from favorites.',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove Fireball' }));
    expect(useBookmarkStore.getState().bookmarks['spells/fireball']).toBeUndefined();
    expect(screen.getByRole('status')).toHaveTextContent('Removed Fireball.');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Goblin' }));
    await act(async () => useDialogStore.getState().respond(false));
    expect(useBookmarkStore.getState().bookmarks['bestiary/goblin']).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Goblin' }));
    await act(async () => useDialogStore.getState().respond(true));
    expect(useBookmarkStore.getState().bookmarks['bestiary/goblin']).toBeUndefined();
  });
});
