import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { INITIATIVE_KEY, type Combatant } from './model';
import { InitiativeTrackerPage } from './InitiativeTrackerPage';
import { useInitiativeStore } from './store';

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
              : Promise.resolve([
                  {
                    id: 'lich',
                    name: 'Lich',
                    source: 'XMM',
                    lairActions: ['The lich rolls a d8 and regains a spell slot.'],
                  },
                  { id: 'ogre', name: 'Ogre', source: 'XMM', lairActions: [] },
                ]),
        }
      );
    },
  };
});

const row = (
  id: string,
  initiative: number,
  extra: Partial<Combatant> = {},
): Combatant => ({
  id,
  name: id,
  initiative,
  ac: 12,
  hpCurrent: 20,
  hpMax: 20,
  conditions: '',
  isPlayer: false,
  ...extra,
});

const lair = (lairOf?: string) =>
  row('Lair', 20, {
    lair: true,
    ac: null,
    hpCurrent: null,
    hpMax: null,
    ...(lairOf ? { lairOf } : {}),
  });

function openPage(combatants: Combatant[], turnId: string | null = null) {
  useInitiativeStore.getState().restore({ combatants, round: turnId ? 1 : 0, turnId });
  render(
    <MemoryRouter>
      <InitiativeTrackerPage />
    </MemoryRouter>,
  );
}

const state = () => useInitiativeStore.getState();

beforeEach(() => {
  mocks.fail = false;
  localStorage.removeItem(INITIATIVE_KEY);
  state().reloadStored();
});

describe('lair actions', () => {
  it('adds a lair actions entry by hand after creatures on 20', async () => {
    const user = userEvent.setup();
    openPage([row('Fighter', 20)]);
    await user.click(screen.getByRole('button', { name: 'Add lair actions' }));
    expect(state().combatants[1]).toMatchObject({
      name: 'Lair actions',
      initiative: 20,
      lair: true,
    });
    expect(state().combatants[1]).not.toHaveProperty('lairOf');
    const headings = screen
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(headings.indexOf('Lair actions')).toBeGreaterThan(headings.indexOf('Fighter'));
    expect(screen.queryByRole('button', { name: 'Show lair actions' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Move Fighter down/ })).toBeNull();
  });

  it('shows the lair actions of the creature on its turn and on demand', async () => {
    const user = userEvent.setup();
    openPage([row('Fighter', 20), lair('lich')], 'Lair');
    expect(
      await screen.findByText('The lich rolls a d8 and regains a spell slot.'),
    ).toBeVisible();
    const hide = screen.getByRole('button', { name: 'Hide lair actions' });
    expect(hide).toHaveAttribute('aria-expanded', 'true');
    await user.click(hide);
    expect(screen.queryByText(/regains a spell slot/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show lair actions' }));
    expect(await screen.findByText(/regains a spell slot/)).toBeVisible();
  });

  it('explains a creature without lair actions and a failed load', async () => {
    const user = userEvent.setup();
    openPage([lair('ogre')]);
    const item = screen.getByRole('listitem');
    await user.click(within(item).getByRole('button', { name: 'Show lair actions' }));
    expect(
      await within(item).findByText('This creature is not in the Bestiary anymore.'),
    ).toBeVisible();
    await user.click(within(item).getByRole('button', { name: 'Hide lair actions' }));
    mocks.fail = true;
    await user.click(within(item).getByRole('button', { name: 'Show lair actions' }));
    expect(await within(item).findByText('Could not load the Bestiary.')).toBeVisible();
  });
});
