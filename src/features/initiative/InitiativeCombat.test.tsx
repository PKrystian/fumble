import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useRollStore } from '@/features/dice/rollStore';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { INITIATIVE_KEY, type Combatant } from './model';
import { InitiativeTrackerPage } from './InitiativeTrackerPage';
import { useInitiativeStore } from './store';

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

function openPage(combatants: Combatant[], turnId: string | null = null) {
  useInitiativeStore.getState().restore({ combatants, round: turnId ? 1 : 0, turnId });
  render(
    <MemoryRouter>
      <InitiativeTrackerPage />
      <ConfirmDialog />
    </MemoryRouter>,
  );
}

const state = () => useInitiativeStore.getState();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const originalRoll = useRollStore.getState().roll;

beforeEach(() => {
  localStorage.removeItem(INITIATIVE_KEY);
  state().reloadStored();
  useRollStore.setState({ log: [], dockOpen: false, error: null, roll: originalRoll });
});

afterEach(() => vi.restoreAllMocks());

describe('conditions, effects and concentration', () => {
  it('adds and removes conditions and effects with validation', async () => {
    const user = userEvent.setup();
    openPage([row('Ogre', 10)]);
    const add = screen.getByRole('combobox', { name: 'Add a condition to Ogre' });
    fireEvent.change(add, { target: { value: 'prone' } });
    fireEvent.change(add, { target: { value: '' } });
    expect(state().combatants[0]!.conditionIds).toEqual(['prone']);
    expect(within(add).queryByRole('option', { name: 'Prone' })).toBeNull();
    await user.click(button('Remove Prone from Ogre'));
    expect(state().combatants[0]).not.toHaveProperty('conditionIds');

    await user.click(button('Add effect'));
    const dialog = screen.getByRole('dialog', { name: 'Add an effect to Ogre' });
    const rounds = within(dialog).getByLabelText('Duration in rounds');
    await user.type(rounds, '0');
    await user.click(within(dialog).getByRole('button', { name: 'Add effect' }));
    expect(within(dialog).getByLabelText('Effect')).toHaveFocus();
    expect(within(dialog).getByText('Enter an effect name.')).toBeVisible();
    await user.type(within(dialog).getByLabelText('Effect'), ' Hold Person ');
    await user.click(within(dialog).getByRole('button', { name: 'Add effect' }));
    expect(rounds).toHaveFocus();
    expect(rounds).toHaveAccessibleDescription(/Enter a whole number from 1 to 10000/);
    await user.clear(rounds);
    await user.type(rounds, '10');
    await user.type(
      within(dialog).getByLabelText('Saving throw at the end of each turn'),
      'Wisdom DC 15',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Add effect' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText('Hold Person, rounds left: 10, save: Wisdom DC 15'),
    ).toBeVisible();
    await user.click(button('Add effect'));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }),
    );
    await user.click(button('Remove Hold Person from Ogre'));
    expect(state().combatants[0]).not.toHaveProperty('effects');
  });

  it('reminds about saves, expired effects and concentration', async () => {
    const user = userEvent.setup();
    openPage([
      row('Mage', 20, {
        concentration: 'Fly',
        effects: [{ id: 'h', name: 'Hold', rounds: null, save: 'Wis DC 15' }],
      }),
      row('Ogre', 10, { effects: [{ id: 'b', name: 'Bane', rounds: 1, save: '' }] }),
    ]);
    expect(screen.queryByRole('heading', { name: 'Reminders' })).toBeNull();
    await user.click(button('Start combat'));
    await user.click(button('Next turn'));
    const reminders = screen.getByRole('region', { name: 'Reminders' });
    expect(within(reminders).getByText('Bane on Ogre has ended.')).toBeVisible();
    expect(
      within(reminders).getByText(
        'End of turn: Mage makes a saving throw against Hold (Wis DC 15).',
      ),
    ).toBeVisible();
    await user.click(within(reminders).getByRole('button', { name: 'Dismiss reminder' }));
    await user.click(within(reminders).getByRole('button', { name: 'Failed, keep it' }));
    expect(state().combatants[0]!.effects).toHaveLength(1);

    await user.click(button('Next turn'));
    await user.click(button('Next turn'));
    await user.click(screen.getByRole('button', { name: 'Saved, end Hold' }));
    expect(state().combatants[0]).not.toHaveProperty('effects');

    const hp = screen.getByRole('textbox', { name: 'HP for Mage' });
    await user.clear(hp);
    await user.type(hp, '6{Enter}');
    expect(
      screen.getByText(
        'Mage took 14 damage while concentrating on Fly: Constitution saving throw DC 10.',
      ),
    ).toBeVisible();
    await user.click(button('Kept concentration'));
    await user.clear(hp);
    await user.type(hp, '2{Enter}');
    await user.click(button('Lost concentration'));
    expect(state().combatants[0]).not.toHaveProperty('concentration');
    expect(screen.queryByRole('heading', { name: 'Reminders' })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: 'Concentration of Mage' }), 'B');
    expect(state().combatants[0]!.concentration).toBe('B');
  });

  it('keeps the effect dialog open when no more effects fit and names unnamed participants', async () => {
    const user = userEvent.setup();
    openPage([
      row(' ', 10, {
        concentration: 'Fly',
        effects: Array.from({ length: 20 }, (_, index) => ({
          id: String(index),
          name: 'E' + index,
          rounds: null,
          save: '',
        })),
      }),
    ]);
    await user.click(button('Add effect'));
    const dialog = screen.getByRole('dialog', { name: 'Add an effect to Unnamed' });
    await user.type(within(dialog).getByLabelText('Effect'), 'One more');
    await user.click(within(dialog).getByRole('button', { name: 'Add effect' }));
    expect(
      screen.getByRole('dialog', { name: 'Add an effect to Unnamed' }),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await user.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    expect(within(dialog).getByLabelText('Effect')).toHaveValue('One more');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.queryByRole('dialog', { name: 'Add an effect to Unnamed' })).toBeNull();
    state().updateCombatant(state().combatants[0]!.id, { hpCurrent: 15 });
    expect(await screen.findByText(/^Unnamed took 5 damage/)).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: 'Notes for Unnamed' }), 'X');
    expect(state().combatants[0]!.conditions).toBe('X');
  });

  it('puts the order above the add section only during a fight', () => {
    const headings = () =>
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.id)
        .filter((id) => /^initiative-(?:add|queue)-title$/.test(id));
    openPage([row('Mage', 20)]);
    expect(headings()).toEqual(['initiative-add-title', 'initiative-queue-title']);
    act(() =>
      state().restore({ combatants: [row('Mage', 20)], round: 1, turnId: 'Mage' }),
    );
    expect(headings()).toEqual(['initiative-queue-title', 'initiative-add-title']);
  });

  it('hides reminders for removed participants', async () => {
    const user = userEvent.setup();
    openPage([row('Mage', 20, { concentration: 'Fly' }), row('Ogre', 5)]);
    state().updateCombatant('Mage', { hpCurrent: 1 });
    await screen.findByText(/took 19 damage/);
    await user.click(button('Remove Mage'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText(/took 19 damage/)).toBeNull();
  });
});

describe('legendary creatures', () => {
  it('uses and restores legendary actions and resistance and shows lair entries', async () => {
    const user = userEvent.setup();
    openPage([
      row('Lich', 15, {
        legendary: { max: 2, used: 0 },
        resistance: { max: 1, used: 0 },
      }),
      row('Lair', 20, { lair: true, hpCurrent: null, hpMax: null }),
    ]);
    expect(
      screen.getByText('Lair actions take place on initiative count 20, losing ties.'),
    ).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'HP for Lair' })).toBeNull();
    const use = button('Use a legendary action of Lich');
    await user.click(use);
    await user.click(use);
    expect(use).toBeDisabled();
    expect(screen.getByText('0 of 2 left')).toBeVisible();
    await user.click(button('Use Legendary Resistance of Lich'));
    expect(state().combatants[0]!.resistance).toEqual({ max: 1, used: 1 });
    await user.click(button('Restore Legendary Resistance of Lich'));
    expect(state().combatants[0]!.resistance).toEqual({ max: 1, used: 0 });
    await user.click(button('Restore legendary actions of Lich'));
    expect(state().combatants[0]!.legendary).toEqual({ max: 2, used: 0 });
    await user.click(button('Use a legendary action of Lich'));
    await user.click(button('Start combat'));
    await user.click(button('Next turn'));
    expect(state().combatants[0]!.legendary).toEqual({ max: 2, used: 0 });
  });

  it('edits lair actions without hit points, armor class and legendary counts', async () => {
    const user = userEvent.setup();
    openPage([row('Lair', 20, { lair: true, hpCurrent: null, hpMax: null })]);
    await user.click(button('Edit Lair'));
    const dialog = screen.getByRole('dialog', { name: 'Edit Lair' });
    for (const name of ['Current HP', 'AC', 'Legendary actions', 'Legendary Resistance'])
      expect(within(dialog).queryByLabelText(name)).toBeNull();
    const input = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.clear(input);
    await user.type(input, 'Volcano');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(state().combatants[0]).toMatchObject({ name: 'Volcano', lair: true });
  });

  it('edits legendary counts in the form and validates them', async () => {
    const user = userEvent.setup();
    openPage([row('Lich', 15, { legendary: { max: 3, used: 2 } })]);
    await user.click(button('Edit Lich'));
    const dialog = screen.getByRole('dialog', { name: 'Edit Lich' });
    const legendary = within(dialog).getByLabelText('Legendary actions');
    expect(legendary).toHaveValue('3');
    await user.clear(legendary);
    await user.type(legendary, '21');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(legendary).toHaveFocus();
    expect(legendary).toHaveAccessibleDescription(
      'Enter a whole number from 0 to 20, or leave this blank.',
    );
    await user.clear(legendary);
    await user.type(legendary, '1');
    await user.type(within(dialog).getByLabelText('Legendary Resistance'), '3');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(state().combatants[0]).toMatchObject({
      legendary: { max: 1, used: 1 },
      resistance: { max: 3, used: 0 },
    });
    await user.click(button('Edit Lich'));
    const again = screen.getByRole('dialog', { name: 'Edit Lich' });
    await user.clear(within(again).getByLabelText('Legendary actions'));
    await user.click(within(again).getByRole('button', { name: 'Save' }));
    expect(state().combatants[0]).not.toHaveProperty('legendary');
  });

  it('adds legendary counts to a manual participant and clears the field', async () => {
    const user = userEvent.setup();
    openPage([]);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Boss');
    await user.type(screen.getByRole('textbox', { name: 'Legendary actions' }), '3');
    await user.click(button('Add'));
    expect(state().combatants[0]).toMatchObject({ legendary: { max: 3, used: 0 } });
    expect(screen.getByRole('textbox', { name: 'Legendary actions' })).toHaveValue('');
  });
});

describe('area effects', () => {
  it('rolls damage and saves, applies resistances and subtracts hit points', async () => {
    const user = userEvent.setup();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    openPage([
      row('Goblin', 15, { saves: { dex: 2 }, hpCurrent: 7 }),
      row('Ogre', 10, { saves: { dex: -1 }, concentration: 'Bless' }),
      row('Ghost', 8, { hpCurrent: null }),
      row('Lair', 20, { lair: true, hpCurrent: null, hpMax: null }),
      row(' ', 1),
    ]);
    await user.click(button('Area effect'));
    const dialog = screen.getByRole('dialog', { name: 'Area effect' });
    expect(within(dialog).queryByText('Lair')).toBeNull();
    expect(within(dialog).getByRole('checkbox', { name: 'Unnamed' })).not.toBeChecked();
    const apply = within(dialog).getByRole('button', { name: 'Apply damage' });
    expect(apply).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Goblin' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Ogre' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Ghost' }));
    expect(within(dialog).getByText('Selected targets: 3')).toBeVisible();
    expect(within(dialog).getAllByText('Enter the damage first.')).toHaveLength(3);
    await user.click(apply);
    expect(within(dialog).getByLabelText('Damage')).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Roll saving throws' }));
    expect(within(dialog).getByLabelText('DC')).toHaveFocus();
    expect(within(dialog).getByText('Enter a DC from 1 to 99.')).toBeVisible();
    await user.type(within(dialog).getByLabelText('DC'), '12');
    expect(within(dialog).getByLabelText('Save bonus of Goblin')).toHaveValue('+2');
    expect(within(dialog).getByLabelText('Save bonus of Ghost')).toHaveValue('');
    fireEvent.change(within(dialog).getByLabelText('Save bonus of Ghost'), {
      target: { value: 'x' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Roll saving throws' }));
    expect(within(dialog).getByLabelText('Saving throw result of Goblin')).toHaveValue(
      'success',
    );
    expect(within(dialog).getByLabelText('Saving throw result of Ogre')).toHaveValue(
      'failure',
    );
    expect(useRollStore.getState().log.map((entry) => entry.label)).toEqual([
      'Ogre: Dexterity saving throw',
      'Goblin: Dexterity saving throw',
    ]);

    await user.type(within(dialog).getByLabelText('Effect'), 'Fireball');
    await user.type(within(dialog).getByLabelText('Damage'), '8d6');
    await user.click(within(dialog).getByRole('button', { name: 'Roll damage' }));
    expect(within(dialog).getByText('Damage to apply: 32')).toBeVisible();
    expect(useRollStore.getState().log[0]!.label).toBe('Fireball: damage');
    fireEvent.change(within(dialog).getByLabelText('Damage taken by Ogre'), {
      target: { value: 'resistant' },
    });
    fireEvent.change(within(dialog).getByLabelText('Damage taken by Ghost'), {
      target: { value: 'other' },
    });
    expect(within(dialog).getByText('Takes 16 damage, HP after: 0.')).toBeVisible();
    expect(within(dialog).getByText('Takes 16 damage, HP after: 4.')).toBeVisible();
    expect(
      within(dialog).getByText('Takes 32 damage. Hit points are unknown.'),
    ).toBeVisible();
    await user.click(apply);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Damage applied to participants: 2.')).toBeVisible();
    expect(state().combatants.map((item) => item.hpCurrent)).toEqual([
      0,
      4,
      null,
      null,
      20,
    ]);
    expect(screen.getByText(/Ogre took 16 damage while concentrating/)).toBeVisible();
  });

  it('applies typed damage without a saving throw and keeps it when the save fails', async () => {
    const user = userEvent.setup();
    openPage([row('Goblin', 15), row('Ghost', 8, { hpCurrent: null })]);
    await user.click(button('Area effect'));
    let dialog = screen.getByRole('dialog', { name: 'Area effect' });
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Saving throw' }), {
      target: { value: '' },
    });
    expect(within(dialog).queryByLabelText('DC')).toBeNull();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Goblin' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Goblin' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Goblin' }));
    await user.type(within(dialog).getByLabelText('Damage'), '9');
    expect(within(dialog).getByText('Takes 9 damage, HP after: 11.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Apply damage' }));
    expect(state().combatants[0]!.hpCurrent).toBe(11);

    await user.click(button('Area effect'));
    dialog = screen.getByRole('dialog', { name: 'Area effect' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Ghost' }));
    await user.type(within(dialog).getByLabelText('Damage'), '4');
    await user.click(within(dialog).getByRole('button', { name: 'Apply damage' }));
    expect(screen.getByText('Damage applied to participants: 0.')).toBeVisible();

    await user.click(button('Area effect'));
    dialog = screen.getByRole('dialog', { name: 'Area effect' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Goblin' }));
    await user.type(within(dialog).getByLabelText('DC'), '10');
    fireEvent.change(within(dialog).getByLabelText('Saving throw result of Goblin'), {
      target: { value: 'success' },
    });
    await user.click(
      within(dialog).getByRole('checkbox', { name: 'Half damage on a successful save' }),
    );
    await user.type(within(dialog).getByLabelText('Damage'), '6');
    expect(within(dialog).getByText('Takes 0 damage, HP after: 11.')).toBeVisible();
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Saving throw' }), {
      target: { value: 'wis' },
    });
    expect(within(dialog).getByLabelText('Saving throw result of Goblin')).toHaveValue(
      'failure',
    );
    fireEvent.change(within(dialog).getByLabelText('Damage'), {
      target: { value: '2d' },
    });
    useRollStore.setState({ roll: () => null });
    await user.click(within(dialog).getByRole('button', { name: 'Roll damage' }));
    expect(
      within(dialog).getByText('Enter a number or a dice expression and roll it.'),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Roll saving throws' }));
    expect(within(dialog).getByLabelText('Saving throw result of Goblin')).toHaveValue(
      'failure',
    );
    fireEvent.change(within(dialog).getByLabelText('Damage'), { target: { value: '' } });
    expect(within(dialog).getByRole('button', { name: 'Roll damage' })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not close when the damage cannot be saved', async () => {
    const user = userEvent.setup();
    openPage([row('Goblin', 15)]);
    await user.click(button('Area effect'));
    const dialog = screen.getByRole('dialog', { name: 'Area effect' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Goblin' }));
    await user.type(within(dialog).getByLabelText('Damage'), '3');
    const original = state().updateCombatants;
    useInitiativeStore.setState({ updateCombatants: () => false });
    await user.click(within(dialog).getByRole('button', { name: 'Apply damage' }));
    expect(screen.getByRole('dialog', { name: 'Area effect' })).toBeVisible();
    useInitiativeStore.setState({ updateCombatants: original });
  });
});
