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
import { createFaction, emptyFactions } from '@/features/factions/model';
import { useFactionsStore } from '@/features/factions/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { createNpc, emptyNpcs, LINK_LIMIT, NPC_LIMIT } from './model';
import { NpcsPage } from './NpcsPage';
import { useNpcsStore } from './store';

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

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function mount(path = '/npcs') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/npcs" element={<NpcsPage />} />
        <Route path="/pl/npcs" element={<NpcsPage />} />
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
const state = () => useNpcsStore.getState();
const active = () => state().npcs.find((npc) => npc.id === state().activeId)!;

beforeEach(() => {
  localStorage.clear();
  useNpcsStore.setState(emptyNpcs());
  useFactionsStore.setState(emptyFactions());
  mocks.fail = false;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('npc tracker', () => {
  it('creates NPCs and edits their details', () => {
    const faction = useFactionsStore.getState().create('Harpers', 'rose')!;
    useFactionsStore.getState().create('', 'arcane');
    mount();
    expect(screen.getByText(/No NPCs yet/)).toBeVisible();
    fireEvent.click(screen.getAllByRole('button', { name: 'New NPC' })[1]!);
    expect(screen.getByRole('heading', { level: 2, name: 'NPC 1' })).toBeVisible();
    const details = panel('Details');
    change(within(details).getByLabelText('Name'), 'Volo');
    change(within(details).getByLabelText('Species'), 'Human');
    change(within(details).getByLabelText('Role or occupation'), 'Author');
    change(within(details).getByLabelText('Location'), 'Waterdeep');
    expect(
      within(within(details).getByLabelText('Faction')).getByRole('option', {
        name: 'Faction 2',
      }),
    ).toBeInTheDocument();
    change(within(details).getByLabelText('Faction'), faction);
    change(within(details).getByLabelText('Status'), 'missing');
    change(within(details).getByLabelText('Attitude toward the party'), 'friendly');
    change(within(details).getByLabelText('Notes'), 'Owes us a book');
    expect(active()).toMatchObject({
      name: 'Volo',
      species: 'Human',
      role: 'Author',
      location: 'Waterdeep',
      factionId: faction,
      status: 'missing',
      attitude: 'friendly',
      notes: 'Owes us a book',
    });
    expect(screen.getByText('Missing, attitude: friendly, Harpers')).toBeVisible();
    expect(screen.getByRole('button', { name: /^Volo/ })).toHaveTextContent(
      'Author, Waterdeep, Missing',
    );
    expect(screen.getByRole('button', { name: 'Share' })).toBeVisible();
    act(() => useFactionsStore.getState().remove(faction));
    expect(within(panel('Details')).getByLabelText('Faction')).toHaveValue('');
  });

  it('filters the list', () => {
    const faction = useFactionsStore.getState().create('Zhentarim', 'ember')!;
    state().add({ name: 'Volo', status: 'alive' });
    state().add({ name: 'Manshoon', factionId: faction, status: 'dead' });
    state().add({ name: 'Durnan', factionId: 'gone' });
    mount();
    const list = screen.getByRole('navigation', { name: 'NPCs' });
    change(screen.getByLabelText('Search NPCs'), 'mans');
    expect(within(list).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    change(screen.getAllByLabelText('Faction')[0]!, faction);
    expect(within(list).getByRole('button')).toHaveTextContent('Manshoon');
    change(screen.getAllByLabelText('Faction')[0]!, 'none');
    expect(within(list).getAllByRole('button')).toHaveLength(2);
    change(screen.getAllByLabelText('Status')[0]!, 'dead');
    expect(within(list).getByText('No NPCs match these filters.')).toBeVisible();
    change(screen.getAllByLabelText('Faction')[0]!, 'all');
    expect(within(list).getByRole('button')).toHaveTextContent('Manshoon');
    click(/^Manshoon/, list);
    expect(state().activeId).toBe(state().npcs[1]!.id);
  });

  it('rolls portrayal ideas and keeps secrets', async () => {
    state().add({ name: 'Volo', voice: 'Loud' });
    mount();
    const portrayal = panel('Portrayal');
    const fill = await within(portrayal).findByRole('button', {
      name: 'Fill empty fields',
    });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    fireEvent.click(fill);
    expect(active()).toMatchObject({
      appearance: 'Missing two fingers on the left hand',
      voice: 'Loud',
      personality: 'Suspicious of anyone with a weapon',
      motivation: 'Pay off a dangerous debt',
    });
    expect(fill).toBeDisabled();
    click('Roll Secret', panel('Secret'));
    expect(active().secret).toBe('Is a spy for a rival faction');
    click('Roll Voice and mannerisms', portrayal);
    expect(active().voice).toBe('Speaks in a whisper, forcing others to lean in');
    change(within(portrayal).getByLabelText('Appearance'), 'Tall');
    expect(active().appearance).toBe('Tall');
  });

  it('links a stat block from the bestiary', async () => {
    state().add({ name: 'Volo' });
    mount();
    const statblock = panel('Stat block');
    expect(within(statblock).getByText(/No stat block chosen/)).toBeVisible();
    click('Choose stat block', statblock);
    const search = await within(statblock).findByLabelText(
      'Search the bestiary',
      undefined,
      {
        timeout: 5000,
      },
    );
    change(search, 'zzzz');
    expect(within(statblock).getByText('No creatures match.')).toBeVisible();
    change(search, 'noble');
    const first = within(statblock).getAllByRole('button', {
      name: /^Use the stat block of /,
    })[0]!;
    expect(first).toHaveAccessibleName(/^Use the stat block of Noble \(/);
    fireEvent.click(first);
    expect(active().statblockName).toBe('Noble');
    expect(within(statblock).getByRole('link', { name: 'Noble' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/compendium\/bestiary\/noble/),
    );
    click('Choose stat block', statblock);
    fireEvent.click(within(statblock).getByRole('button', { name: 'Cancel' }));
    click('Choose stat block', statblock);
    change(await within(statblock).findByLabelText('Search the bestiary'), 'x');
    fireEvent.click(within(statblock).getByRole('button', { name: 'Clear search' }));
    click('Remove', statblock);
    expect(active().statblock).toBe('');
  });

  it('retries the bestiary', async () => {
    mocks.fail = true;
    state().add({ name: 'Volo' });
    mount();
    click('Choose stat block', panel('Stat block'));
    const alert = await within(panel('Stat block')).findByRole('alert');
    mocks.fail = false;
    fireEvent.click(within(alert).getByRole('button'));
    expect(
      await within(panel('Stat block')).findByLabelText(
        'Search the bestiary',
        undefined,
        {
          timeout: 5000,
        },
      ),
    ).toBeVisible();
  });

  it('records relationships and meetings', async () => {
    localStorage.setItem(CALENDAR_KEY, '{}');
    useCalendarStore.getState().reset();
    state().add({ name: 'Volo' });
    mount();
    expect(
      within(panel('Relationships')).getByText('Add another NPC to link them.'),
    ).toBeVisible();
    expect(
      within(panel('Relationships')).getByRole('button', { name: 'Add relationship' }),
    ).toBeDisabled();
    click('New NPC');
    click('New NPC');
    const links = panel('Relationships');
    expect(within(links).getByText('No relationships yet.')).toBeVisible();
    click('Add relationship', links);
    const link = within(links).getByRole('group', { name: 'Relationship 1' });
    change(within(link).getByLabelText('NPC'), state().npcs[1]!.id);
    change(within(link).getByLabelText('Relationship'), 'Rival');
    click('Add relationship', links);
    change(
      within(within(links).getByRole('group', { name: 'Relationship 2' })).getByLabelText(
        'Relationship',
      ),
      'Ally',
    );
    change(
      within(within(links).getByRole('group', { name: 'Relationship 2' })).getByLabelText(
        'NPC',
      ),
      state().npcs[0]!.id,
    );
    expect(active().links.map((item) => item.label)).toEqual(['Rival', 'Ally']);
    click('Remove relationship 2', links);
    fireEvent.click(within(link).getByRole('link', { name: 'Open' }));
    await waitFor(() => expect(state().activeId).toBe(state().npcs[1]!.id));

    const meetings = panel('Meetings');
    expect(within(meetings).getByLabelText('Date')).toHaveValue('1 Hammer 1492 DR');
    expect(within(meetings).getByRole('button', { name: 'Add meeting' })).toBeDisabled();
    change(within(meetings).getByLabelText('What happened'), 'Met at the Yawning Portal');
    click('Add meeting', meetings);
    change(within(meetings).getByLabelText('Date'), ' ');
    change(within(meetings).getByLabelText('What happened'), 'Undated');
    click('Add meeting', meetings);
    expect(within(meetings).getByText('1 Hammer 1492 DR')).toBeVisible();
    fireEvent.click(
      within(meetings).getAllByRole('button', { name: 'Remove meeting' })[0]!,
    );
    expect(active().meetings).toHaveLength(1);
    act(() =>
      state().update(active().id, {
        links: Array.from({ length: LINK_LIMIT }, (_, index) => ({
          id: `l${index}`,
          npcId: state().npcs[0]!.id,
          label: '',
        })),
      }),
    );
    expect(
      within(panel('Relationships')).getByRole('button', { name: 'Add relationship' }),
    ).toBeDisabled();
  });

  it('opens an NPC from the address and deletes after confirmation', async () => {
    state().add({ name: 'Volo' });
    const target = state().add({ name: 'Durnan' })!;
    state().select(state().npcs[0]!.id);
    mount(`/npcs?npc=${target}`);
    expect(screen.getByRole('heading', { level: 2, name: 'Durnan' })).toBeVisible();
    click('Delete NPC');
    await act(async () => useDialogStore.getState().respond(false));
    expect(state().npcs).toHaveLength(2);
    click('Delete NPC');
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Durnan was deleted.'),
    );
    act(() =>
      useNpcsStore.setState({
        npcs: Array.from({ length: NPC_LIMIT }, (_, index) => ({
          ...createNpc(),
          id: `n${index}`,
        })),
        activeId: 'missing',
      }),
    );
    expect(screen.getByRole('button', { name: 'New NPC' })).toBeDisabled();
    expect(screen.getByRole('heading', { level: 2, name: 'NPC 1' })).toBeVisible();
    act(() => useFactionsStore.getState().create('Harpers', 'arcane'));
  });

  it('shows Polish labels', () => {
    useFactionsStore.setState({ factions: [createFaction('', 'arcane')] });
    state().add();
    mount('/pl/npcs');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Bohaterowie niezależni' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: 'BN 1' })).toBeVisible();
  });
});
