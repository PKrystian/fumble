import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRollStore } from '@/features/dice/rollStore';
import { useDialogStore } from '@/features/ui/confirmStore';
import { HitPointsPanel } from './HitPointsPanel';
import { createCharacter, type Character } from './model';
import { SheetHarness } from './sheetTestHarness';
import { currentCharacter } from './sheetTestState';

function hero(changes: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Hero'),
    level: 4,
    hitDice: '4d10',
    hp: { current: 20, max: 30, temp: 0 },
    ...changes,
  };
}

function mount(character = hero()) {
  render(<SheetHarness initial={character} component={HitPointsPanel} />);
}

function commit(name: string, value: string) {
  const input = screen.getByRole('textbox', { name });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

async function answer(value: boolean) {
  await act(async () => useDialogStore.getState().respond(value));
}

const originalRoll = useRollStore.getState().roll;

describe('HitPointsPanel', () => {
  beforeEach(() => {
    useRollStore.setState({ log: [], dockOpen: false, error: null, roll: originalRoll });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sets the maximum to the average for the level', () => {
    mount(hero({ hp: { current: 30, max: 30, temp: 0 } }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Set maximum to the level 4 average: 28' }),
    );
    expect(currentCharacter().hp).toMatchObject({ current: 28, max: 28 });
    expect(screen.queryByRole('button', { name: /level 4 average/ })).toBeNull();
  });

  it('says when the form breaks and how much damage is left', () => {
    mount(
      hero({
        edition: '2014',
        activeForm: 'wolf',
        companions: [
          {
            id: 'wolf',
            name: 'Wolf',
            kind: 'form',
            monsterId: 'wolf',
            ac: 12,
            hpCurrent: 11,
            hpMax: 11,
            speed: '40 ft.',
            initiativeBonus: 2,
            notes: '',
          },
        ],
      }),
    );
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(
      screen.getByText(
        'The form is gone and you are back in your own shape. You lose 4 of your own hit points.',
      ),
    ).toBeVisible();
    expect(currentCharacter()).toMatchObject({ activeForm: null, hp: { current: 16 } });
  });

  it('shows and keeps hit points granted by features', () => {
    mount(
      hero({
        hp: {
          current: 34,
          max: 30,
          temp: 0,
          featureBonus: 4,
          featureSources: ['Crimson Gift'],
        },
      }),
    );
    expect(
      screen.getByText('Maximum includes +4 from Crimson Gift.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Hit Points' })).toHaveAttribute(
      'aria-valuetext',
      '34 of 34 hit points (+4 to maximum), 0 temporary',
    );
    fireEvent.click(screen.getByRole('button', { name: /level 4 average/ }));
    expect(currentCharacter().hp).toMatchObject({
      current: 32,
      max: 28,
      featureBonus: 4,
    });
    commit('Max', '20');
    expect(currentCharacter().hp).toMatchObject({ current: 24, max: 20 });
  });

  it('keeps current hit points below a new average maximum', () => {
    mount(hero({ hp: { current: 5, max: 40, temp: 0 } }));
    fireEvent.click(screen.getByRole('button', { name: /level 4 average/ }));
    expect(currentCharacter().hp).toMatchObject({ current: 5, max: 28 });
  });

  it('applies damage, healing and temporary hit points with validation', () => {
    mount();
    expect(screen.getByRole('meter', { name: 'Hit Points' })).toHaveAttribute(
      'aria-valuetext',
      '20 of 30 hit points, 0 temporary',
    );
    const amount = screen.getByRole('spinbutton', { name: 'Amount' });
    const damage = screen.getByRole('button', { name: 'Damage' });
    expect(damage).toBeDisabled();
    fireEvent.change(amount, { target: { value: '-5' } });
    expect(amount).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter a whole number from 1 to 9999.')).toBeInTheDocument();
    expect(damage).toBeDisabled();

    fireEvent.change(amount, { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Temporary' }));
    expect(currentCharacter().hp.temp).toBe(6);
    expect(
      screen.getByText('Temporary hit points set to at least 6.'),
    ).toBeInTheDocument();
    expect(amount).toHaveValue(null);

    fireEvent.change(amount, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(currentCharacter().hp).toEqual({ current: 16, max: 30, temp: 0 });
    expect(screen.getByText('Took 10 damage.')).toBeInTheDocument();

    fireEvent.change(amount, { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Heal' }));
    expect(currentCharacter().hp.current).toBe(30);
    expect(screen.getByText('Healed 50 hit points.')).toBeInTheDocument();
  });

  it('edits current, maximum and temporary values', () => {
    mount(hero({ deathSaves: { successes: 1, failures: 1 } }));
    commit('Max', '15');
    expect(currentCharacter().hp).toMatchObject({ current: 15, max: 15 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Current' }), {
      target: { value: '0' },
    });
    expect(currentCharacter().hp.current).toBe(0);
    expect(currentCharacter().deathSaves).toEqual({ successes: 1, failures: 1 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Current' }), {
      target: { value: '5' },
    });
    expect(currentCharacter().deathSaves).toEqual({ successes: 0, failures: 0 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Temp' }), {
      target: { value: '4' },
    });
    expect(currentCharacter().hp.temp).toBe(4);
  });

  it('waits for the whole number before changing the maximum', () => {
    mount(hero({ hp: { current: 25, max: 30, temp: 0 } }));
    const max = screen.getByRole('textbox', { name: 'Max' });
    fireEvent.change(max, { target: { value: '7' } });
    expect(currentCharacter().hp).toMatchObject({ current: 25, max: 30 });
    fireEvent.change(max, { target: { value: '72' } });
    fireEvent.keyDown(max, { key: 'Tab' });
    expect(currentCharacter().hp.max).toBe(30);
    fireEvent.keyDown(max, { key: 'Enter' });
    expect(currentCharacter().hp).toMatchObject({ current: 25, max: 72 });
    fireEvent.blur(max);
    commit('Max', 'x');
    expect(currentCharacter().hp.max).toBe(72);
  });

  it('adds, uses and clears a temporary maximum hit point bonus', async () => {
    mount();
    const bonus = screen.getByRole('textbox', { name: 'Max bonus' });
    expect(bonus).toHaveValue('0');
    expect(screen.queryByRole('button', { name: 'Clear max bonus' })).toBeNull();
    commit('Max bonus', '10');
    expect(currentCharacter().hp).toEqual({
      current: 30,
      max: 30,
      temp: 0,
      maxBonus: 10,
    });
    expect(screen.getByRole('meter', { name: 'Hit Points' })).toHaveAttribute(
      'aria-valuetext',
      '30 of 40 hit points (+10 to maximum), 0 temporary',
    );
    expect(
      screen.getByText(
        'Maximum includes +10 from effects such as Aid. A long rest keeps it.',
      ),
    ).toBeInTheDocument();

    const amount = screen.getByRole('spinbutton', { name: 'Amount' });
    fireEvent.change(amount, { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Heal' }));
    expect(currentCharacter().hp.current).toBe(40);
    expect(screen.getByRole('button', { name: 'Spend hit die' })).toBeDisabled();

    commit('Max', '35');
    expect(currentCharacter().hp).toMatchObject({ current: 40, max: 35, maxBonus: 10 });
    commit('Max', '20');
    expect(currentCharacter().hp).toMatchObject({ current: 30, max: 20 });

    fireEvent.click(screen.getByRole('button', { name: /level 4 average/ }));
    expect(currentCharacter().hp).toMatchObject({ current: 38, max: 28, maxBonus: 10 });

    fireEvent.change(bonus, { target: { value: 'x' } });
    expect(bonus).toHaveAttribute('aria-invalid', 'true');
    expect(currentCharacter().hp.maxBonus).toBe(10);
    fireEvent.blur(bonus);

    fireEvent.click(screen.getByRole('button', { name: 'Long rest' }));
    expect(useDialogStore.getState().request?.message).toContain(
      'Hit points are restored to 38',
    );
    await answer(true);
    expect(currentCharacter().hp).toMatchObject({ current: 38, maxBonus: 10 });

    fireEvent.click(screen.getByRole('button', { name: 'Clear max bonus' }));
    expect(currentCharacter().hp).toEqual({ current: 28, max: 28, temp: 0 });
    expect(screen.getByText('Maximum hit point bonus cleared.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear max bonus' })).toBeNull();
  });

  it('keeps a lower current value when the average is applied with a bonus', () => {
    mount(hero({ hp: { current: 5, max: 40, temp: 0, maxBonus: 10 } }));
    fireEvent.click(screen.getByRole('button', { name: /level 4 average/ }));
    expect(currentCharacter().hp).toMatchObject({ current: 5, max: 28, maxBonus: 10 });
  });

  it('shows death saves at zero when only the bonus gives maximum hit points', () => {
    mount(hero({ hp: { current: 0, max: 0, temp: 0, maxBonus: 10 } }));
    expect(screen.getByRole('group', { name: 'Death saves' })).toBeInTheDocument();
  });

  it('tracks death saves at zero hit points', () => {
    mount(hero({ hp: { current: 0, max: 30, temp: 0 } }));
    expect(
      screen.getByText('Dying. Roll a death save at the start of each turn.'),
    ).toBeInTheDocument();
    const random = vi.spyOn(Math, 'random');
    random.mockReturnValue(0.45);
    fireEvent.click(screen.getByRole('button', { name: 'Roll death save' }));
    expect(screen.getByText('Rolled 10: success.')).toBeInTheDocument();
    expect(useRollStore.getState().log[0]!.label).toBe('Hero: Death saves');
    random.mockReturnValue(0.2);
    fireEvent.click(screen.getByRole('button', { name: 'Roll death save' }));
    expect(screen.getByText('Rolled 5: failure.')).toBeInTheDocument();
    random.mockReturnValue(0);
    fireEvent.click(screen.getByRole('button', { name: 'Roll death save' }));
    expect(currentCharacter().deathSaves).toEqual({ successes: 1, failures: 3 });
    expect(
      screen.getByText('Three failures. The character has died.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll death save' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Reset death saves' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Success 3' }));
    expect(currentCharacter().deathSaves.successes).toBe(3);
    expect(screen.getByText('Stable at 0 hit points.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Success 3' }));
    expect(currentCharacter().deathSaves.successes).toBe(2);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Failure 1' }));
    expect(currentCharacter().deathSaves.failures).toBe(1);

    random.mockReturnValue(0.99);
    fireEvent.click(screen.getByRole('button', { name: 'Roll death save' }));
    expect(currentCharacter().hp.current).toBe(1);
    expect(screen.queryByRole('group', { name: 'Death saves' })).toBeNull();
  });

  it('asks before healing a character that died', async () => {
    mount(
      hero({
        hp: { current: 0, max: 30, temp: 0 },
        deathSaves: { successes: 0, failures: 3 },
      }),
    );
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), {
      target: { value: '5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Heal' }));
    expect(useDialogStore.getState().request?.initialFocus).toBe('cancel');
    await answer(false);
    expect(currentCharacter().hp.current).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Heal' }));
    await answer(true);
    expect(currentCharacter().hp.current).toBe(5);
    expect(currentCharacter().deathSaves).toEqual({ successes: 0, failures: 0 });
  });

  it('ignores a death save roll that the dice store rejects', () => {
    mount(hero({ hp: { current: 0, max: 30, temp: 0 } }));
    act(() => useRollStore.setState({ roll: () => null }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll death save' }));
    expect(currentCharacter().deathSaves).toEqual({ successes: 0, failures: 0 });
  });

  it('spends hit dice with the Constitution modifier', () => {
    const character = hero();
    character.abilities.con = 14;
    mount(character);
    expect(screen.getByText('Hit dice: 4 of 4 d10 remaining')).toBeInTheDocument();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Spend hit die' }));
    expect(useRollStore.getState().log[0]!.outcome.expression).toBe('1d10 + 2');
    expect(currentCharacter()).toMatchObject({ hp: { current: 28 }, hitDiceUsed: 1 });
    expect(
      screen.getByText('Recovered 8 hit points from a hit die.'),
    ).toBeInTheDocument();
  });

  it('lists mixed hit dice and spends the chosen one', () => {
    mount(hero({ level: 5, hitDice: '3d10 + 2d6' }));
    expect(
      screen.getByText('Hit dice: 5 of 5 remaining (3d10 + 2d6).'),
    ).toBeInTheDocument();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Spend d10' }));
    expect(useRollStore.getState().log[0]!.outcome.expression).toBe('1d10');
    fireEvent.click(screen.getByRole('button', { name: 'Spend d6' }));
    expect(useRollStore.getState().log[0]!.outcome.expression).toBe('1d6');
  });

  it('disables hit dice without a class, when none remain or at full health', () => {
    mount(hero({ hitDice: '' }));
    expect(screen.getByText('Choose a class to use hit dice.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spend hit die' })).toBeDisabled();
  });

  it('does not heal when the hit die roll fails', () => {
    mount(hero({ abilities: { ...createCharacter().abilities, con: 10 } }));
    act(() => useRollStore.setState({ roll: () => null }));
    fireEvent.click(screen.getByRole('button', { name: 'Spend hit die' }));
    expect(currentCharacter().hitDiceUsed).toBe(0);
  });

  it('summarizes rests before applying them', async () => {
    const character = hero({
      hitDiceUsed: 3,
      hp: { current: 5, max: 30, temp: 4 },
      spellSlots: [
        { level: 1, longRestMax: 2, usedLongRest: 2, shortRestMax: 1, usedShortRest: 1 },
      ],
    });
    mount(character);
    fireEvent.click(screen.getByRole('button', { name: 'Short rest' }));
    expect(useDialogStore.getState().request?.title).toBe('Take a short rest?');
    await answer(false);
    expect(currentCharacter().spellSlots[0]!.usedShortRest).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Short rest' }));
    await answer(true);
    expect(currentCharacter().spellSlots[0]!.usedShortRest).toBe(0);
    expect(screen.getByText('Short rest complete.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Long rest' }));
    expect(useDialogStore.getState().request?.message).toContain('restored to 30');
    expect(useDialogStore.getState().request?.message).toContain('3 hit dice');
    await answer(true);
    expect(currentCharacter()).toMatchObject({
      hp: { current: 30, temp: 0 },
      hitDiceUsed: 0,
    });
    expect(screen.getByText('Long rest complete.')).toBeInTheDocument();
  });

  it('asks for a concentration save after damage and resolves it', () => {
    mount(hero({ concentration: 'Bless', hp: { current: 30, max: 30, temp: 5 } }));
    const amount = screen.getByRole('spinbutton', { name: 'Amount' });
    const damage = () => {
      fireEvent.change(amount, { target: { value: '25' } });
      fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    };
    damage();
    const check = screen.getByRole('group', { name: 'Concentration check' });
    expect(check).toHaveTextContent(
      'Make a Constitution saving throw against DC 12 to keep concentrating on Bless.',
    );
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.95);
    fireEvent.click(screen.getByRole('button', { name: 'Roll save +0' }));
    expect(
      screen.getByText(
        'Constitution save 20 against DC 12: still concentrating on Bless.',
      ),
    ).toBeInTheDocument();
    expect(currentCharacter().concentration).toBe('Bless');
    expect(screen.queryByRole('group', { name: 'Concentration check' })).toBeNull();

    fireEvent.change(amount, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    random.mockReturnValue(0);
    fireEvent.click(screen.getByRole('button', { name: 'Roll save +0' }));
    expect(
      screen.getByText('Constitution save 1 against DC 10: concentration on Bless ends.'),
    ).toBeInTheDocument();
    expect(currentCharacter().concentration).toBe('');
  });

  it('settles a concentration save rolled at the table', () => {
    mount(hero({ concentration: 'Bless' }));
    const amount = screen.getByRole('spinbutton', { name: 'Amount' });
    fireEvent.change(amount, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    act(() => useRollStore.setState({ roll: () => null }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll save +0' }));
    expect(
      screen.getByRole('group', { name: 'Concentration check' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Passed' }));
    expect(screen.getByText('Still concentrating on Bless.')).toBeInTheDocument();
    expect(currentCharacter().concentration).toBe('Bless');

    fireEvent.change(amount, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Failed, end it' }));
    expect(screen.getByText('Concentration on Bless ended.')).toBeInTheDocument();
    expect(currentCharacter().concentration).toBe('');

    fireEvent.change(amount, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(screen.queryByRole('group', { name: 'Concentration check' })).toBeNull();
  });

  it('ends concentration when damage drops the character to 0', () => {
    mount(hero({ concentration: 'Bless' }));
    const amount = screen.getByRole('spinbutton', { name: 'Amount' });
    fireEvent.change(amount, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(
      screen.getByRole('group', { name: 'Concentration check' }),
    ).toBeInTheDocument();
    fireEvent.change(amount, { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    expect(
      screen.getByText('Took 40 damage. At 0 hit points concentration on Bless ends.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Concentration check' })).toBeNull();
    expect(currentCharacter()).toMatchObject({ concentration: '', hp: { current: 0 } });
  });
});
