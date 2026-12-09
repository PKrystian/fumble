import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterListPage } from './CharacterListPage';
import { CHARACTERS_KEY, readCharacter, serializeCharacters } from './characterData';
import { createCharacter, type Character } from './model';
import {
  TAG_LIMIT,
  addTags,
  cleanFolder,
  cleanTag,
  folderNames,
  isFolder,
  isTagList,
  tagNames,
} from './organize';
import { useCharacterStore } from './store';

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id }),
}));

vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: () => ({ status: 'ready', items: [] }),
}));

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function hero(name: string, changes: Partial<Character> = {}): Character {
  return { ...createCharacter(name), ...changes };
}

function seed(characters: Character[]) {
  localStorage.setItem(
    CHARACTERS_KEY,
    serializeCharacters({
      characters: Object.fromEntries(characters.map((c) => [c.id, c])),
      order: characters.map((c) => c.id),
    }),
  );
  useCharacterStore.getState().reloadStored();
}

function mount(path = '/character') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/character" element={<CharacterListPage />} />
        <Route path="/character/:id" element={<p>sheet</p>} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const cardNames = () =>
  [...document.querySelectorAll('[data-character-open]')].map(
    (button) => button.querySelector('.font-display span')!.textContent,
  );

describe('folder and tag helpers', () => {
  it('cleans and validates folders and tags', () => {
    expect(cleanFolder('  Main   party ')).toBe('Main party');
    expect(cleanFolder('x'.repeat(60))).toHaveLength(40);
    expect(cleanTag(' one, shot ')).toBe('one shot');
    expect(addTags(['Retired'], 'retired, new,, ,Old ')).toEqual([
      'Retired',
      'new',
      'Old',
    ]);
    expect(
      addTags(
        Array.from({ length: TAG_LIMIT }, (_, i) => `t${i}`),
        'extra',
      ),
    ).toHaveLength(TAG_LIMIT);
    expect(isFolder('Party')).toBe(true);
    expect(isFolder(' Party')).toBe(false);
    expect(isFolder(3)).toBe(false);
    expect(isTagList(['a', 'b'])).toBe(true);
    expect(isTagList(['a', 'A'])).toBe(false);
    expect(isTagList([''])).toBe(false);
    expect(isTagList(['a,b'])).toBe(false);
    expect(isTagList('a')).toBe(false);
    expect(isTagList(Array.from({ length: TAG_LIMIT + 1 }, (_, i) => `t${i}`))).toBe(
      false,
    );
  });

  it('lists folders and tags once, sorted', () => {
    const list = [
      hero('A', { folder: 'Zeta', tags: ['b', 'A'] }),
      hero('B', { folder: '', tags: ['a'] }),
      hero('C', { folder: 'alpha', tags: [] }),
    ];
    expect(folderNames(list, 'en')).toEqual(['alpha', 'Zeta']);
    expect(tagNames(list, 'en')).toEqual(['A', 'b']);
  });

  it('reads stored folders and tags and fills them for older characters', () => {
    expect(readCharacter({ id: 'old' })).toMatchObject({ folder: '', tags: [] });
    expect(readCharacter({ id: 'x', folder: 'Party', tags: ['one'] })).toMatchObject({
      folder: 'Party',
      tags: ['one'],
    });
    expect(readCharacter({ id: 'bad', tags: ['a', 'a'] })).toBeNull();
  });
});

describe('character folders and tags', () => {
  beforeEach(() => {
    localStorage.clear();
    seed([]);
  });

  it('groups by folder and filters by folder and tag', () => {
    seed([
      hero('Ada', { folder: 'Tuesday', tags: ['wizard'] }),
      hero('Bo', { tags: ['retired'] }),
      hero('Cy', { folder: 'Saturday', tags: ['wizard', 'retired'] }),
    ]);
    mount();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent),
    ).toEqual(['Saturday', 'Tuesday', 'No folder']);
    expect(cardNames()).toEqual(['Cy', 'Ada', 'Bo']);

    const folder = screen.getByRole('combobox', { name: 'Folder' });
    fireEvent.change(folder, { target: { value: 'f:Tuesday' } });
    expect(screen.getByTestId('location')).toHaveTextContent('?folder=Tuesday');
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    expect(cardNames()).toEqual(['Ada']);
    fireEvent.change(folder, { target: { value: 'none' } });
    expect(cardNames()).toEqual(['Bo']);
    fireEvent.change(folder, { target: { value: 'all' } });
    expect(cardNames()).toEqual(['Cy', 'Ada', 'Bo']);

    const tags = screen.getByRole('group', { name: 'Show characters with a tag' });
    fireEvent.click(within(tags).getByRole('button', { name: 'wizard' }));
    expect(cardNames()).toEqual(['Cy', 'Ada']);
    fireEvent.click(within(tags).getByRole('button', { name: 'wizard' }));
    expect(cardNames()).toHaveLength(3);
    fireEvent.click(
      within(screen.getByRole('list', { name: 'Tags of Bo' })).getByRole('button', {
        name: 'retired',
      }),
    );
    expect(cardNames()).toEqual(['Cy', 'Bo']);
    fireEvent.click(
      within(screen.getByRole('list', { name: 'Tags of Bo' })).getByRole('button', {
        name: 'retired',
      }),
    );
    expect(cardNames()).toHaveLength(3);
    fireEvent.click(within(tags).getByRole('button', { name: 'retired' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Reset filters' })[0]!);
    expect(cardNames()).toHaveLength(3);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'saturday' } });
    expect(cardNames()).toEqual(['Cy']);
  });

  it('ignores unknown folders and tags in the address', () => {
    seed([hero('Ada', { folder: 'Tuesday' }), hero('Bo')]);
    mount('/character?folder=Gone&tag=none');
    expect(cardNames()).toEqual(['Ada', 'Bo']);
    expect(
      screen.queryByRole('group', { name: 'Show characters with a tag' }),
    ).toBeNull();
  });

  it('hides folder and tag controls when nothing is organized', () => {
    seed([hero('Ada')]);
    mount();
    expect(screen.queryByRole('combobox', { name: 'Folder' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('edits the folder and tags of a character', () => {
    seed([
      hero('Ada', { tags: ['old'] }),
      hero('Bo', { folder: 'Party', tags: ['friend'] }),
    ]);
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Folder and tags for Ada' }));
    const dialog = screen.getByRole('dialog', { name: 'Folder and tags: Ada' });
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Folder' }), {
      target: { value: '  Party  ' },
    });
    const input = within(dialog).getByRole('combobox', { name: 'Tags' });
    const add = within(dialog).getByRole('button', { name: 'Add tag' });
    expect(add).toBeDisabled();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.change(input, { target: { value: 'one-shot, Old' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('');
    fireEvent.change(input, { target: { value: 'lead' } });
    fireEvent.keyDown(input, { key: 'a' });
    fireEvent.click(add);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove tag old' }));
    fireEvent.change(input, { target: { value: 'pending' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    const ada = Object.values(useCharacterStore.getState().characters).find(
      (c) => c.name === 'Ada',
    )!;
    expect(ada).toMatchObject({ folder: 'Party', tags: ['one-shot', 'lead', 'pending'] });
    expect(screen.getByText('Saved the folder and tags of Ada.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Folder and tags for Bo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stops adding tags at the limit', () => {
    seed([hero('Ada', { tags: Array.from({ length: TAG_LIMIT }, (_, i) => `t${i}`) })]);
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Folder and tags for Ada' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('combobox', { name: 'Tags' })).toBeDisabled();
    expect(dialog).toHaveTextContent('This character has 12 tags, the most allowed.');
  });
});
