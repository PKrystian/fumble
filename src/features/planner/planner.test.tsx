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
import { useCampaignStore } from '@/features/campaign/store';
import {
  setExtras,
  TEST_PROFILE_ID,
  testProfile,
} from '@/features/campaign/testCampaign';
import { clearSpellbookCatalog } from '@/features/spellbook/catalog';
import { useSpellbookStore } from '@/features/spellbook/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { createPlan, PLANS_KEY, type Plan } from './model';
import { PlanPage } from './PlanPage';
import { PlansDataNotice } from './PlansDataNotice';
import { PlansListPage } from './PlansListPage';
import { usePlansStore } from './store';

const mocks = vi.hoisted(() => ({ fail: false, download: vi.fn() }));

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
        <Route path="/plans" element={<PlansListPage />} />
        <Route path="/plans/:id" element={<PlanPage />} />
        <Route path="/pl/plans/:id" element={<PlanPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    ...createPlan(
      'p1',
      { name: 'Blade', edition: '2024', characterId: '', con: 2 },
      'wizard',
      1,
    ),
    ...overrides,
  };
}

const plans = () => usePlansStore.getState().data.plans;

async function openCreate() {
  const button = await screen.findByRole('button', { name: 'New plan' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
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
  clearSpellbookCatalog();
  usePlansStore.getState().reload();
  useSpellbookStore.getState().reload();
  useCharacterStore.setState({ characters: {}, order: [] });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    setTimeout(() => callback(0), 0);
    return 0;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('plans list', () => {
  it('creates a plan and opens it', async () => {
    const hero = createCharacter('Mira');
    useCharacterStore.setState({
      characters: { [hero.id]: hero },
      order: ['missing', hero.id],
    });
    mount('/plans');
    expect(screen.getByText(/No level plans yet/)).toBeInTheDocument();
    await openCreate();
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: ' Edge ' },
    });
    fireEvent.change(within(dialog).getByLabelText('Edition'), {
      target: { value: '2014' },
    });
    expect(within(dialog).getByLabelText('Class at level 1')).toHaveValue(
      'artificer-tce',
    );
    expect(within(dialog).queryByRole('option', { name: 'Apothecary' })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Class at level 1'), {
      target: { value: 'wizard-phb' },
    });
    fireEvent.change(within(dialog).getByLabelText('Character'), {
      target: { value: hero.id },
    });
    fireEvent.change(within(dialog).getByLabelText('Constitution modifier'), {
      target: { value: '3' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create plan' }));
    expect(plans()[0]).toMatchObject({
      name: 'Edge',
      edition: '2014',
      characterId: hero.id,
      con: 3,
      levels: [{ classId: 'wizard-phb', notes: '' }],
    });
    expect(screen.getByTestId('location')).toHaveTextContent(`/plans/${plans()[0]!.id}`);
  });

  it('lists, duplicates, deletes, and restores plans', async () => {
    usePlansStore.getState().replaceData({
      plans: [
        plan({
          levels: [
            { classId: 'wizard', notes: '' },
            { classId: 'fighter', notes: '' },
          ],
        }),
        plan({ id: 'p2', name: '', levels: [] }),
      ],
    });
    mount('/plans');
    expect(await screen.findByText('Wizard 1 / Fighter 1')).toBeInTheDocument();
    expect(screen.getByText('No levels yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Blade' }));
    expect(screen.getByRole('status')).toHaveTextContent('Duplicated Blade.');
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute('data-plan-open', plans()[1]!.id),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete Untitled plan' }));
    await confirm(false);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Untitled plan' }));
    await confirm(true);
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Untitled plan.');
    act(() => {
      usePlansStore.getState().replaceData({ plans: [plan(), plan({ id: 'p2' })] });
      usePlansStore.setState({ deleted: { plan: plan({ id: 'p2' }), index: 1 } });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Deleted Untitled plan.');
    act(() => usePlansStore.getState().remove('p2'));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('status')).toHaveTextContent('Plan restored.');
    act(() =>
      usePlansStore.getState().replaceData({
        plans: Array.from({ length: 100 }, (_, index) =>
          plan({ id: `x${index}`, name: index ? `P${index}` : 'Blade' }),
        ),
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Blade' }));
    fireEvent.click(screen.getByRole('button', { name: 'New plan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create plan' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/plans$/);
    fireEvent.click(screen.getByRole('link', { name: /^Blade/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/plans/x0');
  });

  it('cancels creation and reports a failed catalog', async () => {
    mount('/plans');
    await openCreate();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    clearSpellbookCatalog();
    mocks.fail = true;
    mount('/plans');
    expect(await screen.findByText('Could not load the tables.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New plan' })).toBeDisabled();
  });
});

describe('plan page', () => {
  it('reports missing and unreadable plans', () => {
    mount('/plans/none');
    expect(
      screen.getByText('This plan does not exist in this browser.'),
    ).toBeInTheDocument();
    cleanup();
    localStorage.setItem(PLANS_KEY, '{broken');
    usePlansStore.getState().reload();
    mount('/plans/none');
    expect(screen.getByText('Level plans cannot be read right now.')).toBeInTheDocument();
  });

  it('plans levels, subclasses, multiclassing, and a spellbook', async () => {
    const hero = createCharacter('Mira');
    useCharacterStore.setState({ characters: { [hero.id]: hero }, order: [hero.id] });
    usePlansStore.getState().replaceData({ plans: [plan({ characterId: hero.id })] });
    mount('/plans/p1');
    expect(
      await screen.findByText('Wizard 1 - D&D 2024 (5.5e) - Mira'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Wizard 1 - HP +8 (8) - Proficiency +2 - Spell slots 2'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByText('Spellcasting'));
    expect(await screen.findByText(/As a student of arcane magic/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Spellcasting'));

    fireEvent.click(screen.getByRole('button', { name: 'Add level 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add level 3' }));
    fireEvent.change(screen.getByLabelText('Subclass for Wizard'), {
      target: { value: 'Abjurer|XPHB' },
    });
    expect(screen.getByText('Abjurer', { selector: 'summary' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Class for the next level'), {
      target: { value: 'warlock' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add level 4' }));
    expect(
      screen.getByText(/New class: check the multiclassing prerequisites/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Multiclassing rules' })).toHaveAttribute(
      'href',
      '/compendium/rules/multiclassing/',
    );
    expect(screen.getByText(/Pact Magic 1 x level 1/)).toBeInTheDocument();
    for (let level = 5; level <= 6; level++)
      fireEvent.click(screen.getByRole('button', { name: `Add level ${level}` }));
    expect(screen.getByText('Proficiency bonus rises to +3.')).toBeInTheDocument();
    const levelSix = screen.getByRole('heading', { name: 'Level 6' }).closest('li')!;
    fireEvent.change(within(levelSix).getByLabelText('Notes'), {
      target: { value: 'Fey Touched' },
    });
    expect(plans()[0]!.levels[5]!.notes).toBe('Fey Touched');
    fireEvent.change(within(levelSix).getByLabelText('Class'), {
      target: { value: 'wizard' },
    });
    expect(plans()[0]!.levels[5]!.classId).toBe('wizard');
    expect(screen.getByText('Average hit points: 40')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove the last level' }));
    expect(plans()[0]!.levels).toHaveLength(5);

    fireEvent.click(
      screen.getByRole('button', { name: 'Create a spellbook for this plan' }),
    );
    const book = useSpellbookStore.getState().data.books[0]!;
    expect(book).toMatchObject({
      name: 'Blade',
      classId: 'wizard',
      level: 3,
      subclass: 'Abjurer|XPHB',
      multiclass: [{ classId: 'warlock', level: 2 }],
    });
    expect(screen.getByTestId('location')).toHaveTextContent(`/spellbooks/${book.id}`);
  });

  it('edits the plan and handles empty and full plans', async () => {
    usePlansStore.getState().replaceData({
      plans: [
        plan({
          levels: [
            { classId: 'expert-sidekick', notes: '' },
            { classId: 'mystery', notes: '' },
          ],
        }),
      ],
    });
    mount('/plans/p1');
    expect(await screen.findByText(/Expert Sidekick 1 - HP/)).toBeInTheDocument();
    expect(screen.getAllByRole('option', { name: 'mystery' }).length).toBeGreaterThan(0);
    expect(screen.getByText(/mystery 1 - HP \+0 \(\d+\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit plan' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByLabelText('Class at level 1')).toBeNull();
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Untitled plan');
    fireEvent.click(screen.getByRole('button', { name: 'Edit plan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove the last level' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove the last level' }));
    expect(screen.getAllByText('No levels yet.')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Remove the last level' })).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Create a spellbook for this plan' }),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add level 1' }));
    expect(plans()[0]!.levels[0]!.classId).toBe('artificer');
    act(() =>
      usePlansStore.getState().replaceData({
        plans: [
          plan({
            levels: Array.from({ length: 20 }, () => ({ classId: 'wizard', notes: '' })),
          }),
        ],
      }),
    );
    expect(screen.getByRole('button', { name: 'Add level 21' })).toBeDisabled();
    act(() => useSpellbookStore.setState({ blocked: true }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Create a spellbook for this plan' }),
    );
    expect(screen.getByTestId('location')).toHaveTextContent('/plans/p1');
  });

  it('links the 2014 multiclassing rules and survives a failed catalog', async () => {
    usePlansStore.getState().replaceData({
      plans: [
        plan({
          edition: '2014',
          levels: [
            { classId: 'wizard-phb', notes: '' },
            { classId: 'fighter-phb', notes: '' },
          ],
        }),
      ],
    });
    mount('/plans/p1');
    expect(
      await screen.findByRole('link', { name: 'Multiclassing rules' }),
    ).toHaveAttribute('href', '/compendium/rules/multiclassing-phb/');
    cleanup();
    clearSpellbookCatalog();
    mocks.fail = true;
    mount('/plans/p1');
    expect(await screen.findByText('Could not load the tables.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
    act(() => usePlansStore.getState().replaceData({ plans: [plan({ levels: [] })] }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Blade');
  });

  it('offers Fumble classes only when enabled or already planned', async () => {
    usePlansStore.getState().replaceData({
      plans: [
        plan({
          levels: [
            { classId: 'warlock', notes: '' },
            { classId: 'warlock', notes: '' },
            { classId: 'warlock', notes: '' },
            { classId: 'apothecary', notes: '' },
          ],
          subclasses: { warlock: 'Great Serpent|Fumble' },
        }),
      ],
    });
    mount('/plans/p1');
    const next = await screen.findByLabelText('Class for the next level');
    expect(within(next).getByRole('option', { name: 'Apothecary' })).toBeInTheDocument();
    expect(within(next).queryByRole('option', { name: 'Witch' })).toBeNull();
    const subclass = screen.getByLabelText('Subclass for Warlock');
    expect(
      within(subclass).getByRole('option', { name: 'Great Serpent' }),
    ).toBeInTheDocument();
    expect(
      within(subclass).queryByRole('option', { name: 'Celestial Patron' }),
    ).not.toBeNull();
    act(() => setExtras(true));
    expect(within(next).getByRole('option', { name: 'Witch' })).toBeInTheDocument();
    act(() => setExtras(false));
  });

  it('keeps one class when the campaign has no multiclassing', async () => {
    useCampaignStore.setState({
      profiles: [testProfile({ name: 'Strahd', multiclass: false })],
      activeId: TEST_PROFILE_ID,
    });
    usePlansStore.getState().replaceData({ plans: [plan()] });
    mount('/plans/p1');
    const next = await screen.findByLabelText('Class for the next level');
    expect(within(next).getAllByRole('option')).toHaveLength(1);
    expect(within(next).getByRole('option', { name: 'Wizard' })).toBeInTheDocument();
    expect(screen.getByText('Multiclassing is off in Strahd.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add level 2' }));
    expect(plans()[0]!.levels.map((level) => level.classId)).toEqual([
      'wizard',
      'wizard',
    ]);
    setExtras(false);
  });

  it('shows Polish class names', async () => {
    usePlansStore.getState().replaceData({ plans: [plan()] });
    mount('/pl/plans/p1');
    expect(await screen.findByText(/Czarodziej 1 - PW \+8 \(8\)/)).toBeInTheDocument();
  });
});

describe('plans data notice', () => {
  it('offers recovery', async () => {
    usePlansStore.setState({ saved: false });
    render(
      <MemoryRouter>
        <PlansDataNotice />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Download level plans backup' }));
    expect(mocks.download).toHaveBeenCalledWith(
      expect.any(String),
      'fumble-plans-backup.json',
    );
    mocks.download.mockImplementation(() => {
      throw new Error('blocked');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Download level plans backup' }));
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    mocks.download.mockReset();
    fireEvent.click(screen.getByRole('button', { name: 'Retry saving' }));
    cleanup();
    localStorage.setItem(PLANS_KEY, '{broken');
    usePlansStore.getState().reload();
    render(
      <MemoryRouter>
        <PlansDataNotice />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Download original stored contents' }),
    );
    expect(mocks.download).toHaveBeenLastCalledWith(
      '{broken',
      'fumble-plans-original.json',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored level plans' }));
    await confirm(false);
    fireEvent.click(screen.getByRole('button', { name: 'Replace stored level plans' }));
    await confirm(true);
    expect(usePlansStore.getState().blocked).toBe(false);
  });
});
