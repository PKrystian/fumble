import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { useDialogStore } from '@/features/ui/confirmStore';
import { createTable, TABLES_KEY, type RandomTable } from './model';
import { useTablesStore } from './store';
import { TablePage } from './TablePage';
import { TablesDataNotice } from './TablesDataNotice';
import { TablesListPage } from './TablesListPage';

const mocks = vi.hoisted(() => ({ download: vi.fn() }));

vi.mock('@/features/storage/downloadFile', () => ({
  downloadTextFile: (...args: unknown[]) => mocks.download(...args),
}));

const clipboard = { writeText: vi.fn<(text: string) => Promise<void>>() };

function Location() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
}

function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dm/tables" element={<TablesListPage />} />
        <Route path="/dm/tables/:id" element={<TablePage />} />
        <Route path="/pl/dm/tables" element={<TablesListPage />} />
        <Route path="/pl/dm/tables/:id" element={<TablePage />} />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

function weather(overrides: Partial<RandomTable> = {}): RandomTable {
  return {
    ...createTable(
      't1',
      'Weather',
      [
        { id: 'a', text: 'Sun', weight: 3 },
        { id: 'b', text: 'Rain with [[1d4]] {@condition blinded} bats', weight: 1 },
      ],
      1,
    ),
    ...overrides,
  };
}

const tables = () => useTablesStore.getState().data.tables;

async function confirm(answer: boolean) {
  await act(async () => useDialogStore.getState().respond(answer));
}

beforeEach(() => {
  localStorage.clear();
  useTablesStore.getState().reload();
  mocks.download.mockReset();
  Object.defineProperty(navigator, 'clipboard', { value: clipboard, configurable: true });
  clipboard.writeText.mockReset();
  clipboard.writeText.mockResolvedValue(undefined);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    setTimeout(() => callback(0), 0);
    return 0;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('random tables list', () => {
  it('adds example tables that roll on each other', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    mount('/dm/tables');
    expect(screen.getByText('No random tables yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add example tables' }));
    expect(tables().map((table) => table.name)).toEqual([
      'Tavern adjectives',
      'Tavern nouns',
      'Tavern names',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Roll on Tavern names' }));
    expect(screen.getByText('The Golden Dragon')).toBeInTheDocument();
    expect(screen.getAllByText(/Rows: 6, d6/)).toHaveLength(3);
  });

  it('creates a table from pasted rows and opens it', () => {
    mount('/dm/tables');
    fireEvent.click(screen.getByRole('button', { name: 'New table' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: ' Loot ' },
    });
    fireEvent.change(within(dialog).getByLabelText('Dice'), { target: { value: 'x' } });
    expect(
      within(dialog).getByText(
        'Enter dice such as d20 or 2d6, or leave the field empty.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Create table' })).toBeDisabled();
    fireEvent.submit(dialog.querySelector('form')!);
    expect(tables()).toEqual([]);
    fireEvent.change(within(dialog).getByLabelText('Dice'), {
      target: { value: ' 2d6 ' },
    });
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'After battle' },
    });
    fireEvent.change(within(dialog).getByLabelText('Rows'), {
      target: { value: '2-5 | Coins\n6 | Gem' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create table' }));
    expect(tables()[0]).toMatchObject({
      name: 'Loot',
      dice: '2d6',
      description: 'After battle',
    });
    expect(tables()[0]!.rows.map((row) => row.weight)).toEqual([4, 1]);
    expect(screen.getByTestId('location')).toHaveTextContent(
      `/dm/tables/${tables()[0]!.id}`,
    );
  });

  it('creates an empty table without a description and stays at the limit', () => {
    mount('/dm/tables');
    fireEvent.click(screen.getByRole('button', { name: 'New table' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create table' }));
    expect(tables()[0]).toMatchObject({ name: '', description: '', rows: [] });
    cleanup();
    useTablesStore.getState().replaceData({
      tables: Array.from({ length: 200 }, (_, index) => weather({ id: `t${index}` })),
    });
    mount('/dm/tables');
    fireEvent.click(screen.getByRole('button', { name: 'New table' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create table' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/dm\/tables$/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Duplicate Weather' })[0]!);
    expect(screen.queryByText(/Duplicated/)).toBeNull();
  });

  it('duplicates, deletes, and restores tables', async () => {
    useTablesStore.getState().replaceData({
      tables: [
        weather({ history: [{ roll: 9, rowId: null, text: '', at: 1 }] }),
        weather({ id: 't2', name: '' }),
      ],
    });
    mount('/dm/tables');
    expect(screen.getByText('No row matches this roll.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Weather' }));
    expect(screen.getByRole('status')).toHaveTextContent('Duplicated Weather.');
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute('data-table-open', tables()[1]!.id),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete Untitled table' }));
    await confirm(false);
    expect(tables()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Untitled table' }));
    await confirm(true);
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Untitled table.');
    act(() => {
      useTablesStore
        .getState()
        .replaceData({ tables: [weather(), weather({ id: 't2' })] });
      useTablesStore.setState({ deleted: { table: weather({ id: 't2' }), index: 1 } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Untitled table.');
    act(() => useTablesStore.getState().remove('t2'));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Table restored.');
    fireEvent.click(screen.getAllByRole('button', { name: /^Weather/ })[0]!);
    expect(screen.getByTestId('location')).toHaveTextContent('/dm/tables/t1');
  });

  it('cancels creation and shows Polish dice', () => {
    useTablesStore.getState().replaceData({ tables: [weather({ dice: '2d6' })] });
    mount('/pl/dm/tables');
    expect(screen.getByText(/Wiersze: 2, 2k6/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nowa tabela' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('random table page', () => {
  it('reports missing and unreadable tables', () => {
    mount('/dm/tables/none');
    expect(
      screen.getByText('This table does not exist in this browser.'),
    ).toBeInTheDocument();
    cleanup();
    localStorage.setItem(TABLES_KEY, '{broken');
    useTablesStore.getState().reload();
    mount('/dm/tables/none');
    expect(
      screen.getByText('Random tables cannot be read right now.'),
    ).toBeInTheDocument();
  });

  it('rolls, copies results, and keeps history', async () => {
    useTablesStore.getState().replaceData({ tables: [weather()] });
    mount('/dm/tables/t1');
    expect(screen.getByText('Rows: 2, d4')).toBeInTheDocument();
    expect(screen.getByText('No rolls yet.')).toBeInTheDocument();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    fireEvent.click(screen.getByRole('button', { name: 'Roll d4' }));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Rain with 4 blinded bats');
    expect(screen.getByLabelText('Row 4').closest('li')).toHaveClass('border-arcane-500');
    fireEvent.click(screen.getByRole('button', { name: 'Copy results' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument(),
    );
    expect(clipboard.writeText).toHaveBeenCalledWith(
      '4: Rain with 4 {@condition blinded} bats',
    );
    clipboard.writeText.mockRejectedValue(new Error('denied'));
    fireEvent.click(screen.getByRole('button', { name: 'Copied' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copy results' })).toBeInTheDocument(),
    );
    fireEvent.change(screen.getByLabelText('Rolls'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Roll d4' }));
    expect(within(screen.getByRole('status')).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByLabelText('Row 4')!.closest('li')).not.toHaveClass(
      'border-arcane-500',
    );
    expect(tables()[0]!.history).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    expect(screen.getByText('No rolls yet.')).toBeInTheDocument();
  });

  it('edits rows and settings', async () => {
    useTablesStore.getState().replaceData({ tables: [weather({ dice: '2d6' })] });
    mount('/dm/tables/t1');
    expect(
      screen.getByText(
        'The rows cover 2-5, but 2d6 rolls 2-12. Rolls outside the rows give no result.',
      ),
    ).toBeInTheDocument();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    fireEvent.click(screen.getByRole('button', { name: 'Roll 2d6' }));
    expect(screen.getByRole('status')).toHaveTextContent('No row matches this roll.');
    vi.restoreAllMocks();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      setTimeout(() => callback(0), 0);
      return 0;
    });
    fireEvent.change(screen.getByLabelText('Row 2-4'), { target: { value: 'Clear' } });
    expect(tables()[0]!.rows[0]!.text).toBe('Clear');
    fireEvent.change(screen.getByLabelText('Weight of row 2-4'), {
      target: { value: '10' },
    });
    expect(tables()[0]!.rows[0]!.weight).toBe(10);
    expect(screen.queryByText(/The rows cover/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Move row 12 up' }));
    expect(tables()[0]!.rows[0]!.id).toBe('b');
    fireEvent.click(screen.getByRole('button', { name: 'Move row 2 down' }));
    expect(tables()[0]!.rows[0]!.id).toBe('a');
    fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
    expect(tables()[0]!.rows).toHaveLength(3);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('Row 13')),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 13' }));
    expect(tables()[0]!.rows).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Copy as text' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument(),
    );
    expect(clipboard.writeText).toHaveBeenCalledWith(
      '2-11 | Clear\n12 | Rain with [[1d4]] {@condition blinded} bats',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Paste rows' }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Add rows: 0' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Rows'), {
      target: { value: 'Fog\nHail' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add rows: 2' }));
    expect(tables()[0]!.rows).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Paste rows' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Rows'), {
      target: { value: '1-10 Snow' },
    });
    fireEvent.click(within(dialog).getByLabelText('Replace the current rows'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add rows: 1' }));
    expect(tables()[0]!.rows.map((row) => row.text)).toEqual(['Snow']);
    fireEvent.click(screen.getByRole('button', { name: 'Paste rows' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Edit table' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Sky' } });
    fireEvent.change(within(dialog).getByLabelText('Dice'), { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText('Description'), {
      target: { value: 'Above' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(tables()[0]).toMatchObject({ name: 'Sky', dice: '', description: 'Above' });
    expect(screen.getByText('Above')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit table' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 1-10' }));
    expect(screen.getByText('Add rows to roll on this table.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll d1' })).toBeDisabled();
    act(() =>
      useTablesStore.getState().replaceData({
        tables: [
          weather({
            rows: Array.from({ length: 500 }, (_, index) => ({
              id: `r${index}`,
              text: 'x',
              weight: 1,
            })),
          }),
        ],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
    expect(tables()[0]!.rows).toHaveLength(500);
  });
});

describe('saving book tables', () => {
  it('saves a rollable table to my tables', () => {
    render(
      <MemoryRouter>
        <EntryRenderer
          entries={[
            {
              type: 'table',
              caption: '{@b Trinkets}',
              colLabels: ['d100', 'Trinket'],
              rows: [
                ['01-60', 'A {@item rope|phb}', 'extra'],
                [
                  { type: 'cell', roll: { min: 61, max: 0 } },
                  { type: 'entries', entries: ['B', { type: 'list' }] },
                ],
                { type: 'row', row: ['7', { type: 'image' }] },
              ],
            },
            {
              type: 'table',
              colLabels: ['d6', 'Thing'],
              rows: [[{ type: 'cell', entry: '1-6' }, 2]],
            },
          ]}
        />
      </MemoryRouter>,
    );
    const buttons = screen.getAllByRole('button', { name: 'Save to my tables' });
    fireEvent.click(buttons[0]!);
    expect(tables()[0]).toMatchObject({ name: 'Trinkets', dice: '' });
    expect(tables()[0]!.rows.map(({ text, weight }) => [text, weight])).toEqual([
      ['A {@item rope|phb} - extra', 60],
      ['B', 40],
      ['', 1],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Save to my tables' }));
    expect(tables()[1]).toMatchObject({ name: 'Untitled table', dice: '1d6' });
    expect(tables()[1]!.rows).toEqual([
      expect.objectContaining({ text: '2', weight: 6 }),
    ]);
    expect(
      screen.getAllByRole('link', { name: 'Saved. Open in Random Tables' }),
    ).toHaveLength(2);
  });

  it('disables saving while tables are unreadable', () => {
    useTablesStore.setState({ blocked: true });
    render(
      <MemoryRouter>
        <EntryRenderer
          entries={[{ type: 'table', colLabels: ['d4', 'X'], rows: [['1', 'a']] }]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Save to my tables' })).toBeDisabled();
  });
});

describe('random tables data notice', () => {
  it('offers recovery', async () => {
    useTablesStore.setState({ saved: false });
    render(
      <MemoryRouter>
        <TablesDataNotice />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Download random tables backup' }),
    );
    expect(mocks.download).toHaveBeenCalledWith(
      expect.any(String),
      'fumble-random-tables-backup.json',
    );
    mocks.download.mockImplementation(() => {
      throw new Error('blocked');
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'Download random tables backup' }),
    );
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    mocks.download.mockReset();
    fireEvent.click(screen.getByRole('button', { name: 'Retry saving' }));
    cleanup();
    localStorage.setItem(TABLES_KEY, '{broken');
    useTablesStore.getState().reload();
    render(
      <MemoryRouter>
        <TablesDataNotice />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Download original stored contents' }),
    );
    expect(mocks.download).toHaveBeenLastCalledWith(
      '{broken',
      'fumble-random-tables-original.json',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored random tables' }));
    await confirm(false);
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored random tables' }));
    await confirm(true);
    expect(useTablesStore.getState().blocked).toBe(false);
  });
});
