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
import { useContentModeStore } from '@/features/ui/contentModeStore';
import { useDialogStore } from '@/features/ui/confirmStore';
import { DprPage } from './DprPage';
import { loadWeapons } from './importers';
import { attackDefaults } from './model';
import { useDprStore } from './store';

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

function mount(path = '/damage-calculator') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/damage-calculator" element={<DprPage />} />
        <Route path="/pl/damage-calculator" element={<DprPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function confirm(answer: boolean) {
  await act(async () => useDialogStore.getState().respond(answer));
}

const panel = (name: string) =>
  screen.getByRole('heading', { level: 2, name }).closest('section')!;
const card = (name: string) => screen.getByRole('group', { name });
const results = (name = 'Damage per round') => panel(name);
const total = (name?: string) => results(name).querySelector('[aria-live]')!;
const active = () => {
  const state = useDprStore.getState();
  return state.setups.find((setup) => setup.id === state.active)!;
};
const change = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  mocks.fail = false;
  loadWeapons.clear();
  useContentModeStore.setState({ mode: '2024' });
  useDprStore.getState().reset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('damage calculator', () => {
  it('calculates the default attack and reacts to edits', () => {
    mount();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Damage Calculator' }),
    ).toBeVisible();
    expect(total()).toHaveTextContent('4.4');
    expect(within(results()).getByText('Setup 1 against AC 15')).toBeVisible();
    expect(within(results()).getAllByText('55%')).toHaveLength(2);
    expect(within(results()).getByText('crit 12.0')).toBeVisible();

    const attack = card('Attack 1');
    change(within(attack).getByLabelText('Attack bonus'), '10');
    expect(total()).toHaveTextContent('6.2');
    change(within(attack).getByLabelText('Name'), 'Longsword');
    expect(card('Longsword')).toBeVisible();
    change(within(card('Longsword')).getByLabelText('Roll'), 'advantage');
    change(within(card('Longsword')).getByLabelText('Critical hit on'), '19');
    expect(
      within(card('Longsword')).getByRole('option', { name: '19 to 20' }),
    ).toBeInTheDocument();
    change(within(card('Longsword')).getByLabelText('Damage dice'), 'gwf');
    change(
      within(card('Longsword')).getByLabelText('Extra damage on a critical hit'),
      '1d8',
    );
    change(within(card('Longsword')).getByLabelText('Damage on a miss'), '2');
    change(within(card('Longsword')).getByLabelText('Number per round'), '2');
    expect(active().attacks[0]).toMatchObject({
      name: 'Longsword',
      bonus: 10,
      mode: 'advantage',
      critMin: 19,
      rule: 'gwf',
      critExtra: '1d8',
      miss: 2,
      count: 2,
    });

    change(within(card('Longsword')).getByLabelText('Damage'), '2d');
    expect(
      within(card('Longsword')).getByText('Enter damage such as 2d6 + 4.'),
    ).toBeVisible();
    expect(within(results()).getByText('Check the damage.')).toBeVisible();
    change(within(card('Longsword')).getByLabelText('Damage'), '1d8 + 3');
    change(
      within(card('Longsword')).getByLabelText('Extra damage on a critical hit'),
      'x',
    );
    expect(
      within(card('Longsword')).getAllByText('Enter damage such as 2d6 + 4.'),
    ).toHaveLength(1);
  });

  it('adds, reorders, and removes saving throws and automatic hits', () => {
    mount();
    const attacks = panel('Attacks');
    fireEvent.click(within(attacks).getByRole('button', { name: 'Saving throw' }));
    fireEvent.click(within(attacks).getByRole('button', { name: 'Automatic hit' }));
    const save = card('Attack 2');
    expect(within(save).queryByLabelText('Attack bonus')).not.toBeInTheDocument();
    change(within(save).getByLabelText('Save DC'), '15');
    change(within(save).getByLabelText('Targets'), '2');
    fireEvent.click(within(save).getByLabelText('Half damage on a successful save'));
    expect(within(results()).getByText('60% fail')).toBeVisible();
    expect(within(results()).getByText('Always')).toBeVisible();
    expect(active().attacks[1]).toMatchObject({ dc: 15, targets: 2, half: false });

    change(within(card('Attack 3')).getByLabelText('Type'), 'attack');
    expect(within(card('Attack 3')).getByLabelText('Attack bonus')).toBeVisible();

    expect(
      within(card('Attack 1')).getByRole('button', { name: 'Move Attack 1 up' }),
    ).toBeDisabled();
    expect(
      within(card('Attack 3')).getByRole('button', { name: 'Move Attack 3 down' }),
    ).toBeDisabled();
    fireEvent.click(
      within(card('Attack 2')).getByRole('button', { name: 'Move Attack 2 up' }),
    );
    expect(active().attacks.map((attack) => attack.kind)).toEqual([
      'save',
      'attack',
      'attack',
    ]);
    fireEvent.click(
      within(card('Attack 1')).getByRole('button', { name: 'Move Attack 1 down' }),
    );
    expect(active().attacks[1]!.kind).toBe('save');

    for (const name of ['Remove Attack 1', 'Remove Attack 1', 'Remove Attack 1'])
      fireEvent.click(screen.getByRole('button', { name }));
    expect(within(attacks).getByText(/No attacks yet/)).toBeVisible();
    expect(within(results()).getByText(/No attacks yet/)).toBeVisible();
    expect(
      within(results()).queryByText('Chance to hit at least once'),
    ).not.toBeInTheDocument();
  });

  it('stops adding attacks at the limit', () => {
    useDprStore.getState().addAttacks(Array.from({ length: 11 }, () => attackDefaults()));
    mount();
    const attacks = panel('Attacks');
    expect(within(attacks).getByText('A setup can have up to 12 attacks.')).toBeVisible();
    expect(within(attacks).getByRole('button', { name: 'Attack roll' })).toBeDisabled();
  });

  it('manages setups and compares them', async () => {
    mount();
    const setups = panel('Setups');
    change(within(setups).getByLabelText('Setup name'), 'Fighter');
    fireEvent.click(within(setups).getByLabelText(/Halfling Luck/));
    expect(active()).toMatchObject({ name: 'Fighter', lucky: true });
    expect(within(setups).getByRole('button', { name: 'Delete setup' })).toBeDisabled();

    fireEvent.click(within(setups).getByRole('button', { name: 'Duplicate' }));
    expect(
      within(setups).getByRole('button', { name: 'Fighter (copy)' }),
    ).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(setups).getByRole('button', { name: 'New setup' }));
    fireEvent.click(within(setups).getByRole('button', { name: 'New setup' }));
    expect(within(setups).getByRole('button', { name: 'Setup 4' })).toBeVisible();
    expect(within(setups).getByRole('button', { name: 'New setup' })).toBeDisabled();
    expect(within(setups).getByRole('button', { name: 'Duplicate' })).toBeDisabled();

    const compare = panel('Comparison');
    expect(
      within(within(compare).getAllByRole('table')[0]!).getAllByRole('row'),
    ).toHaveLength(5);
    expect(
      within(compare).getByRole('img', { name: /Armor Class 10 to 25/ }),
    ).toBeVisible();
    fireEvent.click(within(compare).getByText('Damage at each Armor Class'));
    expect(within(compare).getByRole('rowheader', { name: '25' })).toBeInTheDocument();

    fireEvent.click(within(setups).getByRole('button', { name: 'Fighter' }));
    expect(active().name).toBe('Fighter');
    fireEvent.click(within(setups).getByRole('button', { name: 'Delete setup' }));
    await confirm(false);
    expect(useDprStore.getState().setups).toHaveLength(4);
    fireEvent.click(within(setups).getByRole('button', { name: 'Delete setup' }));
    await confirm(true);
    expect(await screen.findByRole('status')).toHaveTextContent('Fighter was deleted.');
    expect(useDprStore.getState().setups).toHaveLength(3);
    fireEvent.click(within(setups).getByRole('button', { name: 'New setup' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('adds once per turn damage', () => {
    mount();
    const riders = panel('Once per turn');
    fireEvent.click(within(riders).getByRole('button', { name: 'Add damage' }));
    const rider = within(riders).getByRole('group', { name: 'Extra damage 1' });
    change(within(rider).getByLabelText('Name'), 'Sneak Attack');
    expect(within(results()).getByText('Once per turn')).toBeVisible();
    expect(total()).toHaveTextContent(/^10\.\d$/);
    change(within(riders).getByLabelText('Damage'), 'oops');
    expect(within(riders).getByText('Enter damage such as 2d6 + 4.')).toBeVisible();
    fireEvent.click(within(riders).getByRole('button', { name: 'Remove Sneak Attack' }));
    expect(active().riders).toHaveLength(0);
    for (let index = 0; index < 6; index += 1)
      fireEvent.click(within(riders).getByRole('button', { name: 'Add damage' }));
    expect(within(riders).getByRole('button', { name: 'Add damage' })).toBeDisabled();
  });

  it('describes the target', () => {
    mount();
    const targetPanel = panel('Target');
    change(within(targetPanel).getByLabelText('Armor Class'), '20');
    change(within(targetPanel).getByLabelText('Saving throw bonus'), '5');
    change(within(targetPanel).getByLabelText('Saving throw roll'), 'disadvantage');
    change(within(targetPanel).getByLabelText('Damage taken'), 'vulnerable');
    change(within(targetPanel).getByLabelText('Hit points'), '30');
    expect(useDprStore.getState().target).toEqual({
      ac: 20,
      save: 5,
      saveMode: 'disadvantage',
      defense: 'vulnerable',
      hp: 30,
    });
    expect(within(results()).getByText('Rounds to deal 30 damage')).toBeVisible();
    expect(
      within(panel('Comparison')).getByRole('columnheader', { name: 'Rounds' }),
    ).toBeVisible();
    change(within(card('Attack 1')).getByLabelText('Damage'), '0');
    expect(within(results()).getByText('Never')).toBeVisible();
    expect(within(panel('Comparison')).getByText('Never')).toBeVisible();
    change(within(targetPanel).getByLabelText('Armor Class'), '40');
    expect(useDprStore.getState().target.ac).toBe(40);
  });

  it('starts over after confirmation', async () => {
    useDprStore.getState().updateSetup({ name: 'Rogue' });
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await confirm(false);
    expect(active().name).toBe('Rogue');
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await confirm(true);
    await waitFor(() => expect(active().name).toBe(''));
  });

  it('shows Polish labels', () => {
    mount('/pl/damage-calculator');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Kalkulator obrażeń' }),
    ).toBeVisible();
    expect(total('Obrażenia na rundę')).toHaveTextContent('4,4');
  });
});

describe('adding from the Compendium', () => {
  const importPanel = () => panel('Add from the Compendium');

  async function searchMonster(query: string) {
    fireEvent.click(
      within(importPanel()).getByRole('button', { name: 'Monster attacks' }),
    );
    const search = await within(importPanel()).findByLabelText(
      'Search monsters',
      undefined,
      {
        timeout: 5000,
      },
    );
    change(search, query);
  }

  it('adds the attacks of a monster', async () => {
    mount();
    await searchMonster('adult red dragon');
    expect(within(importPanel()).getByText('CR 17, XMM')).toBeVisible();
    fireEvent.click(
      within(importPanel()).getByRole('button', {
        name: 'Add attacks of Adult Red Dragon (XMM)',
      }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Added attacks of Adult Red Dragon: 2.',
    );
    expect(active().attacks.slice(1)).toMatchObject([
      { name: 'Rend', count: 3, bonus: 14 },
      { name: 'Fire Breath', kind: 'save', dc: 21 },
    ]);

    change(within(importPanel()).getByLabelText('Search monsters'), 'zzzz');
    expect(within(importPanel()).getByText('No monsters match.')).toBeVisible();
    fireEvent.click(within(importPanel()).getByRole('button', { name: 'Clear search' }));
    expect(within(importPanel()).getByLabelText('Search monsters')).toHaveValue('');
    change(within(importPanel()).getByLabelText('Search monsters'), 'seahorse');
    fireEvent.click(
      within(importPanel()).getByRole('button', {
        name: 'Add attacks of Seahorse (XMM)',
      }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Seahorse has no attacks or saving throw damage to add.',
    );

    useDprStore.getState().addAttacks(Array.from({ length: 9 }, () => attackDefaults()));
    change(within(importPanel()).getByLabelText('Search monsters'), 'adult red dragon');
    mocks.fail = true;
    fireEvent.click(
      within(importPanel()).getByRole('button', {
        name: 'Add attacks of Adult Red Dragon (XMM)',
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'A setup can have up to 12 attacks.',
      ),
    );

    fireEvent.click(
      within(importPanel()).getByRole('button', { name: 'Monster attacks' }),
    );
    expect(
      within(importPanel()).queryByLabelText('Search monsters'),
    ).not.toBeInTheDocument();
  });

  it('retries the bestiary', async () => {
    mocks.fail = true;
    mount();
    fireEvent.click(
      within(importPanel()).getByRole('button', { name: 'Monster attacks' }),
    );
    const alert = await within(importPanel()).findByRole('alert');
    mocks.fail = false;
    fireEvent.click(within(alert).getByRole('button'));
    expect(
      await within(importPanel()).findByLabelText('Search monsters', undefined, {
        timeout: 5000,
      }),
    ).toBeVisible();
  });

  it('adds weapon attacks', async () => {
    mount();
    fireEvent.click(within(importPanel()).getByRole('button', { name: 'Weapon' }));
    const weapon = await within(importPanel()).findByLabelText('Weapon', {
      selector: 'select',
    });
    expect(weapon).toHaveValue('longsword');
    change(weapon, 'dagger');
    change(within(importPanel()).getByLabelText('Ability modifier'), '4');
    change(within(importPanel()).getByLabelText('Proficiency bonus'), '3');
    change(within(importPanel()).getByLabelText('Magic bonus'), '1');
    fireEvent.click(
      within(importPanel()).getByRole('button', { name: 'Add weapon attack' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent('Added +1 Dagger.');
    expect(active().attacks[1]).toMatchObject({ bonus: 8, damage: '1d4 + 5' });

    useDprStore.getState().addAttacks(Array.from({ length: 10 }, () => attackDefaults()));
    fireEvent.click(
      within(importPanel()).getByRole('button', { name: 'Add weapon attack' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A setup can have up to 12 attacks.',
    );
  });

  it('picks the first weapon when the longsword is not shown', async () => {
    useContentModeStore.setState({ mode: '2014' });
    mount();
    fireEvent.click(within(importPanel()).getByRole('button', { name: 'Weapon' }));
    const weapon = await within(importPanel()).findByLabelText('Weapon', {
      selector: 'select',
    });
    expect(weapon).not.toHaveValue('');
    expect((weapon as HTMLSelectElement).value).toBe(
      (within(weapon).getAllByRole('option')[0] as HTMLOptionElement).value,
    );
  });

  it('reports weapons that cannot load', async () => {
    mocks.fail = true;
    mount();
    fireEvent.click(within(importPanel()).getByRole('button', { name: 'Weapon' }));
    expect(await within(importPanel()).findByRole('alert')).toBeVisible();
  });
});
