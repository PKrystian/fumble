import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFumbleHomebrewStore } from '@/features/homebrew/fumbleHomebrewStore';
import { useDialogStore } from '@/features/ui/confirmStore';
import { clearSpellbookCatalog } from './catalog';
import {
  createSpellbook,
  SPELLBOOKS_KEY,
  serializeSpellbooks,
  type Spellbook,
} from './model';
import { SpellbookListPage } from './SpellbookListPage';
import { useSpellbookStore } from './store';
import { generatedItems } from './testCatalog';

const mocks = vi.hoisted(() => ({ fail: false }));

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => {
      const category = actual.getCategory(id);
      return (
        category && {
          ...category,
          load: () =>
            mocks.fail
              ? Promise.reject(new Error('offline'))
              : Promise.resolve(generatedItems(id)),
        }
      );
    },
  };
});

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function mount(path = '/spellbooks') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/spellbooks" element={<SpellbookListPage />} />
        <Route path="/spellbooks/:id" element={<p>book page</p>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

function seed(books: Spellbook[]) {
  localStorage.setItem(SPELLBOOKS_KEY, serializeSpellbooks({ books, activeId: null }));
  useSpellbookStore.getState().reload();
}

const book = (name: string, classId = 'wizard', edition: '2024' | '2014' = '2024') =>
  createSpellbook({
    name,
    edition,
    classId,
    subclass: '',
    level: 3,
    modifier: 3,
    multiclass: [],
  });

function openDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'New spellbook' }));
  return screen.getByRole('dialog', { name: 'New spellbook' });
}

async function answer(value: boolean) {
  await act(async () => useDialogStore.getState().respond(value));
}

beforeEach(() => {
  localStorage.clear();
  useSpellbookStore.getState().reload();
  useSpellbookStore.setState({ deleted: null });
  mocks.fail = false;
  clearSpellbookCatalog();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('spellbook list page', () => {
  it('creates a spellbook from the empty state', async () => {
    mount();
    expect(screen.getByText(/No spellbooks yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Import and export' })).toHaveAttribute(
      'href',
      '/data/',
    );
    fireEvent.click(screen.getByRole('button', { name: 'New spellbook' }));
    const dialog = screen.getByRole('dialog', { name: 'New spellbook' });
    const className = await within(dialog).findByRole('combobox', { name: 'Class' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create spellbook' }));
    expect(within(dialog).getByText('Choose a spellcasting class.')).toBeInTheDocument();
    expect(className).toHaveAttribute('aria-invalid', 'true');
    expect(within(className).queryByRole('option', { name: 'Witch' })).toBeNull();
    act(() => useFumbleHomebrewStore.getState().setShowInCompendium(true));
    expect(within(className).getByRole('option', { name: 'Witch' })).toBeInTheDocument();
    expect(
      within(className).getByRole('option', { name: 'Apothecary' }),
    ).toBeInTheDocument();
    act(() => useFumbleHomebrewStore.getState().setShowInCompendium(false));
    expect(
      within(className).queryByRole('option', { name: 'Talent' }),
    ).not.toBeInTheDocument();
    fireEvent.change(className, { target: { value: 'wizard' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Class level' }), {
      target: { value: '5' },
    });
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Spellcasting ability modifier' }),
      { target: { value: '4' } },
    );
    expect(within(dialog).getByText('Intelligence modifier')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Save DC 15, spell attack +7, cantrips 4, spells 9.'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create spellbook' }));
    const [created] = useSpellbookStore.getState().data.books;
    expect(created).toMatchObject({
      name: 'Spellbook',
      classId: 'wizard',
      level: 5,
      modifier: 4,
      spells: [],
    });
    expect(screen.getByTestId('location')).toHaveTextContent(
      `/spellbooks/${created!.id}`,
    );
  });

  it('creates a 2014 book for a third caster with its subclass', async () => {
    mount();
    const dialog = openDialog();
    const edition = await within(dialog).findByRole('combobox', { name: 'Edition' });
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Class' }), {
      target: { value: 'fighter' },
    });
    fireEvent.change(edition, { target: { value: '2014' } });
    expect(within(dialog).getByRole('combobox', { name: 'Class' })).toHaveValue(
      'fighter-phb',
    );
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Name' }), {
      target: { value: '  Knight  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create spellbook' }));
    expect(
      within(dialog).getByText('This class casts spells only with the chosen subclass.'),
    ).toBeInTheDocument();
    const subclass = within(dialog).getByRole('combobox', { name: 'Subclass' });
    const option = within(subclass)
      .getAllByRole('option')
      .find((item) => item.textContent?.startsWith('Eldritch Knight'))!;
    fireEvent.change(subclass, {
      target: { value: (option as HTMLOptionElement).value },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create spellbook' }));
    expect(useSpellbookStore.getState().data.books[0]).toMatchObject({
      name: 'Knight',
      edition: '2014',
      classId: 'fighter-phb',
      spells: [],
    });
  });

  it('closes the creation dialog', async () => {
    mount();
    const dialog = openDialog();
    await within(dialog).findByRole('combobox', { name: 'Class' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reports catalog failures in the dialog and retries', async () => {
    mocks.fail = true;
    mount();
    openDialog();
    expect(
      await screen.findByText('Class and spell data could not be loaded.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create spellbook' })).toBeDisabled();
    mocks.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('combobox', { name: 'Class' })).toBeInTheDocument();
  });

  it('searches, duplicates, deletes and restores spellbooks', async () => {
    seed([book('Mira'), book('Old Tome', 'cleric-phb', '2014')]);
    mount();
    expect(await screen.findByText('Wizard 3 - D&D 2024 (5.5e)')).toBeInTheDocument();
    expect(screen.getByText('Cleric 3 - D&D 2014 (5e)')).toBeInTheDocument();
    expect(screen.getByText('Spellbooks: 2 of 2')).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Search spellbooks' });
    fireEvent.change(search, { target: { value: 'cleric' } });
    expect(screen.getByText('Spellbooks: 1 of 2')).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Spellbook search' })).getByRole(
        'button',
        {
          name: 'Clear search',
        },
      ),
    );
    expect(screen.getByText('Spellbooks: 2 of 2')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'cleric' } });
    fireEvent.change(search, { target: { value: 'nothing' } });
    expect(screen.getByText('No spellbooks match the search.')).toBeInTheDocument();
    fireEvent.click(
      within(
        screen.getByText('No spellbooks match the search.').parentElement!,
      ).getByRole('button', { name: 'Clear search' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Mira' }));
    expect(screen.getByText('Spellbook Mira duplicated.')).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toHaveTextContent('Mira (copy)'));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Old Tome' }));
    await answer(false);
    expect(useSpellbookStore.getState().data.books).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Old Tome' }));
    await answer(true);
    expect(screen.getByText('Spellbook Old Tome deleted.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Spellbook restored.')).toBeInTheDocument();
    expect(useSpellbookStore.getState().data.books.map((item) => item.name)).toEqual([
      'Mira',
      'Mira (copy)',
      'Old Tome',
    ]);
    await waitFor(() => expect(document.activeElement).toHaveTextContent('Old Tome'));
    fireEvent.click(screen.getByText('Mira (copy)'));
    expect(screen.getByTestId('location')).toHaveTextContent('/spellbooks/');
  });

  it('ignores undo when nothing can be restored and duplicates past the limit', async () => {
    const kept = book('Kept');
    seed([book(''), kept]);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Spellbook' }));
    await answer(true);
    act(() => useSpellbookStore.setState({ deleted: { book: kept, index: 0 } }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('Spellbook restored.')).not.toBeInTheDocument();
    const original = useSpellbookStore.getState().duplicate;
    useSpellbookStore.setState({ duplicate: () => null });
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Kept' }));
    expect(screen.queryByText(/duplicated/)).not.toBeInTheDocument();
    useSpellbookStore.setState({ duplicate: original });
  });

  it('shows storage problems and keeps unreadable data blocked', async () => {
    localStorage.setItem(SPELLBOOKS_KEY, '{broken');
    useSpellbookStore.getState().reload();
    mount();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The stored spellbooks could not be read.',
    );
    expect(screen.getByRole('button', { name: 'New spellbook' })).toBeDisabled();
  });

  it('stays on the list when a spellbook cannot be created', async () => {
    const original = useSpellbookStore.getState().create;
    useSpellbookStore.setState({ create: () => null });
    mount();
    const dialog = openDialog();
    fireEvent.change(await within(dialog).findByRole('combobox', { name: 'Class' }), {
      target: { value: 'wizard' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create spellbook' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/spellbooks$/);
    useSpellbookStore.setState({ create: original });
  });
});
