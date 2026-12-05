import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EncounterLoot } from './EncounterLoot';
import { emptyLootData } from './lootData';
import { useLootStore } from './lootStore';

const mocks = vi.hoisted(() => ({
  items: [] as unknown[],
  status: 'ready',
  retryKey: 0,
}));
vi.mock('@/features/compendium/useCategoryItems', () => ({
  useCategoryItems: (...args: unknown[]) => {
    mocks.retryKey = args[4] as number;
    return { status: mocks.status, items: mocks.items };
  },
}));
vi.mock('@/features/compendium/categories', () => ({
  getCategory: () => ({ id: 'items' }),
}));

const item = (id: string, rarity: string) => ({
  id,
  name: id,
  source: 'XDMG',
  srd: true,
  type: 'Wondrous Item',
  rarity,
  attunement: '',
  weight: '',
  value: '',
  damage: '',
  ac: '',
  properties: '',
  range: '',
  entries: [],
});

function toggle() {
  const details = screen.getByText('Loot for this encounter').closest('details')!;
  details.open = !details.open;
  fireEvent(details, new Event('toggle'));
}

function mount(party: { size: number; level: number } | null = { size: 4, level: 3 }) {
  render(
    <MemoryRouter>
      <EncounterLoot party={party} name="Goblin ambush" />
    </MemoryRouter>,
  );
  toggle();
}

describe('EncounterLoot', () => {
  beforeEach(() => {
    mocks.items = [item('Cap', 'Common'), item('Cloak', 'Uncommon')];
    mocks.status = 'ready';
    useLootStore.setState({ data: emptyLootData(), blocked: false });
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
  });

  it('rolls treasure for the party and keeps it in the loot history', () => {
    mount();
    expect(
      screen.getByText(/Rolls treasure for tier 1, from the party level 3\./),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Roll a treasure hoard' }));
    expect(screen.getByText(/gp and 8 × 10 gp in gems or art/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);
    const history = useLootStore.getState().data.history;
    expect(history[0]).toMatchObject({
      name: 'Goblin ambush',
      context: { partySize: 4 },
    });
    expect(screen.getByRole('button', { name: 'Send to treasury' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open in the Loot Generator' }),
    ).toHaveAttribute('href', '/dm/loot/');
    fireEvent.click(screen.getByRole('button', { name: 'Roll individual treasure' }));
    expect(screen.queryByText(/in gems or art/)).toBeNull();
    expect(useLootStore.getState().data.history[0]!.context.reward).toBe('minor');
  });

  it('shows no items and reports an empty pool', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Roll individual treasure' }));
    expect(screen.getByText('No items this time.')).toBeInTheDocument();
    mocks.items = [];
    toggle();
    toggle();
    fireEvent.click(screen.getByRole('button', { name: 'Roll a treasure hoard' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('waits for the items and a valid party', () => {
    mocks.status = 'loading';
    mount(null);
    expect(screen.getByText('Enter a valid party to roll loot.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('button', { name: 'Roll a treasure hoard' })).toBeDisabled();
  });

  it('retries a failed load', () => {
    mocks.status = 'error';
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mocks.retryKey).toBe(1);
    toggle();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
