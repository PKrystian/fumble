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
import { HOMEBREW_KEY, useHomebrewStore } from '@/features/homebrew/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { useDialogStore } from '@/features/ui/confirmStore';
import { localSpeed } from './labels';
import { defaultDraft } from './model';
import { MonsterBuilderPage } from './MonsterBuilderPage';
import { useMonsterBuilderStore } from './store';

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

function Location() {
  const location = useLocation();
  return (
    <span data-testid="location">
      {location.pathname}
      {location.search}
    </span>
  );
}

function mount(path = '/dm/monster-builder') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dm/monster-builder" element={<MonsterBuilderPage />} />
        <Route path="/pl/dm/monster-builder" element={<MonsterBuilderPage />} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

describe('default speed', () => {
  it('uses the page language and keeps typed values', () => {
    const t = ((key: string, vars: { value: number }) => `${key} ${vars.value}`) as never;
    expect(localSpeed('30 ft.', t)).toBe('npcStatblock.speed.walk 30');
    expect(localSpeed('40 ft., fly 60 ft.', t)).toBe('40 ft., fly 60 ft.');
  });
});

const draft = () => useMonsterBuilderStore.getState().draft;
const preview = () => screen.getByRole('region', { name: 'Stat block preview' });
const panel = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!;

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
  useMonsterBuilderStore.getState().reset();
  useHomebrewStore.getState().loadStored();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('monster builder', () => {
  it('edits the stat block and previews it', () => {
    mount();
    const basics = panel('Basics');
    fireEvent.change(within(basics).getByLabelText('Name'), {
      target: { value: 'Mire Hag' },
    });
    fireEvent.change(within(basics).getByLabelText('Size'), {
      target: { value: 'Large' },
    });
    fireEvent.change(within(basics).getByLabelText('Creature type'), {
      target: { value: 'Fey' },
    });
    fireEvent.change(within(basics).getByLabelText('Alignment'), {
      target: { value: 'Neutral Evil' },
    });
    fireEvent.change(within(basics).getByLabelText('Armor Class'), {
      target: { value: '15' },
    });
    fireEvent.change(within(basics).getByLabelText('Armor note'), {
      target: { value: 'natural armor' },
    });
    fireEvent.change(within(basics).getByLabelText('Hit dice'), {
      target: { value: '6' },
    });
    fireEvent.change(within(basics).getByLabelText('Extra hit points'), {
      target: { value: '3' },
    });
    fireEvent.change(within(basics).getByLabelText('Speed'), {
      target: { value: '40 ft.' },
    });
    fireEvent.change(within(basics).getByLabelText('Challenge rating'), {
      target: { value: '3' },
    });
    expect(screen.getByText('Hit points: 36 (6d10 + 3)')).toBeInTheDocument();
    const abilities = panel('Ability scores');
    fireEvent.change(within(abilities).getByLabelText('CON'), {
      target: { value: '14' },
    });
    fireEvent.click(within(abilities).getByRole('button', { name: 'WIS' }));
    expect(within(abilities).getByRole('button', { name: 'WIS' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(abilities).getByRole('button', { name: 'WIS' }));
    fireEvent.click(within(abilities).getByRole('button', { name: 'DEX' }));
    fireEvent.change(within(panel('Details')).getByLabelText('Languages'), {
      target: { value: 'Sylvan' },
    });
    expect(draft()).toMatchObject({
      name: 'Mire Hag',
      size: 'Large',
      ac: 15,
      hitDice: 6,
      saves: ['dex'],
      cr: '3',
      languages: 'Sylvan',
    });
    expect(
      within(preview()).getByRole('heading', { name: 'Mire Hag' }),
    ).toBeInTheDocument();
    expect(within(preview()).getByText('15 (natural armor)')).toBeInTheDocument();
    expect(within(preview()).getByText('Dex +2')).toBeInTheDocument();
  });

  it('manages traits, actions, attacks, and legendary actions', () => {
    mount();
    const traits = panel('Traits');
    expect(within(traits).getByText('Nothing here yet.')).toBeInTheDocument();
    fireEvent.click(within(traits).getByRole('button', { name: 'Add' }));
    fireEvent.click(within(traits).getByRole('button', { name: 'Add' }));
    const [first, second] = within(traits).getAllByLabelText('Name');
    fireEvent.change(first!, { target: { value: 'Amphibious' } });
    fireEvent.change(within(traits).getAllByLabelText('Text')[0]!, {
      target: { value: 'Breathes water.' },
    });
    fireEvent.change(second!, { target: { value: 'Mimicry' } });
    fireEvent.click(within(traits).getByRole('button', { name: 'Move Mimicry up' }));
    expect(draft().sections.traits.map((item) => item.name)).toEqual([
      'Mimicry',
      'Amphibious',
    ]);
    fireEvent.click(within(traits).getByRole('button', { name: 'Move Mimicry down' }));
    fireEvent.click(within(traits).getByRole('button', { name: 'Remove Mimicry' }));
    expect(within(preview()).getByText('Breathes water.')).toBeInTheDocument();
    fireEvent.click(within(traits).getByRole('button', { name: 'Add' }));
    expect(
      within(traits).getByRole('button', { name: 'Remove Untitled' }),
    ).toBeInTheDocument();

    const actions = panel('Actions');
    fireEvent.click(within(actions).getByRole('button', { name: 'Add attack' }));
    let dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Name'), {
      target: { value: 'Bite' },
    });
    fireEvent.change(within(dialog).getByLabelText('Ability'), {
      target: { value: 'dex' },
    });
    fireEvent.change(within(dialog).getByLabelText('Ability'), {
      target: { value: 'str' },
    });
    fireEvent.change(within(dialog).getByLabelText('Reach (ft.)'), {
      target: { value: '10' },
    });
    fireEvent.change(within(dialog).getByLabelText('Number of dice'), {
      target: { value: '2' },
    });
    fireEvent.change(within(dialog).getByLabelText('Die'), { target: { value: '8' } });
    fireEvent.change(within(dialog).getByLabelText('Damage type'), {
      target: { value: 'piercing' },
    });
    expect(
      within(dialog).getByText('Attack bonus +2, average damage 9 (2d8)'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add attack' }));
    expect(draft().sections.actions[0]).toMatchObject({
      name: 'Bite',
      text: '{@atkr m} {@hit 2}, reach 10 ft. {@h}9 ({@damage 2d8}) Piercing damage.',
    });
    fireEvent.click(within(actions).getByRole('button', { name: 'Add attack' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Attack type'), {
      target: { value: 'ranged' },
    });
    expect(within(dialog).getByLabelText('Range (ft.)')).toHaveValue('80');
    fireEvent.change(within(dialog).getByLabelText('Attack type'), {
      target: { value: 'melee' },
    });
    fireEvent.change(within(dialog).getByLabelText('Attack type'), {
      target: { value: 'ranged' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add attack' }));
    expect(draft().sections.actions[1]).toMatchObject({
      name: 'Strike',
      text: '{@atkr r} {@hit 2}, range 80 ft. {@h}3 ({@damage 1d6}) Slashing damage.',
    });
    fireEvent.click(within(actions).getByRole('button', { name: 'Add attack' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    const legendary = panel('Legendary Actions');
    fireEvent.change(within(legendary).getByLabelText('Legendary action uses'), {
      target: { value: '2' },
    });
    fireEvent.click(within(legendary).getByRole('button', { name: 'Add' }));
    fireEvent.change(within(legendary).getByLabelText('Text'), {
      target: { value: 'Moves.' },
    });
    expect(within(preview()).getByText(/Legendary Action Uses: 2\./)).toBeInTheDocument();
  });

  it('calculates the challenge rating', () => {
    useMonsterBuilderStore.getState().update({ hitDice: 20, ac: 15 });
    mount();
    const calc = panel('Challenge rating calculator');
    fireEvent.change(within(calc).getByLabelText('Damage per round'), {
      target: { value: '33' },
    });
    fireEvent.change(within(calc).getByLabelText('Attack bonus'), {
      target: { value: '6' },
    });
    fireEvent.change(within(calc).getByLabelText('Damage resistances'), {
      target: { value: 'resistant' },
    });
    fireEvent.change(within(calc).getByLabelText('Damage resistances'), {
      target: { value: 'none' },
    });
    fireEvent.change(within(calc).getByLabelText('Legendary Resistance uses'), {
      target: { value: '1' },
    });
    fireEvent.change(within(calc).getByLabelText('Legendary Resistance uses'), {
      target: { value: '0' },
    });
    fireEvent.click(
      within(calc).getByRole('button', { name: 'Flies and deals damage at range' }),
    );
    fireEvent.click(
      within(calc).getByRole('button', { name: 'Flies and deals damage at range' }),
    );
    fireEvent.click(within(calc).getByRole('button', { name: 'Magic Resistance' }));
    fireEvent.click(within(calc).getByRole('button', { name: 'Magic Resistance' }));
    expect(
      within(calc).getByText('Effective HP 90, effective AC 15'),
    ).toBeInTheDocument();
    fireEvent.click(within(calc).getByRole('button', { name: 'Set CR to 4' }));
    expect(draft().cr).toBe('4');
    expect(within(calc).queryByRole('button', { name: /Set CR/ })).toBeNull();
    expect(
      within(calc).getByText(
        'Typical for CR 4: AC 14, 116-130 HP, attack +5, 27-32 damage per round, save DC 14.',
      ),
    ).toBeInTheDocument();
    fireEvent.change(within(calc).getByLabelText('Offense uses'), {
      target: { value: 'save' },
    });
    fireEvent.change(within(calc).getByLabelText('Save DC'), { target: { value: '15' } });
    fireEvent.change(within(calc).getByLabelText('Offense uses'), {
      target: { value: 'attack' },
    });
    expect(draft().calc).toMatchObject({ saveDc: 15, useSave: false, attack: 6 });
  });

  it('saves new and existing monsters as homebrew', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Save as homebrew' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Give the monster a name before saving.',
    );
    act(() => useMonsterBuilderStore.getState().update({ name: 'Mire Hag' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as homebrew' }));
    const entry = useHomebrewStore.getState().entries[0]!;
    expect(entry).toMatchObject({
      kind: 'imported',
      category: 'bestiary',
      name: 'Mire Hag',
    });
    expect(draft().homebrewId).toBe(entry.id);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mire Hag was saved in homebrew.',
    );
    expect(screen.getByRole('link', { name: 'Open in the compendium' })).toHaveAttribute(
      'href',
      `/compendium/bestiary/${entry.id}/`,
    );
    expect(screen.getByRole('link', { name: 'Add to an encounter' })).toHaveAttribute(
      'href',
      `/dm/encounter/?monster=${entry.id}`,
    );
    expect(screen.getByRole('link', { name: 'Print or save as PDF' })).toHaveAttribute(
      'href',
      `/print/bestiary/${entry.id}/`,
    );
    act(() => useMonsterBuilderStore.getState().update({ name: 'Bog Hag' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(useHomebrewStore.getState().entries).toHaveLength(1);
    expect(useHomebrewStore.getState().entries[0]).toMatchObject({ name: 'Bog Hag' });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Changes to Bog Hag were saved.',
    );

    localStorage.setItem(HOMEBREW_KEY, '{broken');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The monster could not be saved.',
    );
    act(() => useMonsterBuilderStore.getState().update({ homebrewId: '' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save as homebrew' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The monster could not be saved.',
    );
  });

  it('opens the virtual tabletop export', () => {
    mount();
    fireEvent.click(
      screen.getByRole('button', { name: 'Export to Foundry VTT or Roll20' }),
    );
    const dialog = screen.getByRole('dialog', { name: /Unnamed monster/ });
    expect(
      within(dialog).getByRole('button', { name: 'Download for Roll20' }),
    ).toBeEnabled();
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('starts new monsters with confirmation', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'New monster' }));
    act(() => useMonsterBuilderStore.getState().update({ name: 'Keep' }));
    fireEvent.click(screen.getByRole('button', { name: 'New monster' }));
    await confirm(false);
    expect(draft().name).toBe('Keep');
    fireEvent.click(screen.getByRole('button', { name: 'New monster' }));
    await confirm(true);
    expect(draft()).toEqual(defaultDraft());
  });

  it('copies creatures from the bestiary', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Start from a creature' }));
    const search = await screen.findByLabelText('Search creatures');
    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(screen.getByText('No creatures match this search.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.change(search, { target: { value: 'owlbear' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use Owlbear (XMM)' }));
    await waitFor(() => expect(draft().name).toBe('Owlbear'));
    expect(draft().homebrewId).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Owlbear was loaded into the builder.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start from a creature' }));
    fireEvent.change(await screen.findByLabelText('Search creatures'), {
      target: { value: 'ogre' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: /^Use Ogre/ })[0]!);
    await confirm(false);
    expect(draft().name).toBe('Owlbear');
    fireEvent.click(screen.getAllByRole('button', { name: /^Use Ogre/ })[0]!);
    await confirm(true);
    await waitFor(() => expect(draft().name).toBe('Ogre'));
    fireEvent.click(screen.getByRole('button', { name: 'Start from a creature' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start from a creature' }));
    expect(screen.queryByLabelText('Search creatures')).toBeNull();
  });

  it('opens creatures and own homebrew from the address', async () => {
    useMonsterBuilderStore.getState().update({ name: 'Mire Hag' });
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Save as homebrew' }));
    const id = useHomebrewStore.getState().entries[0]!.id;
    cleanup();
    useMonsterBuilderStore.getState().reset();
    mount(`/dm/monster-builder?from=${id}`);
    await waitFor(() =>
      expect(draft()).toMatchObject({ name: 'Mire Hag', homebrewId: id }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/dm\/monster-builder$/),
    );
    cleanup();
    mount('/pl/dm/monster-builder?from=allied-hunter');
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await confirm(true);
    await waitFor(() =>
      expect(draft()).toMatchObject({ name: 'Sprzymierzony Łowca', homebrewId: '' }),
    );
    cleanup();
    mount('/dm/monster-builder?from=missing');
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/dm\/monster-builder$/),
    );
    cleanup();
    mocks.fail = true;
    mount('/dm/monster-builder?from=owlbear');
    const alert = await screen.findByRole('alert');
    mocks.fail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(useDialogStore.getState().request).not.toBeNull());
    await confirm(true);
    await waitFor(() => expect(draft().name).toBe('Owlbear'));
  });
});
