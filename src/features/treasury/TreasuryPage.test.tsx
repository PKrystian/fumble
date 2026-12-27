import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { createCharacter, type Character } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import type { LootResult } from '@/features/dm/lootData';
import { useDiscordSettings } from '@/features/discord/settings';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { TREASURY_ITEM_LIMIT, emptyTreasury, noCoins } from './model';
import { SendToTreasury } from './SendToTreasury';
import { useTreasuryStore } from './store';
import { TreasuryPage } from './TreasuryPage';

vi.mock('@/seo/useSeo', () => ({ useSeo: vi.fn() }));
const discord = vi.hoisted(() => vi.fn());
vi.mock('@/features/discord/webhook', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/discord/webhook')>()),
  sendToDiscord: discord,
}));
vi.mock('@/features/character/CompendiumPicker', () => ({
  CompendiumPicker: ({
    label,
    onPick,
    describe,
  }: {
    label: string;
    onPick: (item: unknown) => void;
    describe: (item: unknown) => string;
  }) => {
    const ring = {
      id: 'ring',
      name: 'Ring',
      type: 'Ring',
      rarity: 'rare',
      ac: '',
      attunement: '',
    };
    return (
      <button type="button" onClick={() => onPick(ring)}>
        {label} {describe(ring)}
      </button>
    );
  },
}));

function seed(characters: Character[]) {
  act(() =>
    useCharacterStore.setState({
      characters: Object.fromEntries(characters.map((c) => [c.id, c])),
      order: characters.map((c) => c.id),
    }),
  );
}

function mount() {
  render(
    <MemoryRouter>
      <TreasuryPage />
      <ConfirmDialog />
    </MemoryRouter>,
  );
}

async function answer(value: boolean) {
  await act(async () => useDialogStore.getState().respond(value));
}

describe('TreasuryPage', () => {
  beforeEach(() => {
    localStorage.clear();
    useTreasuryStore.setState(emptyTreasury());
    seed([]);
  });

  it('asks for party characters before splitting', () => {
    seed([{ ...createCharacter('Villain'), role: 'dm' }]);
    mount();
    expect(
      screen.getByText(/Add the player characters to Characters/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Characters' })).toHaveAttribute(
      'href',
      '/character/',
    );
    expect(screen.getByText(/No items in the treasury/)).toBeInTheDocument();
  });

  it('collects, edits, and hands out loot', async () => {
    const mira = createCharacter('Mira');
    const tor = createCharacter(' ');
    seed([mira, tor]);
    mount();
    fireEvent.change(screen.getByRole('textbox', { name: 'Gold (gp)' }), {
      target: { value: '11' },
    });
    expect(screen.getByText('Mira:').parentElement).toHaveTextContent('Mira: 5 gp');
    expect(screen.getByText('Stays in the treasury: 1 gp.')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Add an item from the compendium/ }),
    );
    expect(screen.getByRole('button', { name: /Ring, rare/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add an item by hand' }));
    const names = screen.getAllByRole('textbox', { name: 'Item name' });
    fireEvent.change(names[1]!, { target: { value: 'Rope' } });
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Item description' })[1]!, {
      target: { value: '50 ft' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Quantity of Rope' }), {
      target: { value: '2' },
    });
    expect(useTreasuryStore.getState().items[1]!.item).toMatchObject({
      name: 'Rope',
      notes: '50 ft',
      quantity: 2,
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Ring goes to' }), {
      target: { value: mira.id },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Rope goes to' }), {
      target: { value: tor.id },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Unnamed' }));
    expect(screen.getByText('Mira:').parentElement).toHaveTextContent(
      'Mira: 11 gp, Ring',
    );
    expect(screen.getByText('Unnamed:').parentElement).toHaveTextContent('2 x Rope');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Unnamed' }));
    fireEvent.change(
      screen.getByRole('combobox', { name: 'Coins that do not split evenly' }),
      {
        target: { value: tor.id },
      },
    );
    expect(screen.getByText('Unnamed:').parentElement).toHaveTextContent(
      '6 gp, 2 x Rope',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove Rope' }));
    expect(screen.getByText('Rope removed from the treasury.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(useTreasuryStore.getState().items).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Hand out the loot' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Mira: 5 gp, Ring');
    await answer(false);
    expect(useTreasuryStore.getState().coins.gp).toBe(11);
    fireEvent.click(screen.getByRole('button', { name: 'Hand out the loot' }));
    await answer(true);
    expect(
      screen.getByText(/Loot handed out to 2 characters\. Send the links below/),
    ).toBeInTheDocument();
    const characters = useCharacterStore.getState().characters;
    expect(characters[mira.id]!.currency.gp).toBe(5);
    expect(characters[tor.id]!.inventory[0]).toMatchObject({ name: 'Rope', quantity: 2 });
    expect(useTreasuryStore.getState()).toMatchObject({ coins: { gp: 0 }, items: [] });
    expect(
      screen.getByText('Nothing to hand out yet. Add coins or choose who gets an item.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hand out the loot' })).toBeDisabled();

    const links = screen.getByRole('region', { name: 'Loot links' });
    expect(
      within(links)
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual([
      expect.stringContaining('Mira5 gp, Ring'),
      expect.stringContaining('Unnamed6 gp, 2 x Rope'),
    ]);
    expect(
      screen.getByRole('button', { name: 'Share the loot for Mira' }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove the loot link for Mira' }),
    );
    expect(useTreasuryStore.getState().packages).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear the list' }));
    expect(screen.queryByRole('region', { name: 'Loot links' })).toBeNull();
  });

  it('hides the add button when the treasury is full', () => {
    useTreasuryStore.setState({
      items: Array.from({ length: TREASURY_ITEM_LIMIT }, (_, index) => ({
        id: String(index),
        item: { id: String(index), name: '', quantity: 1, notes: '' },
        assignee: 'gone',
      })),
    });
    mount();
    expect(screen.queryByRole('button', { name: 'Add an item by hand' })).toBeNull();
    expect(
      screen.getAllByRole('combobox', { name: 'Unnamed entry goes to' })[0],
    ).toHaveValue('');
  });
});

describe('TreasuryPage defaults', () => {
  beforeEach(() => {
    localStorage.clear();
    useTreasuryStore.setState(emptyTreasury());
  });

  it('keeps remaining coins and handles unnamed items', async () => {
    const mira = createCharacter('Mira');
    seed([mira]);
    useTreasuryStore.setState({
      coins: { ...noCoins(), gp: 3 },
      items: [
        { id: 'a', item: { id: 'a', name: ' ', quantity: 1, notes: '' }, assignee: null },
        {
          id: 'b',
          item: { id: 'b', name: 'Rope', quantity: 1, notes: '' },
          assignee: null,
        },
      ],
    });
    discord.mockReset();
    useDiscordSettings
      .getState()
      .setUrl('https://discord.com/api/webhooks/123456/abcdefghijklmnopqrstuvwxyz');
    mount();
    const select = screen.getByRole('combobox', { name: 'Rope goes to' });
    fireEvent.change(select, { target: { value: mira.id } });
    fireEvent.change(select, { target: { value: '' } });
    expect(useTreasuryStore.getState().items[1]!.assignee).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Unnamed entry' }));
    expect(
      screen.getByText('Unnamed entry removed from the treasury.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hand out the loot' }));
    await answer(true);
    expect(useCharacterStore.getState().characters[mira.id]!.currency.gp).toBe(3);
    expect(screen.queryByText('Unnamed entry removed from the treasury.')).toBeNull();
    expect(discord.mock.calls[0]![0].embeds[0]).toMatchObject({
      title: 'Loot handed out',
    });
    expect(discord.mock.calls[0]![0].embeds[0].description).toContain('Mira');
    useDiscordSettings.getState().clear();
  });
});

describe('SendToTreasury', () => {
  beforeEach(() => useTreasuryStore.setState(emptyTreasury()));

  it('sends a loot result and reports items that do not fit', () => {
    const result = {
      gold: 10,
      gemCount: 1,
      gemValue: 1000,
      items: [
        {
          item: { id: 'a', name: 'A', type: '', rarity: '', attunement: '' },
          base: null,
        },
        {
          item: { id: 'b', name: 'B', type: '', rarity: '', attunement: '' },
          base: null,
        },
      ],
    } as unknown as LootResult;
    const view = render(
      <MemoryRouter>
        <SendToTreasury
          result={result}
          catalog={new Map<string, CompendiumEntryBase>()}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send to treasury' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Added to the party treasury. Open the treasury',
    );
    expect(screen.getByRole('button', { name: 'Send to treasury' })).toBeDisabled();
    expect(useTreasuryStore.getState().coins.gp).toBe(10);
    expect(useTreasuryStore.getState().items[0]!.item.name).toBe(
      'Gem or art object (1,000 gp)',
    );
    view.unmount();
    useTreasuryStore.setState({
      coins: noCoins(),
      items: Array.from({ length: TREASURY_ITEM_LIMIT - 1 }, (_, index) => ({
        id: String(index),
        item: { id: String(index), name: 'x', quantity: 1, notes: '' },
        assignee: null,
      })),
    });
    render(
      <MemoryRouter>
        <SendToTreasury result={result} catalog={new Map()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send to treasury' }));
    expect(
      screen.getByText(/Added to the party treasury, 1 of 3 items fit\./),
    ).toBeInTheDocument();
  });
});
