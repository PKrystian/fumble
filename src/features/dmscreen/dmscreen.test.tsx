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
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useRollStore } from '@/features/dice/rollStore';
import { INITIATIVE_KEY, serializeInitiative } from '@/features/initiative/model';
import { useInitiativeStore } from '@/features/initiative/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { createTable } from '@/features/tables/model';
import { useTablesStore } from '@/features/tables/store';
import { useDialogStore } from '@/features/ui/confirmStore';
import { useContentModeStore } from '@/features/ui/contentModeStore';
import {
  categoryLoader,
  loadConditions,
  loadReferenceIndex,
  referenceResults,
} from './data';
import rules from '@/data/dmscreen/rules.json';
import { DmScreenPage } from './DmScreenPage';
import {
  defaultScreen,
  DM_SCREEN_KEY,
  isLegacyScreen,
  isScreenBackup,
  isScreenData,
  migrateScreen,
  PIN_LIMIT,
  SNIPPET_LIMIT,
  TAB_LIMIT,
  WIDGET_LIMIT,
  type Columns,
  type ScreenWidget,
} from './model';
import { activeTab, useScreenStore } from './store';

const mocks = vi.hoisted(() => ({
  rulesFail: false,
  fail: false,
  search: null as null | (() => Promise<unknown>),
}));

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

vi.mock('@/features/search/searchIndex', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/search/searchIndex')>();
  return {
    ...actual,
    loadSearchIndex: (locale: 'en' | 'pl') =>
      mocks.search
        ? mocks.search()
        : Promise.resolve({
            categories: ['spells', 'conditions'].map((id) => ({
              id,
              label: id === 'spells' ? 'Spells' : 'Conditions',
              items: generatedItems(id),
            })),
            wiki: [],
            locale,
          }),
  };
});

vi.mock('./data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./data')>();
  const loadScreenRules = (locale: 'en' | 'pl') =>
    mocks.rulesFail
      ? Promise.reject(new Error('offline'))
      : actual.loadScreenRules(locale);
  return { ...actual, loadScreenRules };
});

function mount(path = '/dm/screen') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <DmScreenPage />
    </MemoryRouter>,
  );
}

function layout(widgets: ScreenWidget[], columns: Columns = 1) {
  return { tabs: [{ id: 'main', name: '', columns, widgets }], activeId: 'main' };
}

function only(...widgets: ScreenWidget[]) {
  useScreenStore.setState(layout(widgets));
}

const current = () => activeTab(useScreenStore.getState());

const panel = (name: string) =>
  screen.getByRole('heading', { name }).closest('section') as HTMLElement;

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  mocks.fail = false;
  mocks.rulesFail = false;
  mocks.search = null;
  loadConditions.clear();
  loadReferenceIndex.clear();
  categoryLoader('spells').clear();
  categoryLoader('conditions').clear();
  useScreenStore.setState(defaultScreen());
  useCharacterStore.setState({ characters: {}, order: [] });
  useInitiativeStore.getState().reloadStored();
  useTablesStore.getState().reload();
  useRollStore.setState({ log: [], error: null });
  useContentModeStore.setState({ mode: '2024' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('dm screen model and store', () => {
  it('validates stored layouts', () => {
    const data = {
      columns: 3,
      widgets: [
        { id: 'a', type: 'reference', pins: [{ category: 'spells', id: 'fireball' }] },
        { id: 'b', type: 'table', tableId: 't1' },
        { id: 'c', type: 'notes', notes: 'x', title: 'Clues' },
        {
          id: 'd',
          type: 'rules',
          snippets: [
            { id: 's1', rule: 'cover', open: true },
            { id: 's2', title: 'Own', text: 'Text' },
          ],
        },
      ],
    };
    expect(isLegacyScreen(data)).toBe(true);
    const screenData = {
      tabs: [{ id: 'main', name: 'Main', ...data }],
      activeId: 'main',
    };
    expect(isScreenData(screenData)).toBe(true);
    for (const change of [
      { columns: 4 },
      { widgets: 'x' },
      { widgets: Array(WIDGET_LIMIT + 1).fill({ id: 'a', type: 'dice' }) },
      {
        widgets: [
          { id: 'a', type: 'dice' },
          { id: 'a', type: 'dice' },
        ],
      },
      { widgets: [null] },
      { widgets: [{ id: 1, type: 'dice' }] },
      { widgets: [{ id: 'a', type: 'map' }] },
      { widgets: [{ id: 'a', type: 'dice', title: 'x'.repeat(61) }] },
      { widgets: [{ id: 'a', type: 'table', tableId: 1 }] },
      { widgets: [{ id: 'a', type: 'reference', pins: 'x' }] },
      {
        widgets: [
          {
            id: 'a',
            type: 'reference',
            pins: Array(PIN_LIMIT + 1).fill({ category: 'a', id: 'b' }),
          },
        ],
      },
      { widgets: [{ id: 'a', type: 'reference', pins: [{ category: 1, id: 'b' }] }] },
      { widgets: [{ id: 'a', type: 'reference', pins: [null] }] },
      { widgets: [{ id: 'a', type: 'notes', notes: 'x'.repeat(20001) }] },
      { widgets: [{ id: 'a', type: 'rules', snippets: 'x' }] },
      {
        widgets: [
          {
            id: 'a',
            type: 'rules',
            snippets: Array.from({ length: SNIPPET_LIMIT + 1 }, (_, index) => ({
              id: `s${index}`,
            })),
          },
        ],
      },
      {
        widgets: [
          {
            id: 'a',
            type: 'rules',
            snippets: [{ id: 's' }, { id: 's' }],
          },
        ],
      },
      { widgets: [{ id: 'a', type: 'rules', snippets: [null] }] },
      { widgets: [{ id: 'a', type: 'rules', snippets: [{ id: 's', rule: 1 }] }] },
      { widgets: [{ id: 'a', type: 'rules', snippets: [{ id: 's', title: 1 }] }] },
      {
        widgets: [
          { id: 'a', type: 'rules', snippets: [{ id: 's', text: 'x'.repeat(4001) }] },
        ],
      },
      { widgets: [{ id: 'a', type: 'rules', snippets: [{ id: 's', open: 'yes' }] }] },
    ])
      expect(
        isScreenData({ ...screenData, tabs: [{ ...screenData.tabs[0], ...change }] }),
      ).toBe(false);
    for (const change of [
      { activeId: 1 },
      { tabs: 'x' },
      { tabs: [] },
      {
        tabs: Array.from({ length: TAB_LIMIT + 1 }, (_, index) => ({
          ...screenData.tabs[0],
          id: `t${index}`,
        })),
      },
      { tabs: [screenData.tabs[0], screenData.tabs[0]] },
      { tabs: [{ ...screenData.tabs[0], name: 1 }] },
      { tabs: [null] },
    ])
      expect(isScreenData({ ...screenData, ...change })).toBe(false);
    expect(isScreenData(null)).toBe(false);
    expect(isLegacyScreen(null)).toBe(false);
    expect(migrateScreen(data, 1)).toEqual({
      tabs: [{ id: 'main', name: '', ...data }],
      activeId: 'main',
    });
    expect(migrateScreen(screenData, 2)).toBe(screenData);
    expect(migrateScreen({ columns: 9 }, 1)).toEqual({ columns: 9 });
    expect(isScreenBackup({ version: 1, state: data })).toBe(true);
    expect(isScreenBackup({ version: 2, state: screenData })).toBe(true);
    expect(isScreenBackup({ version: 2, state: data })).toBe(false);
    expect(isScreenBackup({ version: 3, state: screenData })).toBe(false);
    expect(isScreenBackup(null)).toBe(false);
  });

  it('edits the layout and keeps it in storage', async () => {
    const store = useScreenStore.getState();
    const id = store.add('notes')!;
    store.update(id, { notes: 'Hi' });
    expect(current().widgets.at(-1)).toEqual({
      id,
      type: 'notes',
      notes: 'Hi',
    });
    store.move(id, -1);
    expect(current().widgets.at(-2)!.id).toBe(id);
    store.move(id, 10);
    store.move('missing', 1);
    store.remove(id);
    expect(current().widgets).toHaveLength(5);
    useScreenStore.setState(
      layout(
        Array.from({ length: WIDGET_LIMIT }, (_, index) => ({
          id: `w${index}`,
          type: 'dice' as const,
        })),
      ),
    );
    expect(useScreenStore.getState().add('dice')).toBeNull();
    store.setColumns(3);
    store.reset();
    expect(current().columns).toBe(2);
    expect(JSON.parse(localStorage.getItem(DM_SCREEN_KEY)!).state.tabs[0].columns).toBe(
      2,
    );
    localStorage.setItem(
      DM_SCREEN_KEY,
      JSON.stringify({ state: { columns: 9 }, version: 1 }),
    );
    await useScreenStore.persist.rehydrate();
    expect(current().columns).toBe(2);
    localStorage.setItem(
      DM_SCREEN_KEY,
      JSON.stringify({ state: { columns: 1, widgets: [] }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: DM_SCREEN_KEY }));
    await waitFor(() => expect(current().widgets).toEqual([]));
    expect(current().columns).toBe(1);
  });

  it('adds, renames, moves, and removes tabs', () => {
    const store = useScreenStore.getState();
    const second = store.addTab()!;
    expect(useScreenStore.getState().activeId).toBe(second);
    expect(current()).toEqual({ id: second, name: '', columns: 2, widgets: [] });
    const third = store.addTab({ name: 'Travel', columns: 1, widgets: [] })!;
    store.renameTab(second, 'Combat');
    store.setColumns(3);
    expect(useScreenStore.getState().tabs.map((tab) => tab.columns)).toEqual([2, 2, 3]);
    store.moveTab(third, -1);
    store.moveTab(third, -5);
    expect(useScreenStore.getState().tabs.map((tab) => tab.name)).toEqual([
      '',
      'Travel',
      'Combat',
    ]);
    store.selectTab('main');
    store.removeTab(second);
    expect(useScreenStore.getState().activeId).toBe('main');
    store.selectTab(third);
    store.removeTab(third);
    expect(useScreenStore.getState().activeId).toBe('main');
    store.removeTab('main');
    expect(useScreenStore.getState().tabs).toHaveLength(1);
    useScreenStore.setState({ activeId: 'gone' });
    expect(current().id).toBe('main');
    useScreenStore.setState({
      tabs: Array.from({ length: TAB_LIMIT }, (_, index) => ({
        id: `t${index}`,
        name: '',
        columns: 1 as const,
        widgets: [],
      })),
    });
    expect(store.addTab()).toBeNull();
  });

  it('finds compendium results for pinning', async () => {
    const index = await loadReferenceIndex('en');
    const results = referenceResults(index, '2024', 'en', 'fireball');
    expect(results[0]).toMatchObject({
      category: 'spells',
      id: 'fireball',
      categoryLabel: 'Spells',
    });
    expect(await categoryLoader('unknown')('en')).toEqual([]);
    expect(categoryLoader('spells')).toBe(categoryLoader('spells'));
  });
});

describe('dm screen page', () => {
  it('adds, moves, removes, and resets panels', async () => {
    mount();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent),
    ).toEqual(['Initiative', 'Party', 'Dice', 'Conditions', 'Notes']);
    fireEvent.change(screen.getByLabelText('Columns'), { target: { value: '3' } });
    expect(current().columns).toBe(3);
    fireEvent.change(screen.getByLabelText('Panel'), { target: { value: 'table' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add panel' }));
    expect(screen.getByRole('heading', { name: 'Random table' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Initiative up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Random table down' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move Initiative down' }));
    expect(current().widgets[1]!.type).toBe('initiative');
    fireEvent.click(screen.getByRole('button', { name: 'Move Initiative up' }));
    expect(current().widgets[0]!.type).toBe('initiative');
    fireEvent.click(screen.getByRole('button', { name: 'Restore default layout' }));
    await act(async () => useDialogStore.getState().respond(false));
    expect(current().widgets).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Restore default layout' }));
    await act(async () => useDialogStore.getState().respond(true));
    expect(current().widgets).toHaveLength(5);
    for (const name of ['Initiative', 'Party', 'Dice', 'Conditions', 'Notes'])
      fireEvent.click(screen.getByRole('button', { name: `Remove ${name}` }));
    expect(screen.getByText('No panels. Add one above.')).toBeInTheDocument();
    act(() =>
      useScreenStore.setState(
        layout(
          Array.from({ length: WIDGET_LIMIT }, (_, index) => ({
            id: `n${index}`,
            type: 'notes' as const,
          })),
        ),
      ),
    );
    expect(screen.getByRole('button', { name: 'Add panel' })).toBeDisabled();
  });

  it('shows and advances initiative', () => {
    only({ id: 'i', type: 'initiative' });
    mount();
    expect(screen.getByText('No combatants yet.')).toBeInTheDocument();
    cleanup();
    localStorage.setItem(
      INITIATIVE_KEY,
      serializeInitiative({
        combatants: [
          {
            id: 'a',
            name: 'Goblin',
            initiative: 12,
            ac: 15,
            hpCurrent: 7,
            hpMax: 7,
            conditions: '',
            isPlayer: false,
          },
          {
            id: 'b',
            name: 'Mira',
            initiative: 18,
            ac: null,
            hpCurrent: 30,
            hpMax: null,
            conditions: 'Poisoned',
            isPlayer: true,
          },
          {
            id: 'c',
            name: 'Bat',
            initiative: null,
            ac: 12,
            hpCurrent: null,
            hpMax: 1,
            conditions: '',
            isPlayer: false,
          },
        ],
        round: 1,
        turnId: 'b',
      }),
    );
    useInitiativeStore.getState().reloadStored();
    mount();
    expect(screen.getByText('Round 1')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      '18MiraPoisonedAC -, HP 30',
      '12GoblinAC 15, HP 7/7',
      '-BatAC 12, HP -',
    ]);
    expect(rows[0]).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Next turn/ }));
    expect(useInitiativeStore.getState().turnId).toBe('a');
    fireEvent.click(screen.getByRole('button', { name: /Previous/ }));
    expect(useInitiativeStore.getState().turnId).toBe('b');
    act(() =>
      useInitiativeStore.setState((state) => ({
        round: 0,
        turnId: null,
        combatants: state.combatants.map((row) =>
          row.id === 'a' ? { ...row, hpCurrent: 0, hidden: true } : row,
        ),
      })),
    );
    expect(screen.queryByText('Round 1')).toBeNull();
    expect(screen.getByRole('button', { name: /Previous/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Start/ })).toBeEnabled();
    expect(screen.getByText('Goblin')).toHaveClass('line-through');
    act(() => useInitiativeStore.setState({ status: 'unreadable' }));
    expect(screen.getByText(/needs attention/)).toBeInTheDocument();
  });

  it('summarizes the party', () => {
    only({ id: 'p', type: 'party' });
    mount();
    expect(screen.getByText('No player characters yet.')).toBeInTheDocument();
    const mira = {
      ...createCharacter('Mira'),
      hp: { current: 20, max: 30, temp: 5 },
      conditions: 'Bane',
      conditionIds: ['prone' as const],
      exhaustion: 1,
      concentration: 'Bless',
      spellcastingAbility: 'wis' as const,
    };
    const tor = { ...createCharacter('  '), hp: { current: 9, max: 12, temp: 0 } };
    const npc = { ...createCharacter('Villain'), role: 'dm' as const };
    act(() =>
      useCharacterStore.setState({
        characters: { [mira.id]: mira, [tor.id]: tor, [npc.id]: npc },
        order: [mira.id, 'missing', tor.id, npc.id],
      }),
    );
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole('link', { name: 'Mira' })).toHaveAttribute(
      'href',
      `/character/${mira.id}/`,
    );
    expect(rows[0]).toHaveTextContent('20/30 +5');
    expect(rows[0]).toHaveTextContent('Prone, Exhaustion 1, Bane');
    expect(rows[0]).toHaveTextContent('Concentrating: Bless');
    expect(rows[1]).not.toHaveTextContent('Concentrating');
    expect(rows[1]).toHaveTextContent('Unnamed');
    expect(rows[1]).toHaveTextContent('9/12');
    expect(screen.queryByText('Villain')).toBeNull();
  });

  it('restores item charges for the party at dawn', () => {
    only({ id: 'p', type: 'party' });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const wand = {
      id: 'w',
      name: 'Wand',
      quantity: 1,
      notes: '',
      charges: { max: 7, used: 4, reset: 'dawn' as const, regain: '1d6+1' },
    };
    const mira = { ...createCharacter('Mira'), inventory: [wand] };
    const tor = {
      ...createCharacter(' '),
      inventory: [{ ...wand, id: 'x', charges: { ...wand.charges, regain: 'oops' } }],
    };
    const plain = createCharacter('Ola');
    act(() =>
      useCharacterStore.setState({
        characters: { [mira.id]: mira, [tor.id]: tor, [plain.id]: plain },
        order: [mira.id, tor.id, plain.id],
      }),
    );
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Dawn for the party' }));
    expect(
      screen.getByText('Item charges restored for Mira, Unnamed.'),
    ).toBeInTheDocument();
    expect(
      useCharacterStore.getState().characters[mira.id]!.inventory[0]!.charges!.used,
    ).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Dawn for the party' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dawn for the party' }));
    expect(screen.getByText('No item charges to restore.')).toBeInTheDocument();
    act(() =>
      useCharacterStore.setState({
        characters: { [plain.id]: plain },
        order: [plain.id],
      }),
    );
    expect(screen.queryByRole('button', { name: 'Dawn for the party' })).toBeNull();
  });

  it('rolls dice', () => {
    only({ id: 'd', type: 'dice' });
    mount();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    fireEvent.click(screen.getByRole('button', { name: 'd20' }));
    expect(screen.getByRole('status')).toHaveTextContent('1d20: 20');
    fireEvent.submit(screen.getByLabelText('Dice expression').closest('form')!);
    fireEvent.change(screen.getByLabelText('Dice expression'), {
      target: { value: '2d6+3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }));
    expect(screen.getByRole('status')).toHaveTextContent('2d6 + 3: 15');
    fireEvent.change(screen.getByLabelText('Dice expression'), {
      target: { value: 'oops' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Roll' }));
    expect(screen.getByRole('status')).toHaveTextContent('Check the dice expression.');
    expect(screen.getByLabelText('Dice expression')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('shows conditions', async () => {
    only({ id: 'c', type: 'conditions' });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Blinded' }));
    expect(screen.getAllByText(/can't see/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Cackle Fever/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open in the compendium' })).toHaveAttribute(
      'href',
      expect.stringContaining('/compendium/conditions/'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Blinded' }));
    expect(screen.queryByRole('link', { name: 'Open in the compendium' })).toBeNull();
  });

  it('leaves diseases out of the Polish condition list', async () => {
    const names = (await loadConditions('pl')).map((item) => item.name);
    expect(names).toContain('Oślepiony');
    expect(names).not.toContain('Chichocząca Gorączka');
  });

  it('pins and unpins compendium entries', async () => {
    only({ id: 'r', type: 'reference', pins: [{ category: 'spells', id: 'missing' }] });
    mount();
    const search = screen.getByRole('searchbox', { name: 'Search the compendium' });
    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(await screen.findByText('No matches.')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'fireball' } });
    fireEvent.click(await screen.findByRole('button', { name: /^Fireball/ }));
    expect(current().widgets[0]!.pins).toEqual([
      { category: 'spells', id: 'missing' },
      { category: 'spells', id: 'fireball' },
    ]);
    fireEvent.change(search, { target: { value: 'fireball' } });
    expect(await screen.findByRole('button', { name: /^Fireball/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.click(screen.getAllByText('missing')[0]!);
    expect(
      await screen.findByText('This entry is not available in the current data.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Fireball', { selector: 'summary' }));
    expect(await screen.findByText(/bright streak/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Fireball' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unpin missing' }));
    expect(screen.getByText(/Search to pin spells/)).toBeInTheDocument();

    cleanup();
    only({
      id: 'r',
      type: 'reference',
      pins: [
        { category: 'nowhere', id: 'x' },
        ...Array.from({ length: PIN_LIMIT - 1 }, (_, index) => ({
          category: 'spells',
          id: `s${index}`,
        })),
      ],
    });
    mount();
    fireEvent.click(screen.getByText('x', { selector: 'summary' }));
    expect(
      await screen.findAllByText('This entry is not available in the current data.'),
    ).toHaveLength(PIN_LIMIT);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fireball' } });
    expect(await screen.findByRole('button', { name: /^Fireball/ })).toBeDisabled();
    act(() => useScreenStore.setState(layout([{ id: 'r', type: 'reference' }])));
    expect(screen.getByText(/Search to pin spells/)).toBeInTheDocument();
  });

  it('reports a failed compendium load', async () => {
    mocks.fail = true;
    mocks.search = () => Promise.reject(new Error('offline'));
    only(
      { id: 'r', type: 'reference', pins: [{ category: 'spells', id: 'fireball' }] },
      { id: 'c', type: 'conditions' },
    );
    mount();
    expect(
      (await screen.findAllByText('Could not load the tables.')).length,
    ).toBeGreaterThan(1);
  });

  it('rolls on a random table and keeps notes', () => {
    only({ id: 't', type: 'table', tableId: 'missing' }, { id: 'n', type: 'notes' });
    mount();
    expect(screen.getByText('No random tables yet.')).toBeInTheDocument();
    act(() =>
      useTablesStore.getState().replaceData({
        tables: [
          createTable('a', 'Weather', [{ id: 'r', text: 'Sun', weight: 1 }], 1),
          createTable('b', '', [], 1, '2d6'),
        ],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Roll d1' }));
    expect(screen.getByRole('status')).toHaveTextContent('1: Sun');
    fireEvent.change(screen.getByLabelText('Table'), { target: { value: 'b' } });
    expect(current().widgets[0]!.tableId).toBe('b');
    expect(screen.getByRole('option', { name: 'Untitled table' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll 2d6' })).toBeDisabled();
    act(() =>
      useTablesStore.getState().replaceData({
        tables: [
          {
            ...createTable('b', 'Odd', [], 1, '2d6'),
            history: [{ roll: 12, rowId: null, text: '', at: 1 }],
          },
        ],
      }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('12: No row matches this roll.');
    fireEvent.change(within(panel('Notes')).getByRole('textbox'), {
      target: { value: 'Clue' },
    });
    expect(current().widgets[1]!.notes).toBe('Clue');
    expect(panel('Notes')).toBeInTheDocument();
  });

  it('switches, renames, moves, and removes tabs', async () => {
    mount();
    const tabs = () => screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(screen.getByRole('tab', { name: 'Tab 1' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Remove tab Tab 1' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'New tab' }));
    expect(screen.getByRole('tab', { name: 'Tab 2' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('No panels. Add one above.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tab name'), { target: { value: 'Combat' } });
    const combat = screen.getByRole('tab', { name: 'Combat' });
    fireEvent.keyDown(combat, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Tab 1' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Tab 1' }), { key: 'ArrowLeft' });
    expect(combat).toHaveFocus();
    fireEvent.keyDown(combat, { key: 'Home' });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Tab 1' }), { key: 'End' });
    fireEvent.keyDown(combat, { key: 'a' });
    expect(combat).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Move Combat right' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move Combat left' }));
    expect(tabs()).toEqual(['Combat', 'Tab 2']);
    expect(screen.getByRole('button', { name: 'Move Combat left' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move Combat right' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Tab 1' }));
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent),
    ).toEqual(['Initiative', 'Party', 'Dice', 'Conditions', 'Notes']);
    fireEvent.click(screen.getByRole('tab', { name: 'Combat' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove tab Combat' }));
    await act(async () => useDialogStore.getState().respond(false));
    expect(tabs()).toEqual(['Tab 1', 'Combat']);
    fireEvent.click(screen.getByRole('button', { name: 'Remove tab Combat' }));
    await act(async () => useDialogStore.getState().respond(true));
    expect(tabs()).toEqual(['Tab 1']);
    act(() =>
      useScreenStore.setState({
        tabs: Array.from({ length: TAB_LIMIT }, (_, index) => ({
          id: `t${index}`,
          name: `T${index}`,
          columns: 1 as const,
          widgets: [],
        })),
      }),
    );
    expect(screen.getByRole('button', { name: 'New tab' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Rules tab' })).toBeDisabled();
  });

  it('adds a rules tab with a cheat sheet for every topic', async () => {
    mocks.rulesFail = true;
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Rules tab' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not/i);
    mocks.rulesFail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Rules tab' }));
    expect(await screen.findByRole('tab', { name: 'Rules' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((item) => item.textContent),
    ).toEqual(['Combat', 'Exploration', 'Social and downtime']);
    expect(current().columns).toBe(3);
    expect(await within(panel('Combat')).findByText('Your turn')).toBeInTheDocument();
    cleanup();
    useScreenStore.setState(defaultScreen());
    mount('/pl/dm/screen');
    fireEvent.click(screen.getByRole('button', { name: 'Zakładka zasad' }));
    expect(await screen.findByRole('tab', { name: 'Zasady' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Walka' })).toBeInTheDocument();
  });

  it('shows ready and own cheat sheets', async () => {
    only({ id: 'r', type: 'rules' });
    mount();
    expect(
      screen.getByText(
        'No cheat sheets yet. Add ready rule summaries or your own below.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Add summary' }));
    fireEvent.change(screen.getByLabelText('Rule summary'), {
      target: { value: 'cover' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add summary' }));
    expect(screen.getByText('Three-quarters')).toBeInTheDocument();
    expect(
      screen.getByText('Only the most protective degree of cover applies.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Cover' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Panel title'), {
      target: { value: 'Fight' },
    });
    expect(screen.getByRole('heading', { name: 'Fight' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Move Cover up' }));
    expect(current().widgets[0]!.snippets!.map((item) => item.rule)).toEqual([
      'cover',
      'turn',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Move Cover down' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Your turn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Own cheat sheet' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Ambush' } });
    fireEvent.change(screen.getByLabelText('Text'), {
      target: { value: 'Line one\n\nLine two' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Line one')).toBeInTheDocument();
    expect(screen.getByText('Line two')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Ambush' }));
    expect(screen.getByLabelText('Title')).toHaveValue('Ambush');
    fireEvent.click(screen.getByRole('button', { name: 'Edit Ambush' }));
    expect(screen.queryByLabelText('Title')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Own cheat sheet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(
      screen.getByText('No text yet. Use the pencil button to write it.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit Untitled cheat sheet' }),
    ).toBeInTheDocument();
    const details = screen.getByText('Ambush').closest('details')!;
    expect(details.open).toBe(true);
    details.open = false;
    fireEvent(details, new Event('toggle'));
    expect(current().widgets[0]!.snippets![1]!.open).toBe(false);
    fireEvent(details, new Event('toggle'));
    expect(current().widgets[0]!.snippets![1]!.open).toBe(false);
  });

  it('handles missing, full, and unavailable cheat sheets', async () => {
    mocks.rulesFail = true;
    only({ id: 'r', type: 'rules', snippets: [{ id: 'x', rule: 'gone' }] });
    mount();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('This summary is not available.')).toBeNull();
    mocks.rulesFail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('This summary is not available.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove gone' })).toBeInTheDocument();
    act(() =>
      useScreenStore.setState(
        layout([{ id: 'r', type: 'rules', snippets: [{ id: 'o' }] }]),
      ),
    );
    expect(
      screen.getByText('No text yet. Use the pencil button to write it.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Untitled cheat sheet' }));
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getByLabelText('Text')).toHaveValue('');
    act(() =>
      useScreenStore.setState(
        layout([
          {
            id: 'r',
            type: 'rules',
            snippets: rules.rules.map((rule) => ({ id: rule.id, rule: rule.id })),
          },
        ]),
      ),
    );
    expect(screen.getByRole('button', { name: 'Add summary' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Own cheat sheet' })).toBeEnabled();
    act(() =>
      useScreenStore.setState(
        layout([
          {
            id: 'r',
            type: 'rules',
            snippets: Array.from({ length: SNIPPET_LIMIT }, (_, index) => ({
              id: `s${index}`,
              title: `S${index}`,
            })),
          },
        ]),
      ),
    );
    expect(screen.getByRole('button', { name: 'Own cheat sheet' })).toBeDisabled();
  });
});
