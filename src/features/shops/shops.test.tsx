import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { emptyTreasury, TREASURY_ITEM_LIMIT } from '@/features/treasury/model';
import { useTreasuryStore } from '@/features/treasury/store';
import { loadFlavor, loadShopCatalog } from './catalog';
import { ShopsPage } from './ShopsPage';
import { useShopsStore } from './store';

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

function mount(path = '/dm/shops') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dm/shops" element={<ShopsPage />} />
        <Route path="/pl/dm/shops" element={<ShopsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function generate(kind: string, patch: Record<string, string> = {}) {
  const button = await screen.findByRole('button', { name: 'Generate' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: kind } });
  for (const [label, value] of Object.entries(patch))
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(button);
}

async function confirm(answer: boolean) {
  await act(async () => useDialogStore.getState().respond(answer));
}

const shop = () => screen.getByRole('article');

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  mocks.fail = false;
  loadShopCatalog.clear();
  loadFlavor.clear();
  useShopsStore.setState({ shops: [] });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('shops page', () => {
  it('opens a saved shop from the address', async () => {
    useShopsStore.getState().save({
      id: 'linked',
      name: 'Linked Curios',
      keeper: 'Ada',
      trait: 'kind',
      description: '',
      settings: {
        kind: 'magic',
        settlement: 'town',
        level: 5,
        theme: 'none',
        prices: 'fair',
      },
      lines: [],
      createdAt: 1,
    });
    mount('/dm/shops?shop=linked');
    expect(
      await within(shop()).findByRole('heading', { name: 'Linked Curios' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  });

  it('generates, saves, stocks, and deletes magic shops', async () => {
    mount();
    expect(screen.getByText(/Choose the type of shop/)).toBeInTheDocument();
    expect(screen.getByText('No saved shops yet.')).toBeInTheDocument();
    await generate('magic', {
      Settlement: 'city',
      'Party level': '9',
      Surroundings: 'coastal',
      Prices: 'pricey',
    });
    expect(
      within(shop()).getByText(/Magic item shop - City - party level 9/),
    ).toBeInTheDocument();
    expect(within(shop()).getByText(/Prices follow the 2024/)).toBeInTheDocument();
    const firstMore = within(shop()).getAllByRole('button', { name: /^One more: / })[0]!;
    const row = firstMore.closest('tr')!;
    fireEvent.click(firstMore);
    const before = Number(within(row).getByText(/^\d+$/).textContent);
    fireEvent.click(within(row).getByRole('button', { name: /^One fewer: / }));
    expect(Number(within(row).getByText(/^\d+$/).textContent)).toBe(before - 1);
    const name = within(shop()).getByRole('heading', { level: 2 }).textContent!;
    fireEvent.click(screen.getByRole('button', { name: 'Save shop' }));
    expect(screen.getByRole('status')).toHaveTextContent(`Saved ${name}.`);
    expect(screen.queryByRole('button', { name: 'Save shop' })).toBeNull();
    const savedRow = within(shop())
      .getAllByRole('button', { name: /^One more: / })[0]!
      .closest('tr')!;
    while (
      within(savedRow)
        .queryByRole('button', { name: /^One fewer: / })
        ?.hasAttribute('disabled') === false
    )
      fireEvent.click(within(savedRow).getByRole('button', { name: /^One fewer: / }));
    expect(within(savedRow).getByText('Sold out')).toBeInTheDocument();
    expect(useShopsStore.getState().shops[0]!.lines[0]!.quantity).toBe(0);

    await generate('general');
    expect(within(shop()).getByText(/General store/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
    expect(within(shop()).getByRole('heading', { level: 2 })).toHaveTextContent(name);
    fireEvent.click(screen.getByRole('button', { name: `Delete ${name}` }));
    await confirm(false);
    expect(useShopsStore.getState().shops).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: `Delete ${name}` }));
    await confirm(true);
    expect(useShopsStore.getState().shops).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent(`Deleted ${name}.`);
    expect(within(shop()).getByText(/General store/)).toBeInTheDocument();
  });

  it('sells goods to a character or the treasury', async () => {
    const hero = {
      ...createCharacter('Mira'),
      currency: { cp: 0, sp: 0, ep: 0, gp: 60, pp: 0 },
    };
    useCharacterStore.setState({ characters: { [hero.id]: hero }, order: [hero.id] });
    useTreasuryStore.getState().replace(emptyTreasury());
    const line = (kind: 'item' | 'spell', id: string, name: string, more = {}) => ({
      kind,
      id,
      name,
      price: 2500,
      quantity: 2,
      ...more,
    });
    useShopsStore.getState().save({
      id: 'linked',
      name: 'Linked Curios',
      keeper: 'Ada',
      trait: 'kind',
      description: '',
      settings: {
        kind: 'magic',
        settlement: 'town',
        level: 5,
        theme: 'none',
        prices: 'fair',
      },
      lines: [
        line('item', 'longsword', 'Longsword', { group: 'magic' }),
        line('spell', 'bless', 'Bless', {
          group: 'magic',
          level: 1,
          school: 'Enchantment',
        }),
      ],
      createdAt: 1,
    });
    mount('/dm/shops?shop=linked');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled(),
    );
    const buy = (name: string) =>
      fireEvent.click(screen.getByRole('button', { name: `Buy: ${name}` }));
    const dialog = () => screen.getByRole('dialog');
    const confirmButton = () => within(dialog()).getByRole('button', { name: 'Buy' });

    buy('Longsword');
    expect(within(dialog()).getByText('25 gp')).toBeInTheDocument();
    expect(within(dialog()).getByRole('status')).toHaveTextContent('enough coins');
    expect(confirmButton()).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText('Buyer'), {
      target: { value: hero.id },
    });
    fireEvent.change(within(dialog()).getByLabelText('Quantity'), {
      target: { value: '2' },
    });
    fireEvent.click(confirmButton());
    expect(screen.getByRole('status')).toHaveTextContent(
      'Bought 2 x Longsword for 50 gp: Mira.',
    );
    const bought = useCharacterStore.getState().characters[hero.id]!;
    expect(bought.currency.gp).toBe(10);
    expect(bought.inventory[0]).toMatchObject({ itemId: 'longsword', quantity: 2 });
    expect(screen.getByRole('button', { name: 'Buy: Longsword' })).toBeDisabled();

    buy('Bless');
    expect(within(dialog()).getByLabelText('Buyer')).toHaveValue(hero.id);
    fireEvent.change(within(dialog()).getByLabelText('Buyer'), {
      target: { value: '' },
    });
    fireEvent.click(within(dialog()).getByLabelText('Take the coins from the buyer'));
    fireEvent.click(confirmButton());
    expect(useTreasuryStore.getState().items[0]!.item).toMatchObject({
      name: 'Spell Scroll (Bless)',
      itemId: 'spell-scroll-level-1',
    });
    expect(useShopsStore.getState().shops[0]!.lines[1]!.quantity).toBe(1);

    act(() =>
      useTreasuryStore.setState({
        items: Array.from({ length: TREASURY_ITEM_LIMIT }, (_, index) => ({
          ...useTreasuryStore.getState().items[0]!,
          id: `i${index}`,
        })),
      }),
    );
    buy('Bless');
    fireEvent.click(within(dialog()).getByLabelText('Take the coins from the buyer'));
    fireEvent.click(confirmButton());
    expect(within(dialog()).getByRole('alert')).toHaveTextContent('treasury is full');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps an open shop when another is deleted and enforces the limit', async () => {
    mount();
    await generate('smith', { Settlement: 'metropolis', 'Party level': '12' });
    expect(within(shop()).getByRole('heading', { name: 'Weapons' })).toBeInTheDocument();
    expect(
      within(shop()).getByRole('heading', { name: 'Armor and shields' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save shop' }));
    const kept = useShopsStore.getState().shops[0]!;
    act(() => {
      useShopsStore.getState().save({ ...kept, id: 'other', name: 'Other Shop' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Other Shop' }));
    await confirm(true);
    expect(within(shop()).getByRole('heading', { level: 2 })).toHaveTextContent(
      kept.name,
    );
    act(() => {
      useShopsStore.setState({
        shops: Array.from({ length: 50 }, (_, index) => ({ ...kept, id: `x${index}` })),
      });
    });
    await generate('alchemist');
    expect(
      within(shop()).getByRole('heading', { name: 'Alchemical supplies' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save shop' }));
    expect(screen.getByRole('alert')).toHaveTextContent('You can keep up to 50 shops.');
  });

  it('browses spell scrolls like a wizard', async () => {
    mount();
    await generate('scrolls', {
      Settlement: 'metropolis',
      'Party level': '20',
      Surroundings: 'arcane',
    });
    expect(
      within(shop()).getByText(/Scroll prices follow the 2024 rules/),
    ).toBeInTheDocument();
    const rows = () => within(shop()).getAllByRole('row').length - 1;
    const total = rows();
    expect(total).toBe(32);
    fireEvent.change(within(shop()).getByLabelText('Class'), {
      target: { value: 'Wizard' },
    });
    expect(rows()).toBeLessThan(total);
    fireEvent.change(within(shop()).getByLabelText('Class'), { target: { value: '' } });
    fireEvent.change(within(shop()).getByLabelText('Spell level'), {
      target: { value: '1' },
    });
    const levelOne = rows();
    expect(within(shop()).getAllByText('2 h, 50 gp')).toHaveLength(levelOne);
    fireEvent.change(within(shop()).getByLabelText('Spell level'), {
      target: { value: '' },
    });
    fireEvent.change(within(shop()).getByLabelText('Search scrolls'), {
      target: { value: 'zzzz' },
    });
    expect(within(shop()).getByText('Nothing in stock matches.')).toBeInTheDocument();
    expect(
      within(shop()).queryByRole('link', { name: 'Spell cards for these scrolls' }),
    ).toBeNull();
    fireEvent.click(within(shop()).getByRole('button', { name: 'Clear search' }));
    expect(
      within(shop()).getByRole('link', { name: 'Spell cards for these scrolls' }),
    ).toHaveAttribute('href', expect.stringMatching(/^\/spell-cards\/\?spells=/));
    const link = within(shop())
      .getAllByRole('link')
      .find((item) => item.getAttribute('href')!.startsWith('/compendium/spells/'));
    expect(link).toBeDefined();
  });

  it('shows cantrips and Polish prices', async () => {
    let seed = 1;
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    });
    mount('/pl/dm/shops');
    const button = await screen.findByRole('button', { name: 'Generuj' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.change(screen.getByLabelText('Rodzaj'), { target: { value: 'scrolls' } });
    fireEvent.click(button);
    const cantrips = within(shop()).queryAllByText(/^Sztuczka/);
    expect(cantrips.length).toBeGreaterThan(0);
    fireEvent.change(within(shop()).getByLabelText('Poziom zaklęcia'), {
      target: { value: '0' },
    });
    expect(within(shop()).queryAllByText('-')).toHaveLength(cantrips.length);
    expect(within(shop()).getByRole('option', { name: 'Sztuczki' })).toBeInTheDocument();
    expect(within(shop()).getAllByText(/ sz$/).length).toBeGreaterThan(0);
  });

  it('runs a tavern', async () => {
    mount();
    await generate('tavern', { Settlement: 'metropolis', Surroundings: 'holy' });
    for (const heading of [
      'Lodging per night',
      'Meals per day',
      'House specials',
      'Drinks',
      'Tonight',
      'Patrons',
      'Rumors',
    ])
      expect(within(shop()).getByRole('heading', { name: heading })).toBeInTheDocument();
    expect(within(shop()).getByText('Aristocratic room')).toBeInTheDocument();
    expect(within(shop()).getByText('4 gp')).toBeInTheDocument();
    expect(within(shop()).queryByRole('columnheader', { name: 'In stock' })).toBeNull();
    expect(
      within(shop()).getAllByRole('columnheader', { name: 'Offer' }).length,
    ).toBeGreaterThan(0);
  });

  it('shows saved shops while the catalog is unavailable', async () => {
    mount();
    await generate('scrolls', { Settlement: 'metropolis', 'Party level': '20' });
    fireEvent.click(screen.getByRole('button', { name: 'Save shop' }));
    const saved = useShopsStore.getState().shops[0]!;
    cleanup();
    mocks.fail = true;
    loadShopCatalog.clear();
    mount();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${saved.name}`) }));
    expect(within(shop()).getByText(saved.lines[0]!.name)).toBeInTheDocument();
    expect(within(shop()).getByRole('option', { name: 'Wizard' })).toBeInTheDocument();
  });

  it('reports data that cannot load', async () => {
    mocks.fail = true;
    mount();
    const alert = await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
    mocks.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled(),
    );
  });
});
