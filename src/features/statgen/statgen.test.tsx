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
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { useDialogStore } from '@/features/ui/confirmStore';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  backgroundAbilities,
  clearBackgroundOptions,
  loadBackgroundOptions,
} from './backgrounds';
import {
  assignValue,
  backgroundBonus,
  baseScores,
  canRaise,
  completeScores,
  defaultStatgen,
  fill,
  isStatgenBackup,
  isStatgenData,
  pointBuySpent,
  rollScore,
  rollScores,
  STATGEN_KEY,
  totalScores,
  type StatgenData,
} from './model';
import { StatgenImport } from './StatgenImport';
import { StatgenPage } from './StatgenPage';
import { useStatgenStore } from './store';

const mocks = vi.hoisted(() => ({
  fail: false,
  deferred: false,
  pending: [] as Array<() => void>,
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
            new Promise((resolve, reject) => {
              const finish = () =>
                mocks.fail ? reject(new Error('offline')) : resolve(generatedItems(id));
              if (mocks.deferred) mocks.pending.push(finish);
              else finish();
            }),
        }
      );
    },
  };
});

function sequence(values: number[]) {
  let index = 0;
  return () => values[index++ % values.length]!;
}

const sides6 = (face: number) => (face - 1) / 6 + 0.01;

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

function mountPage(path = '/stat-generator') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/stat-generator" element={<StatgenPage />} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const state = () => useStatgenStore.getState();
const row = (name: string) => screen.getByRole('listitem', { name });

beforeEach(() => {
  localStorage.clear();
  useStatgenStore.setState(defaultStatgen());
  mocks.fail = false;
  mocks.deferred = false;
  mocks.pending = [];
  clearBackgroundOptions();
  useCharacterStore.setState({ characters: {}, order: [] });
});

describe('statgen model', () => {
  it('rolls dice, drops the lowest, and rerolls ones once', () => {
    const settings = { ...defaultStatgen().roll };
    expect(
      rollScore(settings, sequence([sides6(1), sides6(4), sides6(6), sides6(3)])),
    ).toEqual({ rolls: [1, 4, 6, 3], dropped: [0], total: 13 });
    expect(
      rollScore(
        { ...settings, rerollOnes: true, drop: 2, bonus: 1 },
        sequence([sides6(1), sides6(2), sides6(5), sides6(5), sides6(5)]),
      ),
    ).toEqual({ rolls: [2, 5, 5, 5], dropped: [0, 1], total: 11 });
    expect(rollScores({ ...settings, count: 7 })).toHaveLength(7);
  });

  it('swaps assigned values between abilities', () => {
    const assign = assignValue(fill(null), 'str', 0);
    const next = assignValue({ ...assign, dex: 1 }, 'dex', 0);
    expect(next.str).toBe(1);
    expect(next.dex).toBe(0);
    expect(assignValue(next, 'str', null).str).toBeNull();
    expect(assignValue(next, 'con', 2).con).toBe(2);
  });

  it('prices point buy and limits raises to the budget', () => {
    const scores = { ...fill(8), str: 15, dex: 15, con: 15 };
    expect(pointBuySpent(scores)).toBe(27);
    expect(canRaise(scores, 'int', 27)).toBe(false);
    expect(canRaise(scores, 'int', 28)).toBe(true);
    expect(canRaise(scores, 'str', 99)).toBe(false);
  });

  it('adds background and other bonuses to the base scores', () => {
    const data: StatgenData = {
      ...defaultStatgen(),
      method: 'array',
      arrayAssign: { str: 0, dex: 1, con: 2, int: 3, wis: 4, cha: 5 },
      background: {
        id: 'soldier',
        abilities: ['str', 'dex', 'con'],
        mode: 'split',
        plus2: 'str',
        plus1: 'con',
      },
      bonus: { ...fill(0), cha: 1, wis: -20 },
    };
    expect(totalScores(data)).toEqual({
      str: 17,
      dex: 14,
      con: 14,
      int: 12,
      wis: 1,
      cha: 9,
    });
    expect(completeScores(data)).not.toBeNull();
    expect(
      completeScores({ ...data, arrayAssign: { ...data.arrayAssign, str: null } }),
    ).toBeNull();
    expect(baseScores({ ...data, method: 'rolled' }).str).toBeNull();
    expect(baseScores({ ...data, method: 'manual' }).str).toBe(10);
    expect(baseScores({ ...data, method: 'pointbuy' }).str).toBe(8);
    expect(backgroundBonus({ ...data.background!, mode: 'spread' })).toEqual({
      ...fill(0),
      str: 1,
      dex: 1,
      con: 1,
    });
    expect(backgroundBonus({ ...data.background!, plus2: 'wis', plus1: 'wis' })).toEqual(
      fill(0),
    );
    expect(backgroundBonus({ ...data.background!, plus2: null, plus1: null })).toEqual(
      fill(0),
    );
    expect(backgroundBonus(null)).toEqual(fill(0));
  });

  it('validates stored generator data', () => {
    const data = defaultStatgen();
    expect(isStatgenData(data)).toBe(true);
    expect(isStatgenBackup({ state: data, version: 1 })).toBe(true);
    expect(isStatgenBackup({ state: data, version: 2 })).toBe(false);
    expect(isStatgenBackup(null)).toBe(false);
    const rolled = { rolls: [3, 4, 5, 6], dropped: [0], total: 15 };
    expect(
      isStatgenData({
        ...data,
        rolled: [rolled],
        rolledAssign: { ...fill(null), str: 0 },
      }),
    ).toBe(true);
    for (const broken of [
      null,
      { ...data, method: 'other' },
      { ...data, roll: { ...data.roll, drop: 4 } },
      { ...data, rolledAssign: { ...fill(null), str: 0 } },
      { ...data, arrayAssign: { ...fill(null), str: 0, dex: 0 } },
      { ...data, arrayAssign: { ...fill(null), str: 6 } },
      { ...data, arrayAssign: [] },
      { ...data, rolled: [{ ...rolled, dropped: [9] }] },
      { ...data, rolled: [{ ...rolled, rolls: [] }] },
      { ...data, pointBuy: { ...data.pointBuy, str: 16 } },
      { ...data, manual: { ...data.manual, cha: 31 } },
      { ...data, bonus: { ...data.bonus, cha: 1.5 } },
      { ...data, budget: 100 },
      { ...data, background: { id: '', abilities: ['str'], mode: 'split' } },
      { ...data, background: 'x' },
      ...[
        { id: 'x'.repeat(201), abilities: ['str'] },
        { id: 'x', abilities: [] },
        { id: 'x', abilities: 'str' },
        { id: 1, abilities: ['str'] },
        { id: 'x', abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha', 'str'] },
        { id: 'x', abilities: ['str'], plus1: 'luck' },
      ].map((background) => ({
        ...data,
        background: { mode: 'split', plus2: null, plus1: null, ...background },
      })),
      {
        ...data,
        background: {
          id: 'x',
          abilities: ['str', 'luck'],
          mode: 'split',
          plus2: null,
          plus1: null,
        },
      },
      {
        ...data,
        background: {
          id: 'x',
          abilities: ['str'],
          mode: 'odd',
          plus2: null,
          plus1: null,
        },
      },
      {
        ...data,
        background: {
          id: 'x',
          abilities: ['str'],
          mode: 'split',
          plus2: 'luck',
          plus1: null,
        },
      },
    ])
      expect(isStatgenData(broken)).toBe(false);
  });

  it('reads the abilities of backgrounds', async () => {
    expect(backgroundAbilities('Choose from Strength, Dexterity, strength')).toEqual([
      'str',
      'dex',
    ]);
    const options = await loadBackgroundOptions('en');
    expect(loadBackgroundOptions('en')).toBe(loadBackgroundOptions('en'));
    expect(options.find((item) => item.id === 'soldier')?.abilities).toEqual([
      'str',
      'dex',
      'con',
    ]);
    expect(options.every((item) => item.abilities.length === 3)).toBe(true);
  });
});

describe('statgen store', () => {
  it('clamps values and keeps drops below the dice count', () => {
    state().setRoll({ ...state().roll, dice: 2, drop: 3 });
    expect(state().roll.drop).toBe(1);
    state().setBudget(500);
    expect(state().budget).toBe(99);
    state().setManual('str', 40);
    expect(state().manual.str).toBe(30);
    state().setBonus('dex', -40);
    expect(state().bonus.dex).toBe(-10);
    state().lower('str');
    expect(state().pointBuy.str).toBe(8);
    state().setBudget(0);
    state().raise('str');
    expect(state().pointBuy.str).toBe(8);
  });

  it('resets the current method or everything', () => {
    state().rollAll();
    state().assignRolled('str', 0);
    state().assignArray('str', 0);
    state().setBudget(30);
    state().setManual('str', 18);
    state().setBonus('str', 2);
    state().setMethod('rolled');
    state().resetMethod();
    expect(state().rolled).toEqual([]);
    expect(state().arrayAssign.str).toBe(0);
    state().setMethod('array');
    state().resetMethod();
    expect(state().arrayAssign.str).toBeNull();
    state().setMethod('pointbuy');
    state().resetMethod();
    expect(state().budget).toBe(27);
    state().setMethod('manual');
    state().resetMethod();
    expect(state().manual.str).toBe(10);
    state().resetAll();
    expect(state().bonus.str).toBe(0);
    expect(state().method).toBe('manual');
  });

  it('rehydrates valid data and ignores broken data', async () => {
    localStorage.setItem(
      STATGEN_KEY,
      JSON.stringify({ state: { ...defaultStatgen(), budget: 40 }, version: 1 }),
    );
    await useStatgenStore.persist.rehydrate();
    expect(state().budget).toBe(40);
    localStorage.setItem(
      STATGEN_KEY,
      JSON.stringify({ state: { budget: 'x' }, version: 1 }),
    );
    await useStatgenStore.persist.rehydrate();
    expect(state().budget).toBe(27);
  });
});

describe('statgen page', () => {
  it('rolls scores and assigns them to abilities', () => {
    mountPage();
    expect(screen.getByText('No scores rolled yet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Use on a character' })).toBeDisabled();
    expect(screen.getByText('Abilities without a score: 6.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bonus'), { target: { value: '1' } });
    expect(screen.getByText('4d6, drop 1 lowest +1')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bonus'), { target: { value: '-1' } });
    expect(screen.getByText('4d6, drop 1 lowest -1')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bonus'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Dice per score'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Die sides'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('Drop lowest'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Scores'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reroll ones once' }));
    expect(state().roll).toEqual({
      dice: 3,
      sides: 8,
      drop: 0,
      bonus: 0,
      count: 7,
      rerollOnes: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Roll scores' }));
    expect(state().rolled).toHaveLength(7);
    expect(screen.getByText('Roll 7')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll again' })).toBeInTheDocument();
    act(() =>
      useStatgenStore.setState({
        roll: { ...state().roll, dice: 2, drop: 1 },
        rolled: [{ rolls: [2, 5], dropped: [0], total: 5 }, ...state().rolled.slice(1)],
      }),
    );
    expect(screen.getAllByTitle('Dropped')[0]).toHaveTextContent('2');

    const str = within(row('Strength')).getByRole('combobox', { name: 'Base Strength' });
    fireEvent.change(str, { target: { value: '0' } });
    expect(state().rolledAssign.str).toBe(0);
    const dex = within(row('Dexterity')).getByRole('combobox');
    expect(within(dex).getByRole('option', { name: '5 (now STR)' })).toBeInTheDocument();
    fireEvent.change(dex, { target: { value: '0' } });
    expect(state().rolledAssign).toMatchObject({ dex: 0, str: null });
    fireEvent.change(dex, { target: { value: '' } });
    expect(state().rolledAssign.dex).toBeNull();
  });

  it('assigns the standard array, adds background bonuses, and applies to a character', async () => {
    const hero = { ...createCharacter(), name: 'Tor' };
    const other = { ...createCharacter(), name: ' ' };
    useCharacterStore.setState({
      characters: { [hero.id]: hero, [other.id]: other },
      order: [hero.id, other.id],
    });
    mountPage('/stat-generator?method=array');
    expect(screen.getByRole('tab', { name: 'Standard array' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    [
      'Strength',
      'Dexterity',
      'Constitution',
      'Intelligence',
      'Wisdom',
      'Charisma',
    ].forEach((name, index) =>
      fireEvent.change(within(row(name)).getByRole('combobox'), {
        target: { value: String(index) },
      }),
    );
    expect(
      screen.getByText('Sum of scores: 72, sum of modifiers: +5.'),
    ).toBeInTheDocument();

    const select = await screen.findByRole('combobox', { name: 'Background' });
    fireEvent.change(select, { target: { value: 'soldier' } });
    expect(state().background).toMatchObject({ plus2: 'str', plus1: 'dex' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Ability with +2' }), {
      target: { value: 'dex' },
    });
    expect(state().background).toMatchObject({ plus2: 'dex', plus1: 'str' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Ability with +2' }), {
      target: { value: 'con' },
    });
    expect(state().background).toMatchObject({ plus2: 'con', plus1: 'str' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Ability with +1' }), {
      target: { value: 'dex' },
    });
    expect(within(row('Constitution')).getAllByText('+2')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: '+1 to all three' }));
    expect(
      screen.queryByRole('combobox', { name: 'Ability with +2' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+2 and +1' }));
    fireEvent.change(
      within(row('Strength')).getByRole('textbox', { name: 'Other bonus to Strength' }),
      { target: { value: '6' } },
    );
    expect(within(row('Strength')).getByText('Above 20')).toBeInTheDocument();
    fireEvent.change(
      within(row('Strength')).getByRole('textbox', { name: 'Other bonus to Strength' }),
      { target: { value: '0' } },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Use on a character' }));
    const dialog = screen.getByRole('dialog', { name: 'Use the generated scores' });
    const character = within(dialog).getByRole('combobox', { name: 'Character' });
    expect(
      within(character).getByRole('option', { name: 'Unnamed' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('The ability scores of Tor will be replaced.'),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace scores' }));
    expect(useCharacterStore.getState().characters[hero.id]!.abilities).toEqual({
      str: 15,
      dex: 15,
      con: 15,
      int: 12,
      wis: 10,
      cha: 8,
    });
    expect(screen.getByText('Scores saved for Tor.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the character' })).toHaveAttribute(
      'href',
      `/character/${hero.id}/`,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Use on a character' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Character' }), {
      target: { value: other.id },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.change(select, { target: { value: '' } });
    expect(state().background).toBeNull();
  });

  it('keeps a stored background missing from the list', async () => {
    useStatgenStore.setState({
      background: {
        id: 'gone',
        abilities: ['str', 'dex', 'con'],
        mode: 'spread',
        plus2: null,
        plus1: null,
      },
    });
    mountPage('/stat-generator?method=manual');
    expect(await screen.findByRole('option', { name: 'gone' })).toBeInTheDocument();
    expect(within(row('Strength')).getByText('+1')).toBeInTheDocument();
  });

  it('buys points and edits manual scores', () => {
    mountPage('/stat-generator?method=pointbuy');
    expect(screen.getByText('Points left: 27 of 27')).toBeInTheDocument();
    const raise = screen.getByRole('button', { name: 'Raise Strength' });
    for (let index = 0; index < 7; index++) fireEvent.click(raise);
    expect(raise).toBeDisabled();
    expect(within(row('Strength')).getByText('Cost 9')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lower Strength' }));
    expect(state().pointBuy.str).toBe(14);
    fireEvent.change(screen.getByLabelText('Point budget'), { target: { value: '0' } });
    expect(screen.getByText('Points left: -7 of 0')).toHaveClass('text-ember-400');

    fireEvent.click(screen.getByRole('tab', { name: 'Manual' }));
    expect(screen.getByTestId('location')).toHaveTextContent('method=manual');
    fireEvent.change(screen.getByRole('textbox', { name: 'Base Charisma' }), {
      target: { value: '17' },
    });
    expect(state().manual.cha).toBe(17);
    expect(state().method).toBe('manual');
  });

  it('moves between methods with the keyboard and resets after confirming', async () => {
    mountPage('/stat-generator?method=nope');
    const rolled = screen.getByRole('tab', { name: 'Roll dice' });
    fireEvent.keyDown(rolled, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Standard array' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Standard array' }), {
      key: 'ArrowLeft',
    });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Roll dice' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Manual' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Manual' }), { key: 'Home' });
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Roll dice' }), { key: 'x' });
    expect(screen.getByRole('tab', { name: 'Roll dice' })).toHaveFocus();

    state().rollAll();
    fireEvent.click(screen.getByRole('button', { name: 'Reset method' }));
    act(() => useDialogStore.getState().request!.resolve(false));
    await waitFor(() => expect(state().rolled).toHaveLength(6));
    fireEvent.click(screen.getByRole('button', { name: 'Reset method' }));
    act(() => useDialogStore.getState().request!.resolve(true));
    await waitFor(() => expect(state().rolled).toHaveLength(0));
  });

  it('ignores background results that arrive after leaving the page', async () => {
    for (const fail of [false, true]) {
      clearBackgroundOptions();
      mocks.deferred = true;
      mocks.fail = fail;
      mountPage('/stat-generator?method=manual');
      cleanup();
      mocks.pending.splice(0).forEach((finish) => finish());
      await Promise.resolve();
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('handles stored backgrounds without chosen abilities', async () => {
    useStatgenStore.setState({
      background: {
        id: 'gone',
        abilities: ['str'],
        mode: 'split',
        plus2: null,
        plus1: 'str',
      },
    });
    mountPage('/stat-generator?method=manual');
    const plus2 = await screen.findByRole('combobox', { name: 'Ability with +2' });
    expect(plus2).toHaveValue('str');
    fireEvent.change(plus2, { target: { value: 'str' } });
    expect(state().background).toMatchObject({ plus2: 'str', plus1: null });
    expect(
      within(screen.getByRole('combobox', { name: 'Ability with +1' })).queryAllByRole(
        'option',
      ),
    ).toHaveLength(0);
  });

  it('offers a retry when backgrounds cannot be loaded', async () => {
    mocks.fail = true;
    mountPage('/stat-generator?method=manual');
    const retry = await screen.findByRole('button', { name: 'Try again' });
    mocks.fail = false;
    fireEvent.click(retry);
    expect(
      await screen.findByRole('combobox', { name: 'Background' }),
    ).toBeInTheDocument();
  });

  it('explains that there are no characters yet', () => {
    useStatgenStore.setState({ method: 'manual' });
    mountPage();
    fireEvent.click(screen.getByRole('button', { name: 'Use on a character' }));
    expect(
      screen.getByText('There are no characters in this browser yet.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace scores' })).toBeDisabled();
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('skips characters missing from the stored order', () => {
    const hero = { ...createCharacter(), name: 'Tor' };
    useCharacterStore.setState({
      characters: { [hero.id]: hero },
      order: ['ghost', hero.id],
    });
    useStatgenStore.setState({ method: 'manual' });
    mountPage();
    fireEvent.click(screen.getByRole('button', { name: 'Use on a character' }));
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });

  it('follows changes made in another tab', async () => {
    localStorage.setItem(
      STATGEN_KEY,
      JSON.stringify({ state: { ...defaultStatgen(), budget: 33 }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: STATGEN_KEY }));
    await waitFor(() => expect(state().budget).toBe(33));
  });
});

describe('statgen import on the character sheet', () => {
  it('points to the generator when scores are missing', () => {
    const character = createCharacter();
    render(
      <MemoryRouter>
        <StatgenImport character={character} apply={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'From the generator' }));
    expect(
      screen.getByRole('link', { name: 'Open the Ability Score Generator' }),
    ).toHaveAttribute('href', '/stat-generator/');
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[1]!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'From the generator' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('applies the generated scores and undoes the change', () => {
    useStatgenStore.setState({ method: 'manual', manual: { ...fill(10), str: 16 } });
    const character = { ...createCharacter(), name: 'Tor' };
    const apply = vi.fn();
    render(
      <MemoryRouter>
        <StatgenImport character={character} apply={apply} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'From the generator' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('combobox')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace scores' }));
    expect(apply).toHaveBeenLastCalledWith({ ...fill(10), str: 16 });
    expect(screen.getByText('Scores taken from the generator.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'From the generator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(apply).toHaveBeenLastCalledWith(character.abilities);
    expect(
      screen.queryByText('Scores taken from the generator.'),
    ).not.toBeInTheDocument();
  });
});
