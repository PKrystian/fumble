import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import { AddToCharacter } from './AddToCharacter';
import type { CompendiumKind } from './compendiumRows';
import { CHARACTERS_KEY, serializeCharacters } from './characterData';
import { createCharacter, type Character } from './model';
import { useCharacterStore } from './store';

const bless = { id: 'bless', name: 'Bless', level: 1, concentration: true } as SpellEntry;
const ring = {
  id: 'ring',
  name: 'Ring of Protection',
  type: 'Ring',
  rarity: 'rare',
  attunement: 'requires attunement',
  ac: '',
} as ItemEntry;
const alert = { id: 'alert', name: 'Alert' } as FeatEntry;

function seed(characters: Character[]) {
  localStorage.setItem(
    CHARACTERS_KEY,
    serializeCharacters({
      characters: Object.fromEntries(characters.map((c) => [c.id, c])),
      order: characters.map((c) => c.id),
    }),
  );
  act(() => {
    useCharacterStore.getState().reloadStored();
  });
}

function hero(name: string, updatedAt: number): Character {
  return { ...createCharacter(name), updatedAt };
}

function stored(id: string) {
  return useCharacterStore.getState().characters[id]!;
}

function mount(kind: CompendiumKind, entry: SpellEntry | ItemEntry | FeatEntry) {
  render(
    <MemoryRouter>
      <AddToCharacter kind={kind} entry={entry} />
    </MemoryRouter>,
  );
}

describe('AddToCharacter', () => {
  beforeEach(() => {
    localStorage.clear();
    act(() => {
      useCharacterStore.getState().reloadStored();
    });
  });

  it('stays hidden without characters or with unreadable storage', () => {
    mount('spells', bless);
    expect(screen.queryByRole('button', { name: 'Add to character' })).toBeNull();
    seed([hero('Mira', 1)]);
    act(() => useCharacterStore.setState({ status: 'unreadable' }));
    expect(screen.queryByRole('button', { name: 'Add to character' })).toBeNull();
  });

  it('adds a spell to the most recently edited character once', () => {
    const mira = hero('Mira', 1);
    const ola = hero('', 2);
    seed([mira, ola]);
    mount('spells', bless);
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    const dialog = screen.getByRole('dialog', { name: 'Add Bless to a character' });
    const select = within(dialog).getByRole('combobox', { name: 'Character' });
    expect(select).toHaveValue(ola.id);
    fireEvent.change(select, { target: { value: mira.id } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(stored(mira.id).spells).toEqual([
      expect.objectContaining({ name: 'Bless', spellId: 'bless', concentration: true }),
    ]);
    expect(screen.getByText('Added Bless to Mira.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the sheet' })).toHaveAttribute(
      'href',
      `/character/${mira.id}/?tab=spells`,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    const again = screen.getByRole('dialog');
    fireEvent.change(within(again).getByRole('combobox', { name: 'Character' }), {
      target: { value: mira.id },
    });
    expect(within(again).getByText('Mira already has this on the sheet.')).toBeVisible();
    const add = within(again).getByRole('button', { name: 'Add' });
    expect(add).toBeDisabled();
    fireEvent.submit(add.closest('div[role="dialog"]')!.querySelector('form')!);
    expect(stored(mira.id).spells).toHaveLength(1);
    fireEvent.change(within(again).getByRole('combobox', { name: 'Character' }), {
      target: { value: ola.id },
    });
    expect(within(again).getByRole('option', { name: 'Unnamed' })).toBeInTheDocument();
    fireEvent.click(within(again).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('adds items with a quantity and stacks repeats', () => {
    const mira = hero('Mira', 1);
    seed([mira]);
    mount('items', ring);
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Quantity' }), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(stored(mira.id).inventory).toEqual([
      expect.objectContaining({
        name: 'Ring of Protection',
        quantity: 2,
        attunement: true,
      }),
    ]);
    expect(screen.getByRole('link', { name: 'Open the sheet' })).toHaveAttribute(
      'href',
      `/character/${mira.id}/?tab=inventory`,
    );
    act(() =>
      useCharacterStore.getState().updateCharacter(mira.id, {
        inventory: [
          { id: 'rope', name: 'Rope', quantity: 1, notes: '' },
          ...stored(mira.id).inventory,
        ],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    expect(
      screen.getByText('Mira already carries 2. Adding raises the quantity.'),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(stored(mira.id).inventory.map((item) => item.quantity)).toEqual([1, 3]);
  });

  it('adds a feat as a personal feature', () => {
    const mira = hero('Mira', 1);
    seed([mira]);
    mount('feats', alert);
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(stored(mira.id).features).toEqual([
      expect.objectContaining({ name: 'Alert', source: 'Feat', featId: 'alert' }),
    ]);
    expect(screen.getByRole('link', { name: 'Open the sheet' })).toHaveAttribute(
      'href',
      `/character/${mira.id}/?tab=features`,
    );
  });
});

describe('AddToCharacter with boons and character options', () => {
  beforeEach(() => {
    localStorage.clear();
    act(() => {
      useCharacterStore.getState().reloadStored();
    });
  });

  it('adds them as features with their type as the source', () => {
    const mira = hero('Mira', 1);
    seed([mira]);
    mount('boons', {
      id: 'b',
      name: 'Blessing of Health',
      boonType: 'Blessing',
    } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(stored(mira.id).features[0]).toMatchObject({
      boonId: 'b',
      source: 'Blessing',
    });
    expect(screen.getByRole('link', { name: 'Open the sheet' })).toHaveAttribute(
      'href',
      `/character/${mira.id}/?tab=features`,
    );
  });

  it('adds character options', () => {
    const mira = hero('Mira', 1);
    seed([mira]);
    mount('charoptions', {
      id: 'o',
      name: 'Heroic Destiny',
      optionType: 'Supernatural Gift',
    } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Add to character' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(stored(mira.id).features[0]).toMatchObject({
      optionId: 'o',
      source: 'Supernatural Gift',
    });
  });
});
