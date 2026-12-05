import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { CraftingPage } from './CraftingPage';

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id }),
}));

vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: () => ({
    status: 'ready',
    items: [
      {
        id: 'plate',
        name: 'Plate Armor',
        source: 'XPHB',
        value: '1500 gp',
        rarity: '',
        type: 'Heavy Armor',
      },
      {
        id: 'bag',
        name: 'Bag of Holding',
        source: 'XDMG',
        value: '',
        rarity: 'Uncommon',
        type: 'Wondrous Item',
      },
      {
        id: 'giant',
        name: 'Potion of Giant Strength',
        source: 'XDMG',
        value: '',
        rarity: 'Rare',
        type: 'Potion',
      },
      {
        id: 'robe',
        name: 'Szata',
        source: 'XPHB',
        value: '5 sz',
        _englishValue: '5 gp',
        rarity: '',
        type: '',
      },
      {
        id: 'relic',
        name: 'Relic',
        source: 'XDMG',
        value: '',
        rarity: 'Artifact',
        type: '',
      },
    ],
  }),
}));

function mount() {
  render(
    <MemoryRouter>
      <CraftingPage />
    </MemoryRouter>,
  );
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /^Item from the Compendium/ }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: new RegExp(name) }),
  );
}

const result = () => screen.getByRole('region', { name: 'Time and cost' });

beforeEach(() => {
  useCharacterStore.setState({ characters: {}, order: [] });
});

describe('crafting calculator', () => {
  it('works out nonmagical items from a price or a Compendium item', async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getByRole('heading', { name: 'Crafting and Downtime' })).toBeVisible();
    expect(
      within(result()).getByText('Enter the purchase price to see the time and cost.'),
    ).toBeVisible();
    const price = screen.getByLabelText('Purchase price in GP');
    await user.type(price, 'abc');
    expect(price).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter a price in GP, such as 50 or 0.5.')).toBeVisible();
    await user.clear(price);
    await user.type(price, '50');
    expect(within(result()).getByText('5 days of 8 hours')).toBeVisible();
    expect(within(result()).getByText('25 GP')).toBeVisible();
    fireEvent.change(screen.getByRole('combobox', { name: 'Characters working on it' }), {
      target: { value: '2' },
    });
    expect(within(result()).getByText('3 days of 8 hours')).toBeVisible();
    expect(within(result()).getByText('5 days for one character')).toBeVisible();
    await user.type(price, '0000000');
    expect(price).toHaveAttribute('aria-invalid', 'true');

    await pick(user, 'Plate Armor');
    expect(price).toHaveValue('1500');
    expect(within(result()).getByText('75 days of 8 hours')).toBeVisible();
    await pick(user, 'Szata');
    expect(price).toHaveValue('5');
    await pick(user, 'Relic');
    expect(price).toHaveValue('5');
    expect(screen.getByRole('combobox', { name: 'Kind of work' })).toHaveValue('item');
    await pick(user, 'Clear selection');
    expect(within(result()).getByText(/Proficiency with the tool listed/)).toBeVisible();
    expect(screen.getByText('Create a character to track crafting days.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Characters' })).toHaveAttribute(
      'href',
      '/character/',
    );
  });

  it('switches to magic items, scrolls and potions with their rules', async () => {
    const user = userEvent.setup();
    mount();
    await pick(user, 'Bag of Holding');
    const kind = screen.getByRole('combobox', { name: 'Kind of work' });
    expect(kind).toHaveValue('magic');
    expect(screen.getByRole('combobox', { name: 'Rarity' })).toHaveValue('uncommon');
    expect(within(result()).getByText('200 GP')).toBeVisible();
    expect(
      within(result()).getByText(
        "Proficiency with Tinker's Tools or the tool for the item it is based on.",
      ),
    ).toBeVisible();
    await pick(user, 'Potion of Giant Strength');
    expect(screen.getByRole('checkbox', { name: /Consumable item/ })).toBeChecked();
    expect(within(result()).getByText('25 days of 8 hours')).toBeVisible();
    expect(within(result()).getByText('1,000 GP')).toBeVisible();
    await user.click(screen.getByRole('checkbox', { name: /Consumable item/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Rarity' }), {
      target: { value: 'legendary' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Item category' }), {
      target: { value: 'weapon' },
    });
    expect(within(result()).getByText('250 days of 8 hours')).toBeVisible();
    expect(within(result()).getByText(/also pay that price/)).toBeVisible();

    fireEvent.change(kind, { target: { value: 'scroll' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Spell level' }), {
      target: { value: '3' },
    });
    expect(within(result()).getByText('150 GP')).toBeVisible();
    fireEvent.change(kind, { target: { value: 'potion' } });
    expect(within(result()).getByText('1 days of 8 hours')).toBeVisible();
    expect(
      within(result()).getByText('Proficiency with an Herbalism Kit.'),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: 'Magic item crafting time and cost' }),
    ).toBeVisible();
  });

  it('adds the work as a project to a character', async () => {
    const user = userEvent.setup();
    const hero = { ...createCharacter('Vex'), id: 'vex' };
    const blank = { ...createCharacter(' '), id: 'blank' };
    useCharacterStore.setState({
      characters: { vex: hero, blank },
      order: ['vex', 'blank'],
    });
    mount();
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind of work' }), {
      target: { value: 'scroll' },
    });
    const add = screen.getByRole('button', { name: 'Add as a project' });
    expect(add).toBeDisabled();
    const character = screen.getByRole('combobox', { name: 'Character' });
    fireEvent.change(character, { target: { value: 'vex' } });
    const name = screen.getByLabelText('Project name');
    expect(name).toHaveValue('Spell Scroll (Level 1)');
    await user.clear(name);
    expect(add).toBeDisabled();
    await user.type(name, 'Scroll of Sleep');
    await user.click(add);
    expect(useCharacterStore.getState().characters.vex!.downtime).toEqual([
      {
        id: expect.any(String),
        name: 'Scroll of Sleep',
        notes: '',
        kind: 'scroll',
        days: 1,
        done: 0,
        cost: 25,
      },
    ]);
    expect(screen.getByText('Added to Vex.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open the Downtime tab' })).toHaveAttribute(
      'href',
      '/character/vex/?tab=downtime',
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Kind of work' }), {
      target: { value: 'potion' },
    });
    expect(screen.getByLabelText('Project name')).toHaveValue('Potion of Healing');
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind of work' }), {
      target: { value: 'item' },
    });
    expect(screen.getByLabelText('Project name')).toHaveValue('');
    await pick(user, 'Plate Armor');
    fireEvent.change(character, { target: { value: 'blank' } });
    expect(screen.getByLabelText('Project name')).toHaveValue('Plate Armor');
    await user.click(add);
    expect(useCharacterStore.getState().characters.blank!.downtime[0]).toMatchObject({
      name: 'Plate Armor',
      kind: 'item',
      days: 150,
      cost: 750,
      itemId: 'plate',
    });
    expect(screen.getByText('Added to Unnamed.')).toBeVisible();
  });
});
