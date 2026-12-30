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
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { BastionDataNotice } from './BastionDataNotice';
import { BastionListPage } from './BastionListPage';
import { BastionPage } from './BastionPage';
import { loadBastionCatalog } from './data';
import {
  BASTIONS_KEY,
  createBastion,
  type Bastion,
  type BastionEventRecord,
  type BastionFacility,
} from './model';
import { useBastionStore } from './store';

const mocks = vi.hoisted(() => ({ download: vi.fn(), fail: false }));

vi.mock('@/features/storage/downloadFile', () => ({
  downloadTextFile: (...args: unknown[]) => mocks.download(...args),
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

function Location() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
}

function mount(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/bastions" element={<BastionListPage />} />
        <Route path="/bastions/:id" element={<BastionPage />} />
        <Route path="/pl/bastions/:id" element={<BastionPage />} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const facility = (
  id: string,
  facilityId: string,
  kind: BastionFacility['kind'] = 'special',
  extra: Partial<BastionFacility> = {},
): BastionFacility => ({ id, facilityId, kind, space: 'roomy', notes: '', ...extra });

function keep(overrides: Partial<Bastion> = {}): Bastion {
  return {
    ...createBastion({ name: 'Keep', characterId: '', level: 5 }, 'b1', 1),
    ...overrides,
  };
}

function seed(bastion: Bastion) {
  useBastionStore.getState().replaceData({ bastions: [bastion] });
}

function bastionState() {
  return useBastionStore.getState().data.bastions[0]!;
}

async function confirm(answer: boolean) {
  await act(async () => useDialogStore.getState().respond(answer));
}

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  mocks.fail = false;
  mocks.download.mockReset();
  loadBastionCatalog.clear();
  useBastionStore.getState().reload();
  useCharacterStore.setState({ characters: {}, order: [] });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('bastion list', () => {
  it('creates a bastion for a character and opens it', async () => {
    const hero = { ...createCharacter('Mira'), level: 9 };
    const novice = { ...createCharacter('Tor'), level: 2 };
    useCharacterStore.setState({
      characters: { [hero.id]: hero, [novice.id]: novice },
      order: ['missing', hero.id, novice.id],
    });
    mount('/bastions');
    expect(
      screen.getByText('No bastions yet. A character gains a bastion at level 5.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New bastion' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: ' Hold ' },
    });
    fireEvent.change(within(dialog).getByLabelText('Owner'), {
      target: { value: novice.id },
    });
    expect(within(dialog).getByLabelText('Character level')).toHaveValue('5');
    fireEvent.change(within(dialog).getByLabelText('Owner'), {
      target: { value: hero.id },
    });
    expect(within(dialog).getByLabelText('Character level')).toHaveValue('9');
    expect(
      within(dialog).getByText('Characters gain a bastion at level 5.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Character level'), {
      target: { value: '7' },
    });
    expect(within(dialog).getByText('The owner is level 9.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create bastion' }));
    expect(bastionState()).toMatchObject({
      name: 'Hold',
      characterId: hero.id,
      level: 7,
    });
    expect(bastionState().facilities.map((item) => item.facilityId)).toEqual([
      'bedroom',
      'courtyard',
    ]);
    expect(screen.getByTestId('location')).toHaveTextContent(
      `/bastions/${bastionState().id}`,
    );
  });

  it('lists, deletes, and restores bastions', async () => {
    const hero = { ...createCharacter('Mira'), level: 9 };
    useCharacterStore.setState({ characters: { [hero.id]: hero }, order: [hero.id] });
    useBastionStore.getState().replaceData({
      bastions: [
        keep({ characterId: hero.id, facilities: [facility('f1', 'smithy')] }),
        keep({ id: 'b2', name: '' }),
      ],
    });
    mount('/bastions');
    expect(screen.getByText('Mira, level 5')).toBeInTheDocument();
    expect(screen.getByText('Level 5')).toBeInTheDocument();
    expect(screen.getAllByText(/Special facilities: 1 of 2, turn 1/)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Unnamed bastion' }));
    await confirm(false);
    expect(useBastionStore.getState().data.bastions).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Keep' }));
    await confirm(true);
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Keep.');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Bastion restored.');
    expect(useBastionStore.getState().data.bastions).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Unnamed bastion' }));
    await confirm(true);
    act(() => {
      useBastionStore
        .getState()
        .replaceData({ bastions: [keep(), keep({ id: 'b2', name: '' })] });
      useBastionStore.setState({ deleted: { bastion: keep({ id: 'b2' }), index: 1 } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Unnamed bastion.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Keep' }));
    await confirm(true);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute('data-bastion-open', 'b1'),
    );
    fireEvent.click(screen.getByRole('link', { name: /^Keep/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/bastions/b1');
  });

  it('stays on the list when the limit is reached', () => {
    useBastionStore.getState().replaceData({
      bastions: Array.from({ length: 50 }, (_, index) => keep({ id: `b${index}` })),
    });
    mount('/bastions');
    fireEvent.click(screen.getByRole('button', { name: 'New bastion' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create bastion' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/bastions$/);
  });

  it('cancels creation', () => {
    mount('/bastions');
    fireEvent.click(screen.getByRole('button', { name: 'New bastion' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => useBastionStore.setState({ blocked: true }));
    fireEvent.click(screen.getByRole('button', { name: 'New bastion' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('bastion page', () => {
  it('reports missing and unreadable bastions', () => {
    mount('/bastions/none');
    expect(
      screen.getByText('This bastion does not exist in this browser.'),
    ).toBeInTheDocument();
    cleanup();
    localStorage.setItem(BASTIONS_KEY, '{broken');
    useBastionStore.getState().reload();
    mount('/bastions/none');
    expect(screen.getByText('Bastions cannot be read right now.')).toBeInTheDocument();
  });

  it('shows a load error and retries', async () => {
    seed(keep());
    mocks.fail = true;
    mount('/bastions/b1');
    expect(await screen.findByText('Could not load the tables.')).toBeInTheDocument();
    mocks.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Bastion turn 1' }),
    ).toBeInTheDocument();
  });

  it('edits the bastion, defenders, walls, and notes', async () => {
    const hero = { ...createCharacter('Mira'), level: 9 };
    useCharacterStore.setState({ characters: { [hero.id]: hero }, order: [hero.id] });
    seed(keep({ characterId: hero.id }));
    mount('/bastions/b1');
    await screen.findByRole('heading', { name: 'Bastion turn 1' });
    expect(screen.getByText(/Mira, level 5/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove a defender' }));
    expect(screen.getByRole('button', { name: 'Remove a defender' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Add a defender' }));
    expect(bastionState().defenders).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Remove a defender' }));
    expect(bastionState().defenders).toBe(0);
    useBastionStore.getState().update('b1', { defenders: 999 });
    expect(await screen.findByRole('button', { name: 'Add a defender' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Fully enclosed'));
    expect(bastionState().walls).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Bastion notes' }), {
      target: { value: 'Moat' },
    });
    expect(bastionState().notes).toBe('Moat');

    fireEvent.click(screen.getByRole('button', { name: 'Edit bastion' }));
    let dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Unnamed bastion',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit bastion' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Owner'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(bastionState().characterId).toBe(hero.id);
  });

  it('adds, changes, and removes facilities', async () => {
    seed(
      keep({
        facilities: [
          facility('bed', 'bedroom', 'basic', { space: 'cramped' }),
          facility('vast', 'storage', 'basic', { space: 'vast' }),
          facility('ghost', 'missing', 'basic'),
        ],
      }),
    );
    mount('/bastions/b1');
    await screen.findByRole('heading', { name: 'Bastion turn 1' });
    expect(
      screen.getByText('Add special facilities to issue orders.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add special facility' }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Add' })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(within(dialog).getByText('No facilities match.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear search' }));
    expect(within(dialog).getByRole('searchbox')).toHaveValue('');
    fireEvent.submit(dialog.querySelector('form')!);
    fireEvent.change(within(dialog).getByRole('searchbox'), {
      target: { value: 'garden' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Garden/ }));
    fireEvent.change(within(dialog).getByLabelText('Space'), {
      target: { value: 'vast' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(bastionState().facilities[3]).toMatchObject({
      facilityId: 'garden',
      space: 'vast',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Add special facility' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('searchbox'), {
      target: { value: 'garden' },
    });
    expect(within(dialog).getByRole('button', { name: /already built/ })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('searchbox'), {
      target: { value: 'smithy' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Smithy/ }));
    expect(within(dialog).queryByLabelText('Space')).toBeNull();
    fireEvent.submit(dialog.querySelector('form')!);
    expect(screen.getByRole('button', { name: 'Add special facility' })).toBeDisabled();
    expect(screen.getAllByText(/Hirelings: 2/, { selector: 'p' })).toHaveLength(2);

    const garden = screen.getByRole('link', { name: 'Garden' }).closest('li')!;
    fireEvent.change(within(garden).getByLabelText('Space'), {
      target: { value: 'roomy' },
    });
    expect(bastionState().facilities[3]!.space).toBe('roomy');
    fireEvent.change(within(garden).getByRole('textbox', { name: 'Notes' }), {
      target: { value: 'Herbs' },
    });
    expect(bastionState().facilities[3]!.notes).toBe('Herbs');
    fireEvent.click(within(garden).getByRole('button', { name: 'Remove Garden' }));
    await confirm(false);
    fireEvent.click(within(garden).getByRole('button', { name: 'Remove Garden' }));
    await confirm(true);
    expect(bastionState().facilities.map((item) => item.facilityId)).not.toContain(
      'garden',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Add basic facility' }));
    dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Building it costs 500 GP and takes 20 days.'),
    ).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText('Facility'), {
      target: { value: 'kitchen' },
    });
    fireEvent.change(within(dialog).getByLabelText('Space'), {
      target: { value: 'vast' },
    });
    expect(
      within(dialog).getByText('Building it costs 3000 GP and takes 125 days.'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(bastionState().facilities.at(-1)).toMatchObject({
      facilityId: 'kitchen',
      space: 'vast',
      kind: 'basic',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add basic facility' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add special facility' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    const bedroom = screen.getByText('Bedroom').closest('li')!;
    fireEvent.click(within(bedroom).getByRole('button', { name: 'Enlarge' }));
    expect(useDialogStore.getState().request?.message).toContain(
      '500 GP and takes 25 days',
    );
    await confirm(false);
    fireEvent.click(within(bedroom).getByRole('button', { name: 'Enlarge' }));
    await confirm(true);
    expect(bastionState().facilities[0]!.space).toBe('roomy');
    expect(
      within(screen.getByText('Storage').closest('li')!).queryByRole('button', {
        name: 'Enlarge',
      }),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Unknown facility' }));
    expect(bastionState().facilities.some((item) => item.id === 'ghost')).toBe(false);

    act(() =>
      useBastionStore.getState().replaceData({
        bastions: [
          keep({
            facilities: [
              facility('a', 'smithy'),
              facility('b', 'garden'),
              facility('c', 'library'),
              facility('d', 'nowhere'),
              facility('e', 'war-room', 'special', { space: 'vast' }),
            ],
          }),
        ],
      }),
    );
    expect(
      await screen.findByText(
        'The bastion has 3 special facilities more than its level allows. Remove one or raise the level.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Unknown facility').length).toBeGreaterThan(0);
    expect(screen.getByText(/Hirelings: 2 or more/)).toBeInTheDocument();
  });

  it('issues orders and ends turns', async () => {
    seed(
      keep({
        facilities: [
          facility('s', 'smithy'),
          facility('g', 'garden'),
          facility('x', 'missing'),
          facility('c', 'library', 'special', { closedUntil: 1 }),
        ],
      }),
    );
    mount('/bastions/b1');
    await screen.findByRole('heading', { name: 'Bastion turn 1' });
    expect(
      screen.getByText('Shut down this turn', { selector: 'span.badge' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Library/)).toBeDisabled();
    expect(screen.getByLabelText('Unknown facility')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Smithy'), { target: { value: 'craft' } });
    const garden = screen.getByLabelText('Garden') as HTMLSelectElement;
    fireEvent.change(garden, { target: { value: garden.options[1]!.value } });
    expect(screen.getByText('Orders issued: 2')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Smithy'), { target: { value: '' } });
    expect(screen.getByText('Orders issued: 1')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Smithy'), { target: { value: 'craft' } });
    fireEvent.click(screen.getByRole('button', { name: 'End bastion turn' }));
    expect(screen.getByRole('heading', { name: 'Bastion turn 2' })).toBeInTheDocument();
    expect(screen.getByText('Smithy: Craft')).toBeInTheDocument();
    expect(screen.getByText(`Garden: ${garden.options[1]!.text}`)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Maintain order for the whole bastion'));
    expect(screen.getByText('A bastion event will be rolled.')).toBeInTheDocument();
    expect(screen.getByLabelText('Smithy')).toBeDisabled();
    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    fireEvent.click(screen.getByRole('button', { name: 'End bastion turn' }));
    expect(screen.getByText('Maintain order')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /All Is Well/ })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Maintain order for the whole bastion'));
    fireEvent.click(screen.getByRole('button', { name: 'End bastion turn' }));
    expect(screen.getByText('No orders issued.')).toBeInTheDocument();
  });

  it('adds the recruits of a barrack to the defenders', async () => {
    seed(keep({ defenders: 2, facilities: [facility('b', 'barrack')] }));
    mount('/bastions/b1');
    await screen.findByRole('heading', { name: 'Bastion turn 1' });
    const order = screen.getByLabelText('Barrack') as HTMLSelectElement;
    expect(screen.queryByLabelText('New defenders (Barrack)')).toBeNull();
    fireEvent.change(order, { target: { value: order.options[1]!.value } });
    const recruits = screen.getByLabelText('New defenders (Barrack)');
    expect(recruits).toHaveValue('4');
    fireEvent.change(recruits, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'End bastion turn' }));
    expect(bastionState().defenders).toBe(5);
  });

  it('shows the results of each bastion event', async () => {
    const event = (value: BastionEventRecord) => value;
    seed(
      keep({
        defenders: 2,
        facilities: [facility('s', 'smithy'), facility('odd', 'nowhere')],
        turns: [
          {
            number: 3,
            maintain: true,
            orders: [],
            events: [
              event({ key: 'extraordinary-opportunity', roll: 60, resolved: false }),
              event({ key: 'request-for-aid', roll: 93, gold: 400, resolved: false }),
            ],
          },
          {
            number: 2,
            maintain: true,
            orders: [],
            events: [
              event({ key: 'attack', roll: 52, dice: [1, 2, 3, 4, 5, 6], lost: 1 }),
              event({ key: 'attack', roll: 53, lost: 0, facility: 's' }),
              event({ key: 'attack', roll: 54, lost: 0 }),
              event({ key: 'lost-hirelings', roll: 78, facility: 'gone' }),
              event({ key: 'lost-hirelings', roll: 78 }),
              event({ key: 'lost-hirelings', roll: 79, facility: 'odd' }),
              event({ key: 'refugees', roll: 85, count: 5, gold: 300 }),
              event({ key: 'guest', roll: 74, detail: 3, gained: 1 }),
              event({ key: 'criminal-hireling', roll: 57, gold: 200 }),
              event({ key: 'treasure', roll: 99, detail: 50 }),
              event({ key: 'mystery', roll: 1 }),
              event({ key: 'all-is-well', roll: 2, detail: 99 }),
            ],
          },
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [
              event({
                key: 'extraordinary-opportunity',
                roll: 61,
                accepted: true,
                resolved: true,
                gold: 500,
              }),
              event({
                key: 'extraordinary-opportunity',
                roll: 62,
                accepted: false,
                resolved: true,
              }),
              event({
                key: 'request-for-aid',
                roll: 94,
                gold: 400,
                sent: 2,
                dice: [6, 5],
                resolved: true,
              }),
              event({
                key: 'request-for-aid',
                roll: 95,
                gold: 400,
                sent: 1,
                dice: [2],
                lost: 1,
                resolved: true,
              }),
              event({
                key: 'request-for-aid',
                roll: 96,
                gold: 400,
                sent: 0,
                resolved: true,
              }),
            ],
          },
        ],
      }),
    );
    mount('/bastions/b1');
    await screen.findByRole('heading', { name: 'Bastion turn 4' });
    expect(screen.getByText('Dice: 1, 2, 3, 4, 5, 6')).toBeInTheDocument();
    expect(screen.getByText('Bastion Defenders lost: 1')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The bastion has no defenders, so Smithy is damaged and shut down for the next turn.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'The bastion has no defenders and no special facilities to damage.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        'Removed facility loses its hirelings and is shut down for the next turn.',
      ),
    ).toHaveLength(2);
    expect(
      screen.getByText('The bastion has no special facilities.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Refugees: 5')).toBeInTheDocument();
    expect(screen.getAllByText('Payment: 300 GP')).toHaveLength(1);
    expect(screen.getByText('Bastion Defenders gained: 1')).toBeInTheDocument();
    expect(screen.getByText(/mercenary/, { selector: 'li' })).toBeInTheDocument();
    expect(screen.getByText('Bribe to keep the hireling: 200 GP')).toBeInTheDocument();
    expect(screen.getByText(/250 GP/, { selector: 'li' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^mystery/ })).toBeInTheDocument();
    expect(
      screen.getByText('You paid 500 GP. The new event is below.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Declined.')).toHaveLength(2);
    expect(
      screen.getByText('Sent 2, dice 6, 5, total 11: the problem is solved.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Reward: 400 GP')).toBeInTheDocument();
    expect(screen.getByText(/one defender dies/)).toBeInTheDocument();
    expect(screen.getByText('Reward: 200 GP')).toBeInTheDocument();
    expect(
      screen.getByText('Reward if the problem is solved: 400 GP'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByText('Event rules')[0]!);

    vi.spyOn(Math, 'random').mockReturnValue(0.05);
    fireEvent.click(screen.getByRole('button', { name: 'Pay 500 GP and roll again' }));
    expect(bastionState().turns[0]!.events[1]!.key).toBe('all-is-well');
    vi.mocked(Math.random).mockReturnValue(0.99);
    fireEvent.change(screen.getByLabelText('Defenders to send'), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send and roll' }));
    expect(bastionState().turns[0]!.events[2]).toMatchObject({
      sent: 1,
      dice: [6],
      lost: 1,
    });
    expect(bastionState().defenders).toBe(1);
  });

  it('lets the owner decline events without defenders', async () => {
    seed(
      keep({
        turns: [
          {
            number: 1,
            maintain: true,
            orders: [],
            events: [
              { key: 'extraordinary-opportunity', roll: 60, resolved: false },
              { key: 'request-for-aid', roll: 93, gold: 400, resolved: false },
            ],
          },
        ],
      }),
    );
    mount('/pl/bastions/b1');
    await screen.findByRole('heading', { name: 'Tura bastionu 2' });
    expect(screen.queryByLabelText('Wysłani obrońcy')).toBeNull();
    const buttons = screen.getAllByRole('button', { name: 'Odmów' });
    fireEvent.click(buttons[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Odmów' }));
    expect(bastionState().turns[0]!.events.every((item) => item.resolved)).toBe(true);
    expect(screen.getAllByText('Odmówiono.')).toHaveLength(2);
  });
});

describe('bastion data notice', () => {
  it('offers recovery for unsaved and unreadable data', async () => {
    useBastionStore.setState({ saved: false });
    render(
      <MemoryRouter>
        <BastionDataNotice />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Download bastion backup' }));
    expect(mocks.download).toHaveBeenCalledWith(
      expect.stringContaining('fumble-bastions'),
      'fumble-bastions-backup.json',
    );
    mocks.download.mockImplementation(() => {
      throw new Error('blocked');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download bastion backup' }));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    mocks.download.mockReset();
    fireEvent.click(screen.getByRole('button', { name: 'Retry saving' }));
    cleanup();
    localStorage.setItem(BASTIONS_KEY, '{broken');
    useBastionStore.getState().reload();
    render(
      <MemoryRouter>
        <BastionDataNotice />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Download original stored contents' }),
    );
    expect(mocks.download).toHaveBeenLastCalledWith(
      '{broken',
      'fumble-bastions-original.json',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored bastions' }));
    await confirm(false);
    expect(useBastionStore.getState().blocked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored bastions' }));
    await confirm(true);
    expect(useBastionStore.getState().blocked).toBe(false);
  });
});
