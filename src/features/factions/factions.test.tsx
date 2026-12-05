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
import { CALENDAR_KEY } from '@/features/calendar/model';
import { useCalendarStore } from '@/features/calendar/store';
import { emptyNpcs } from '@/features/npcs/model';
import { useNpcsStore } from '@/features/npcs/store';
import { useDialogStore } from '@/features/ui/confirmStore';
import { FactionsPage } from './FactionsPage';
import {
  CLOCK_LIMIT,
  createFaction,
  emptyFactions,
  FACTION_LIMIT,
  MEMBER_LIMIT,
  RANK_LIMIT,
} from './model';
import { useFactionsStore } from './store';

function Where() {
  const location = useLocation();
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>;
}

function mount(path = '/factions') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/factions" element={<FactionsPage />} />
        <Route path="/pl/factions" element={<FactionsPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const panel = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!;
const click = (name: string | RegExp, scope: HTMLElement = document.body) =>
  fireEvent.click(within(scope).getByRole('button', { name }));
const change = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });
const state = () => useFactionsStore.getState();
const active = () => state().factions.find((item) => item.id === state().activeId)!;

beforeEach(() => {
  localStorage.clear();
  useFactionsStore.setState(emptyFactions());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('faction tracker', () => {
  it('starts empty and creates factions', () => {
    mount();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Faction Tracker' }),
    ).toBeVisible();
    expect(screen.getByText(/No factions yet/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Faction turn' })).toBeDisabled();
    fireEvent.click(screen.getAllByRole('button', { name: 'New faction' })[1]!);
    expect(screen.getByRole('heading', { level: 2, name: 'Faction 1' })).toBeVisible();
    click('New faction');
    expect(state().factions.map((item) => item.color)).toEqual(['arcane', 'ember']);
    expect(screen.getByRole('button', { name: /^Faction 2/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Share' })).toBeVisible();
  });

  it('lists and adds the NPCs of a faction', () => {
    useNpcsStore.setState(emptyNpcs());
    const id = state().create('Harpers', 'arcane')!;
    useNpcsStore.getState().add({ name: 'Remallia', role: 'Leader', factionId: id });
    useNpcsStore.getState().add({ factionId: id });
    useNpcsStore.getState().add({ name: 'Outsider' });
    mount();
    const npcs = panel('NPCs');
    expect(within(npcs).getByRole('link', { name: 'Remallia' })).toHaveAttribute(
      'href',
      expect.stringContaining('/npcs/?npc='),
    );
    expect(within(npcs).getByText('Leader')).toBeVisible();
    expect(within(npcs).getByRole('link', { name: 'Unnamed NPC' })).toBeVisible();
    expect(within(npcs).queryByText('Outsider')).not.toBeInTheDocument();
    click('New NPC', npcs);
    const added = useNpcsStore.getState().npcs.at(-1)!;
    expect(added.factionId).toBe(id);
    expect(screen.getByTestId('where')).toHaveTextContent(`/npcs/?npc=${added.id}`);
    cleanup();
    useNpcsStore.setState({ npcs: [], activeId: null });
    mount();
    expect(within(panel('NPCs')).getByText('No NPCs in this faction yet.')).toBeVisible();
    act(() =>
      useNpcsStore.setState({
        npcs: Array.from({ length: 500 }, (_, index) => ({
          ...useNpcsStore.getState().npcs[0]!,
          ...added,
          id: `n${index}`,
          factionId: '',
        })),
      }),
    );
    click('New NPC', panel('NPCs'));
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
  });

  it('edits details, members, and relations', () => {
    state().create('Harpers', 'arcane');
    mount();
    expect(within(panel('Relations')).getByText(/Add another faction/)).toBeVisible();
    const details = panel('Details');
    change(within(details).getByLabelText('Name'), 'Zhentarim');
    change(within(details).getByLabelText('Color'), 'rose');
    change(within(details).getByLabelText('Leader'), 'Manshoon');
    change(within(details).getByLabelText('Headquarters'), 'Darkhold');
    change(within(details).getByLabelText('Goals'), 'Control trade');
    change(within(details).getByLabelText('Description'), 'Black Network');
    expect(active()).toMatchObject({
      name: 'Zhentarim',
      color: 'rose',
      leader: 'Manshoon',
      base: 'Darkhold',
      goal: 'Control trade',
      description: 'Black Network',
    });

    const members = panel('Members');
    expect(within(members).getByText('No members yet.')).toBeVisible();
    click('Add member', members);
    const member = within(members).getByRole('group', { name: 'Member 1' });
    change(within(member).getByLabelText('Name'), 'Davra');
    const named = within(members).getByRole('group', { name: 'Davra' });
    change(within(named).getByLabelText('Role'), 'Spy');
    change(within(named).getByLabelText('Notes'), 'Owes a favor');
    expect(active().members[0]).toMatchObject({
      name: 'Davra',
      role: 'Spy',
      note: 'Owes a favor',
    });
    click('Add member', members);
    change(
      within(within(members).getByRole('group', { name: 'Member 2' })).getByLabelText(
        'Name',
      ),
      'Ilvara',
    );
    click('Remove Davra', members);
    expect(active().members).toHaveLength(1);

    click('New faction');
    click(/^Zhentarim/);
    change(within(panel('Relations')).getByLabelText('Faction 2'), 'war');
    expect(state().relations).toHaveLength(1);
  });

  it('tracks standing, renown, and ranks with history', () => {
    localStorage.setItem(CALENDAR_KEY, '{}');
    useCalendarStore.getState().reset();
    state().create('Harpers', 'arcane');
    mount();
    const standing = panel('Standing and renown');
    change(within(standing).getByLabelText('Reason for the change'), 'Saved an agent');
    click('Better', standing);
    click('Better', standing);
    expect(within(standing).getByText('+2, Friendly')).toBeVisible();
    click('Worse', standing);
    expect(within(standing).getByRole('button', { name: '-1' })).toBeDisabled();
    click('+5', standing);
    click('+1', standing);
    click('-1', standing);
    expect(active().renown).toBe(5);
    const history = panel('History');
    expect(
      within(history).getByText('Standing is now +1, Neutral: Saved an agent'),
    ).toBeVisible();
    expect(within(history).getByText('Standing is now +2, Friendly')).toBeVisible();
    expect(within(history).getByText('Standing is now +1, Neutral')).toBeVisible();
    expect(within(history).getAllByText('1 Hammer 1492 DR · Standing')).toHaveLength(3);

    fireEvent.click(within(standing).getByText('Ranks (0)'));
    click('Add rank', standing);
    click('Add rank', standing);
    change(within(standing).getByLabelText('Name of rank 1'), 'Watcher');
    change(within(standing).getByLabelText('Renown for rank 1'), '3');
    expect(within(standing).getByText('Watcher')).toBeVisible();
    expect(within(standing).getByText('Next rank: Rank 2 at 20')).toBeVisible();
    click('Remove rank 2', standing);
    expect(active().ranks).toHaveLength(1);
    for (let index = 1; index < RANK_LIMIT; index += 1) click('Add rank', standing);
    expect(within(standing).getByRole('button', { name: 'Add rank' })).toBeDisabled();

    act(() =>
      state().edit(active().id, (item) => ({ ...item, standing: 10, renown: 999 })),
    );
    expect(within(standing).getByRole('button', { name: 'Better' })).toBeDisabled();
    expect(within(standing).getByRole('button', { name: '+5' })).toBeDisabled();
    act(() =>
      state().edit(active().id, (item) => ({ ...item, standing: -10, renown: 997 })),
    );
    expect(within(standing).getByText('-10, Hostile')).toBeVisible();
    expect(within(standing).getByRole('button', { name: 'Worse' })).toBeDisabled();
    click('+5', standing);
    expect(active().renown).toBe(999);
  });

  it('records the reason with a change', () => {
    state().create('Harpers', 'arcane');
    mount();
    const standing = panel('Standing and renown');
    change(within(standing).getByLabelText('Reason for the change'), 'Paid a debt');
    click('+1', standing);
    expect(
      within(panel('History')).getByText('Renown +1, now 1: Paid a debt'),
    ).toBeVisible();
    expect(within(standing).getByLabelText('Reason for the change')).toHaveValue('');
    change(within(standing).getByLabelText('Reason for the change'), 'Betrayal');
    click('Worse', standing);
    expect(
      within(panel('History')).getByText('Standing is now -1, Neutral: Betrayal'),
    ).toBeVisible();
    expect(within(panel('History')).getAllByText('Renown')).toHaveLength(1);
  });

  it('manages goal clocks', () => {
    state().create('Harpers', 'arcane');
    mount();
    const clocks = panel('Goal clocks');
    click('Add clock', clocks);
    const clock = within(clocks).getByRole('group', { name: 'Clock 1' });
    change(within(clock).getByLabelText('Goal'), 'Expose the cult');
    const named = within(clocks).getByRole('group', { name: 'Expose the cult' });
    change(within(named).getByLabelText('Segments'), '4');
    expect(
      within(named).getByRole('button', {
        name: 'Remove a segment from Expose the cult',
      }),
    ).toBeDisabled();
    for (let index = 0; index < 4; index += 1)
      click('Fill a segment of Expose the cult', named);
    expect(
      within(named).getByRole('img', { name: 'Expose the cult: 4 of 4' }),
    ).toBeVisible();
    expect(
      within(named).getByRole('button', { name: 'Fill a segment of Expose the cult' }),
    ).toBeDisabled();
    expect(
      within(panel('History')).getByText('Clock completed: Expose the cult'),
    ).toBeVisible();
    click('Remove a segment from Expose the cult', named);
    change(within(named).getByLabelText('Segments'), '12');
    change(within(named).getByLabelText('Segments'), '4');
    click('Fill a segment of Expose the cult', named);
    expect(within(panel('History')).getAllByText(/Clock completed/)).toHaveLength(2);
    change(within(named).getByLabelText('Segments'), '6');
    change(within(named).getByLabelText('Segments'), '4');
    expect(within(panel('History')).getAllByText(/Clock completed/)).toHaveLength(3);
    expect(screen.getAllByRole('img', { name: 'Expose the cult: 4 of 4' })).toHaveLength(
      2,
    );
    change(within(named).getByLabelText('Goal'), 'Expose the cult!');
    change(
      within(
        within(clocks).getByRole('group', { name: 'Expose the cult!' }),
      ).getByLabelText('Goal'),
      'Expose the cult',
    );
    expect(within(panel('History')).getAllByText(/Clock completed/)).toHaveLength(3);
    click('Add clock', clocks);
    change(
      within(within(clocks).getByRole('group', { name: 'Clock 2' })).getByLabelText(
        'Goal',
      ),
      'Second',
    );
    click('Remove Expose the cult', clocks);
    expect(active().clocks).toHaveLength(1);
    act(() =>
      state().edit(active().id, (item) => ({
        ...item,
        clocks: [{ id: 'z', name: '', segments: 4, filled: 3 }],
      })),
    );
    click('Fill a segment of Clock 1', clocks);
    expect(
      within(panel('History')).getByText('Clock completed: Untitled clock'),
    ).toBeVisible();
    for (let index = 1; index < CLOCK_LIMIT; index += 1) click('Add clock', clocks);
    expect(within(clocks).getByRole('button', { name: 'Add clock' })).toBeDisabled();
  });

  it('writes and removes history notes', () => {
    state().create('Harpers', 'arcane');
    mount();
    const history = panel('History');
    expect(within(history).getByText('No history yet.')).toBeVisible();
    expect(within(history).getByLabelText('Date')).toHaveValue('');
    expect(within(history).getByRole('button', { name: 'Add entry' })).toBeDisabled();
    change(within(history).getByLabelText('Date'), 'Spring 1492');
    change(within(history).getByLabelText('What happened'), 'Met in Waterdeep');
    click('Add entry', history);
    expect(within(history).getByText('Spring 1492 · Note')).toBeVisible();
    expect(within(history).getByText('Met in Waterdeep')).toBeVisible();
    change(within(history).getByLabelText('Date'), ' ');
    change(within(history).getByLabelText('What happened'), 'Undated');
    click('Add entry', history);
    expect(within(history).getAllByText('Note')).toHaveLength(1);
    fireEvent.click(within(history).getAllByRole('button', { name: 'Remove entry' })[0]!);
    expect(active().log).toHaveLength(1);
  });

  it('runs faction turns', () => {
    state().create('Quiet', 'slate');
    mount();
    click('Faction turn');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No faction has an unfinished clock.',
    );
    act(() => {
      const id = state().create('Cult', 'violet')!;
      state().edit(id, (item) => ({
        ...item,
        clocks: [
          { id: 'c1', name: 'Summon', segments: 4, filled: 3 },
          { id: 'c2', name: '', segments: 6, filled: 0 },
        ],
      }));
    });
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.99).mockReturnValueOnce(0);
    click('Faction turn');
    const turn = panel('Faction turn');
    expect(
      within(turn).getByText(/Cult, Summon: rolled 6, \+2, now 4 of 4\./),
    ).toBeVisible();
    expect(within(turn).getByText('Completed!')).toBeVisible();
    expect(
      within(turn).getByText(/Cult, Clock 2: rolled 1, \+0, now 0 of 6\./),
    ).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(
      within(panel('History')).getByText(/Faction turn, Untitled clock: rolled 1/),
    ).toBeVisible();
    click('Close', turn);
    expect(
      screen.queryByRole('heading', { name: 'Faction turn' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cult/ })).toHaveTextContent(
      'clocks done: 1 of 2',
    );
  });

  it('deletes factions after confirmation and stops at the limit', async () => {
    state().create('Harpers', 'arcane');
    mount();
    click('Delete faction');
    await act(async () => useDialogStore.getState().respond(false));
    expect(state().factions).toHaveLength(1);
    click('Delete faction');
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Harpers was deleted.'),
    );
    act(() =>
      useFactionsStore.setState({
        factions: Array.from({ length: FACTION_LIMIT }, (_, index) => ({
          ...createFaction(`F${index}`, 'amber'),
          id: `f${index}`,
        })),
        activeId: 'missing',
      }),
    );
    expect(screen.getByRole('button', { name: 'New faction' })).toBeDisabled();
    expect(screen.getByRole('heading', { level: 2, name: 'F0' })).toBeVisible();
    act(() =>
      state().edit('f0', (item) => ({
        ...item,
        members: Array.from({ length: MEMBER_LIMIT }, (_, index) => ({
          id: `m${index}`,
          name: '',
          role: '',
          note: '',
        })),
      })),
    );
    expect(
      within(panel('Members')).getByRole('button', { name: 'Add member' }),
    ).toBeDisabled();
  });

  it('shows Polish labels', () => {
    state().create('', 'arcane');
    mount('/pl/factions');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Tracker frakcji' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'Frakcja 1' })).toBeVisible();
  });
});
