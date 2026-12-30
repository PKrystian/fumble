import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRollStore } from '@/features/dice/rollStore';
import { AttacksSection } from './AttacksSection';
import { InventoryTab } from './InventoryTab';
import { ItemDetails } from './ItemDetails';
import {
  createCharacter,
  type Character,
  type InventoryItem,
  type ItemPatch,
} from './model';
import { useSheetRollMode } from './rolls';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';

vi.mock('./CompendiumPicker', () => ({ CompendiumPicker: () => null }));

const item = (id: string, changes: Partial<InventoryItem> = {}): InventoryItem => ({
  id,
  name: id,
  quantity: 1,
  notes: '',
  ...changes,
});

function hero(changes: Partial<Character> = {}): Character {
  return { ...createCharacter('Mira'), ...changes };
}

afterEach(() => vi.restoreAllMocks());

describe('ItemDetails', () => {
  function mount(start: InventoryItem, containers: InventoryItem[] = []) {
    let current = start;
    const onPatch = vi.fn((patch: ItemPatch) => {
      current = { ...current, ...patch } as InventoryItem;
      view.rerender(
        <MemoryRouter>
          <ItemDetails item={current} containers={containers} onPatch={onPatch} />
        </MemoryRouter>,
      );
    });
    const view = render(
      <MemoryRouter>
        <ItemDetails item={current} containers={containers} onPatch={onPatch} />
      </MemoryRouter>,
    );
    return { onPatch, get: () => current };
  }

  it('edits carrying, charges, and bonuses', () => {
    const { onPatch, get } = mount(item('wand'), [
      item('pack', { container: true }),
      item(' ', { container: true }),
    ]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Weight per item (lb)' }), {
      target: { value: '1.5' },
    });
    expect(get().weight).toBe(1.5);
    fireEvent.change(screen.getByRole('textbox', { name: 'Weight per item (lb)' }), {
      target: { value: '0' },
    });
    expect(onPatch).toHaveBeenLastCalledWith({ weight: undefined });
    const inside = screen.getByRole('combobox', { name: 'Kept in' });
    expect(
      within(inside)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Carried directly', 'pack', 'Unnamed entry']);
    fireEvent.change(inside, { target: { value: 'pack' } });
    expect(get().containerId).toBe('pack');
    fireEvent.change(inside, { target: { value: '' } });
    expect(onPatch).toHaveBeenLastCalledWith({ containerId: undefined });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Holds other items' }));
    expect(get().container).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Contents do not add weight' }));
    expect(get().weightless).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Contents do not add weight' }));
    expect(onPatch).toHaveBeenLastCalledWith({ weightless: undefined });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Holds other items' }));
    expect(onPatch).toHaveBeenLastCalledWith({
      container: undefined,
      weightless: undefined,
    });

    const max = screen.getByRole('textbox', { name: 'Maximum charges' });
    fireEvent.change(max, { target: { value: '7' } });
    expect(get().charges).toEqual({ reset: 'dawn', max: 7, used: 0 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Charges regained at dawn' }), {
      target: { value: '1d6+1' },
    });
    expect(get().charges!.regain).toBe('1d6+1');
    fireEvent.change(screen.getByRole('textbox', { name: 'Charges regained at dawn' }), {
      target: { value: ' ' },
    });
    expect(get().charges).not.toHaveProperty('regain');
    get().charges!.used = 6;
    fireEvent.change(max, { target: { value: '3' } });
    expect(get().charges).toMatchObject({ max: 3, used: 3 });
    fireEvent.change(screen.getByRole('combobox', { name: 'Recharges' }), {
      target: { value: 'long' },
    });
    expect(get().charges!.reset).toBe('long');
    expect(
      screen.queryByRole('textbox', { name: 'Charges regained at dawn' }),
    ).toBeNull();
    fireEvent.change(max, { target: { value: '0' } });
    expect(get().charges).toBeUndefined();

    fireEvent.change(screen.getByRole('textbox', { name: 'Armor Class' }), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Saving throws' }), {
      target: { value: '-1' },
    });
    expect(get().bonuses).toEqual({ ac: 1, save: -1 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Armor Class' }), {
      target: { value: '0' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Saving throws' }), {
      target: { value: '0' },
    });
    expect(get().bonuses).toBeUndefined();
    fireEvent.change(screen.getByRole('textbox', { name: 'Attack' }), {
      target: { value: 'x' },
    });
    expect(screen.getByText('Enter a whole number from -10 to 10.')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Weight per item (lb)' }), {
      target: { value: 'x' },
    });
    expect(
      screen.getByText('Enter a number from 0 to 9999 with up to two decimals.'),
    ).toBeInTheDocument();
  });

  it('turns an item into a weapon and edits its attack', () => {
    const { get } = mount(item('club'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Attack with this item' }));
    expect(get()).toMatchObject({
      equipped: true,
      weapon: { damage: '1d6', proficient: true },
    });
    for (const [name, value, key] of [
      ['Damage dice', '1d4', 'damage'],
      ['Damage type', 'bludgeoning', 'damageType'],
      ['Range', '20/60 ft.', 'range'],
      ['Properties', 'Light', 'properties'],
      ['Mastery', 'Slow', 'mastery'],
    ] as const) {
      fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
      expect(get().weapon![key]).toBe(value);
    }
    fireEvent.change(screen.getByRole('combobox', { name: 'Attack ability' }), {
      target: { value: 'dex' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Proficient' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ranged' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Finesse' }));
    expect(get().weapon).toMatchObject({
      ability: 'dex',
      proficient: false,
      ranged: true,
      finesse: true,
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Attack with this item' }));
    expect(get().weapon).toBeUndefined();
  });
});

describe('InventoryTab equipment', () => {
  function mount(character: Character) {
    render(<SheetHarness initial={character} component={InventoryTab} />);
  }

  const details = (name: string) =>
    screen.getByText(`: ${name}`, { selector: '.sr-only' }).closest('details')!;

  it('nests containers, counts weight, and restores charges at dawn', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    mount(
      hero({
        currency: { cp: 0, sp: 0, ep: 0, gp: 100, pp: 0 },
        inventory: [
          item('pack', { container: true, weight: 5 }),
          item('wand', {
            containerId: 'pack',
            weight: 1,
            charges: { max: 7, used: 5, reset: 'dawn', regain: '1d6+1' },
          }),
          item('cloak', { bonuses: { ac: 1 } }),
          item('anvil', { weight: 200 }),
          item('bag', { container: true }),
          item('dust', { charges: { max: 2, used: 2, reset: 'dawn', regain: 'oops' } }),
        ],
      }),
    );
    expect(
      screen.getByText('Carrying 208 of 150 lb. Coins weigh 2 lb.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Over carrying capacity\. .* up to 300 lb/),
    ).toBeInTheDocument();
    const rows = document.querySelectorAll('[data-row]');
    expect([...rows].map((row) => row.getAttribute('data-row'))).toEqual([
      'pack',
      'wand',
      'cloak',
      'anvil',
      'bag',
      'dust',
    ]);
    expect((rows[1] as HTMLElement).style.marginLeft).toBe('1.5rem');
    expect(screen.getByText('2 of 7 left')).toBeInTheDocument();
    expect(screen.getAllByText('At dawn')[0]).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'wand: use 6 of 7' }));
    expect(currentCharacter().inventory[1]!.charges!.used).toBe(6);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Equipped' }));
    expect(currentCharacter().inventory[2]!.equipped).toBe(true);
    fireEvent.click(details('pack').querySelector('summary')!);
    expect(
      within(within(details('pack')).getByRole('combobox', { name: 'Kept in' }))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Carried directly', 'bag']);
    fireEvent.click(details('wand').querySelector('summary')!);
    fireEvent.change(
      within(details('wand')).getByRole('textbox', {
        name: 'Weight per item (lb)',
      }),
      { target: { value: '2' } },
    );
    expect(currentCharacter().inventory[1]!.weight).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Dawn' }));
    expect(screen.getByText('Dawn: wand +2, dust +2.')).toBeInTheDocument();
    expect(currentCharacter().inventory[1]!.charges!.used).toBe(4);
    fireEvent.click(screen.getByRole('button', { name: 'Remove pack' }));
    expect(
      (document.querySelector('[data-row="wand"]') as HTMLElement).style.marginLeft,
    ).toBe('0rem');
  });

  it('keeps items short on phones until they are opened', () => {
    mount(
      hero({ inventory: [item('Ring', { attuned: true, itemId: 'ring' }), item('')] }),
    );
    const row = document.querySelector<HTMLElement>('[data-row="Ring"]')!;
    const remove = within(row).getByRole('button', { name: 'Remove Ring' });
    const nameField = within(row).getByRole('textbox', { name: 'Item name' });
    expect(remove.parentElement).toHaveClass('max-sm:hidden');
    expect(nameField.closest('.max-sm\\:hidden')).not.toBeNull();
    expect(within(row).getByText('Ring', { selector: 'p' })).toHaveTextContent(
      'RingAttuned',
    );
    fireEvent.click(details('Ring').querySelector('summary')!);
    fireEvent(details('Ring'), new Event('toggle'));
    expect(remove.parentElement).not.toHaveClass('max-sm:hidden');
    const blank = document.querySelector<HTMLElement>('[data-row=""]')!;
    const blankName = within(blank).getByRole('textbox', { name: 'Item name' });
    expect(blankName.closest('.max-sm\\:hidden')).toBeNull();
  });

  it('uses up one consumable item at a time', () => {
    mount(
      hero({
        inventory: [item('Potion', { consumable: true, quantity: 2 }), item('Rope')],
      }),
    );
    const use = screen.getByRole('button', { name: 'Use one Potion' });
    expect(screen.queryByRole('button', { name: 'Use one Rope' })).toBeNull();
    fireEvent.click(use);
    expect(currentCharacter().inventory[0]!.quantity).toBe(1);
    fireEvent.click(use);
    expect(currentCharacter().inventory[0]!.quantity).toBe(0);
    expect(use).toBeDisabled();
    fireEvent.click(details('Rope').querySelector('summary')!);
    fireEvent.click(
      within(details('Rope')).getByRole('checkbox', {
        name: 'Used up on use (shows a Use button)',
      }),
    );
    expect(currentCharacter().inventory[1]!.consumable).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Use one Rope' }));
    expect(currentCharacter().inventory[1]!.quantity).toBe(0);
    fireEvent.click(details('Potion').querySelector('summary')!);
    fireEvent.click(
      within(details('Potion')).getByRole('checkbox', {
        name: 'Used up on use (shows a Use button)',
      }),
    );
    expect(currentCharacter().inventory[0]).not.toHaveProperty('consumable');
  });

  it('reports a dawn with nothing to restore and hides the button without charges', () => {
    mount(
      hero({
        inventory: [item('ring', { charges: { max: 3, used: 0, reset: 'dawn' } })],
      }),
    );
    expect(screen.queryByText(/Coins weigh/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dawn' }));
    expect(screen.getByText('Dawn: no charges to restore.')).toBeInTheDocument();
  });
});

describe('AttacksSection', () => {
  beforeEach(() => {
    useRollStore.setState({ log: [], dockOpen: false, error: null });
    useSheetRollMode.setState({ mode: 'normal' });
  });

  it('rolls attacks and damage for equipped weapons', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const character = hero({
      abilities: { str: 16, dex: 12, con: 10, int: 10, wis: 10, cha: 10 },
      inventory: [
        item('Longsword', {
          equipped: true,
          bonuses: { attack: 1, damage: 1 },
          weapon: {
            damage: '1d8',
            damageType: 'slashing',
            ability: 'auto',
            ranged: false,
            finesse: false,
            proficient: false,
            range: '',
            properties: 'Versatile',
            mastery: 'Sap',
          },
        }),
        item(' ', {
          equipped: true,
          weapon: {
            damage: '1d4',
            damageType: '',
            ability: 'dex',
            ranged: true,
            finesse: false,
            proficient: true,
            range: '20/60 ft.',
            properties: '',
            mastery: '',
          },
        }),
        item('Dagger', { equipped: true }),
      ],
    });
    render(
      <MemoryRouter>
        <AttacksSection character={character} />
      </MemoryRouter>,
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'LongswordStrength, Versatile, Mastery: Sap, Not proficient+41d8+4 slashing',
      'Unnamed entryDexterity, 20/60 ft.+31d4+1',
      'Unarmed StrikeStrength+54 bludgeoning',
    ]);
    fireEvent.click(
      screen.getByRole('button', { name: 'Roll Attack with Longsword +4' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Longsword damage: 1d8+4 slashing' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Longsword critical damage' }));
    const labels = useRollStore.getState().log.map((entry) => entry.label);
    expect(labels).toEqual([
      'Mira: Longsword critical damage',
      'Mira: Longsword damage: 1d8+4 slashing',
      'Mira: Attack with Longsword',
    ]);
    expect(useRollStore.getState().log[0]!.outcome.expression).toBe('2d8 + 4');
  });
});
