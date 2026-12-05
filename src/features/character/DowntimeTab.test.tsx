import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultCalendar } from '@/features/calendar/model';
import { useCalendarStore } from '@/features/calendar/store';
import { DowntimeTab } from './DowntimeTab';
import { createCharacter, type Character, type DowntimeProject } from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';

const load = vi.hoisted(() => ({ fail: false }));

vi.mock('@/features/compendium/categories', () => ({
  getCategory: () => ({ load: async () => [] }),
}));

vi.mock('@/data/compendium/overlay', () => ({
  loadLocalizedItems: async () => {
    if (load.fail) throw new Error('offline');
    return [
      {
        id: 'plate',
        name: 'Plate Armor',
        source: 'XPHB',
        type: 'Heavy Armor',
        rarity: '',
        attunement: '',
        weight: '65 lb.',
        value: '1500 gp',
        damage: '',
        ac: '18',
        properties: '',
        range: '',
        entries: [],
      },
    ];
  },
}));

const project = (changes: Partial<DowntimeProject> = {}): DowntimeProject => ({
  id: 'p',
  name: 'Plate Armor',
  notes: '',
  kind: 'item',
  days: 3,
  done: 0,
  cost: 750,
  itemId: 'plate',
  ...changes,
});

function mount(downtime: DowntimeProject[] = []) {
  const character: Character = { ...createCharacter('Vex'), downtime };
  render(<SheetHarness initial={character} component={DowntimeTab} />);
}

beforeEach(() => {
  load.fail = false;
  useCalendarStore.setState(defaultCalendar());
});

describe('downtime projects', () => {
  it('adds, edits and removes projects with undo', async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getByText('No downtime projects yet.')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Crafting calculator' })).toHaveAttribute(
      'href',
      '/crafting/',
    );
    await user.click(screen.getByRole('button', { name: 'Add a project' }));
    expect(currentCharacter().downtime).toEqual([
      expect.objectContaining({ kind: 'other', days: 1, done: 0, cost: 0 }),
    ]);
    await user.type(screen.getByRole('textbox', { name: 'Project name' }), 'Training');
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind' }), {
      target: { value: 'magic' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind' }), {
      target: { value: 'nope' },
    });
    const days = screen.getByRole('textbox', { name: 'Days needed' });
    await user.clear(days);
    await user.type(days, '10');
    const cost = screen.getByRole('textbox', { name: 'Cost in GP' });
    await user.clear(cost);
    await user.type(cost, '25');
    await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'With Mira');
    expect(currentCharacter().downtime[0]).toMatchObject({
      name: 'Training',
      kind: 'other',
      days: 10,
      cost: 25,
      notes: 'With Mira',
    });
    await user.click(screen.getByRole('button', { name: 'Remove Training' }));
    expect(currentCharacter().downtime).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(currentCharacter().downtime).toHaveLength(1);
  });

  it('spends days, advances the calendar and delivers the item', async () => {
    const user = userEvent.setup();
    mount([project()]);
    expect(screen.getByText('Days spent: 0 of 3')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Spend days' }));
    expect(screen.getByText('Plate Armor: 1 days spent.')).toBeVisible();
    expect(useCalendarStore.getState().day).toBe(defaultCalendar().day);
    await user.click(
      screen.getByRole('checkbox', {
        name: 'Also advance the campaign calendar when spending days',
      }),
    );
    const spendButton = screen.getByRole('button', {
      name: 'Spend days and advance the calendar',
    });
    await user.click(spendButton);
    expect(useCalendarStore.getState().events).toEqual([]);
    const spend = screen.getByRole('textbox', { name: 'Days to spend' });
    await user.clear(spend);
    await user.type(spend, '5');
    await user.click(spendButton);
    expect(screen.getByText('Plate Armor is finished.')).toBeVisible();
    expect(screen.getByText('Finished: 3 of 3 days')).toBeVisible();
    const calendar = useCalendarStore.getState();
    expect(calendar.day).toBe(defaultCalendar().day + 2);
    expect(calendar.events).toEqual([
      expect.objectContaining({ title: 'Finished: Plate Armor', day: calendar.day }),
    ]);
    expect(
      screen.getByRole('progressbar', { name: 'Progress of Plate Armor' }),
    ).toHaveAttribute('value', '3');
    await user.click(screen.getByRole('button', { name: 'Add to inventory' }));
    expect(await screen.findByText('Added Plate Armor to the inventory.')).toBeVisible();
    expect(currentCharacter().inventory).toEqual([
      expect.objectContaining({
        name: 'Plate Armor',
        itemId: 'plate',
        armorType: 'heavy',
      }),
    ]);
    expect(currentCharacter().downtime[0]!.added).toBe(true);
    expect(screen.queryByRole('button', { name: 'Add to inventory' })).toBeNull();
  });

  it('adds a plain item when the Compendium entry is missing or cannot load', async () => {
    const user = userEvent.setup();
    mount([
      project({ id: 'a', name: ' ', done: 3, itemId: 'gone' }),
      (({ itemId: _itemId, ...rest }) => rest)(
        project({ id: 'b', name: 'Rope', done: 3 }),
      ),
      project({ id: 'c', name: 'Armor', done: 3 }),
    ]);
    fireEvent.change(screen.getAllByRole('textbox', { name: 'Notes' })[1]!, {
      target: { value: 'Hemp' },
    });
    expect(currentCharacter().downtime.map((entry) => entry.notes)).toEqual([
      '',
      'Hemp',
      '',
    ]);
    const buttons = screen.getAllByRole('button', { name: 'Add to inventory' });
    await user.click(buttons[0]!);
    expect(
      await screen.findByText('Added Unnamed entry to the inventory.'),
    ).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: 'Add to inventory' })[0]!);
    expect(await screen.findByText('Added Rope to the inventory.')).toBeVisible();
    load.fail = true;
    await user.click(screen.getByRole('button', { name: 'Add to inventory' }));
    expect(await screen.findByText('Added Armor to the inventory.')).toBeVisible();
    expect(currentCharacter().inventory.map((item) => [item.name, item.itemId])).toEqual([
      ['Unnamed entry', undefined],
      ['Rope', undefined],
      ['Armor', undefined],
    ]);
  });

  it('names an unnamed project in status messages', async () => {
    const user = userEvent.setup();
    mount([project({ name: '' })]);
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Spend days' }));
    });
    expect(screen.getByText('Unnamed entry: 1 days spent.')).toBeVisible();
  });
});
