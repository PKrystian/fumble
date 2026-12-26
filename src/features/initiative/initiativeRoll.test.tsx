import { characterCombatant, characterInitiativeMode } from './characterCombatant';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import type { MonsterEntry } from '@/data/compendium/types';
import { createCharacter } from '@/features/character/model';
import { useCharacterStore } from '@/features/character/store';
import { EncounterTransfer } from '@/features/dm/EncounterTransfer';
import { encounterCreature, isSavedEncounter } from '@/features/dm/encounterModel';
import { BestiaryInitiativeAction } from './BestiaryInitiativeDialog';
import { CombatantForm } from './CombatantForm';
import { InitiativeRollDialog } from './InitiativeRollDialog';
import { InitiativeTrackerPage } from './InitiativeTrackerPage';
import { grantsInitiativeAdvantage, rollInitiative, signed } from './initiativeRoll';
import {
  INITIATIVE_KEY,
  compactCombatant,
  parseStoredInitiative,
  serializeInitiative,
  type Combatant,
  type NewCombatant,
} from './model';
import { useInitiativeStore } from './store';

const base: NewCombatant = {
  name: 'Goblin',
  initiative: 12,
  ac: 15,
  hpCurrent: 7,
  hpMax: 7,
  conditions: '',
  isPlayer: false,
};

function stored(combatants: Combatant[]) {
  localStorage.setItem(
    INITIATIVE_KEY,
    serializeInitiative({ combatants, round: 0, turnId: null }),
  );
  useInitiativeStore.getState().reloadStored();
}

function dice(...values: number[]) {
  const queue = values.map((value) => (value - 1) / 20 + 0.001);
  return vi.spyOn(Math, 'random').mockImplementation(() => queue.shift() ?? 0);
}

beforeEach(() => {
  localStorage.removeItem(INITIATIVE_KEY);
  useInitiativeStore.getState().reloadStored();
  useCharacterStore.setState({ characters: {}, order: [] });
});

afterEach(() => vi.restoreAllMocks());

describe('initiative rolls', () => {
  it('keeps the higher or lower d20 and formats modifiers', () => {
    dice(4, 17, 4, 17, 9);
    expect(rollInitiative(2, 'advantage')).toEqual({
      dice: [4, 17],
      kept: 17,
      bonus: 2,
      total: 19,
      mode: 'advantage',
    });
    expect(rollInitiative(-1, 'disadvantage')).toMatchObject({ kept: 4, total: 3 });
    expect(rollInitiative(0, 'normal')).toMatchObject({ dice: [9], total: 9 });
    expect(signed(3)).toBe('+3');
    expect(signed(0)).toBe('+0');
    expect(signed(-2)).toBe('-2');
  });

  it('finds unconditional advantage in features and the Invisible condition', () => {
    expect(
      grantsInitiativeAdvantage(
        'Your instincts are so honed that you have Advantage on Initiative rolls.',
      ),
    ).toBe(true);
    expect(grantsInitiativeAdvantage('Masz przewagę w rzutach na inicjatywę.')).toBe(
      true,
    );
    expect(
      grantsInitiativeAdvantage('While raging, you have advantage on initiative rolls.'),
    ).toBe(false);
    const hero = createCharacter('Hero');
    expect(characterInitiativeMode(hero)).toBe('normal');
    expect(characterInitiativeMode({ ...hero, conditionIds: ['invisible'] })).toBe(
      'advantage',
    );
    expect(
      characterInitiativeMode({
        ...hero,
        features: [
          {
            id: 'feral',
            name: 'Feral Instinct',
            source: '',
            notes: 'You have advantage on initiative rolls.',
          },
        ],
      }),
    ).toBe('advantage');
    const t = (key: string) => key;
    const poisoned = characterCombatant(
      { ...hero, conditionIds: ['poisoned'], exhaustion: 2 },
      t,
    );
    expect(poisoned).toMatchObject({
      initiativeMode: 'disadvantage',
      initiativeBonus: -4,
      saves: { str: -4 },
    });
    expect(
      characterInitiativeMode({ ...hero, edition: '2014', conditionIds: ['invisible'] }),
    ).toBe('normal');
  });

  it('stores only a real modifier and a non-normal roll mode', () => {
    expect(
      compactCombatant({ ...base, initiativeBonus: null, initiativeMode: 'normal' }),
    ).toEqual(base);
    expect(
      compactCombatant({ ...base, initiativeBonus: 0, initiativeMode: 'disadvantage' }),
    ).toEqual({ ...base, initiativeBonus: 0, initiativeMode: 'disadvantage' });
    const row = { ...base, id: 'a' };
    const read = (value: Record<string, unknown>) =>
      parseStoredInitiative(
        JSON.stringify({
          state: { combatants: [{ ...row, ...value }], round: 0, turnId: null },
          version: 2,
        }),
      );
    expect(read({ initiativeBonus: 3, initiativeMode: 'advantage' })?.combatants).toEqual(
      [{ ...row, initiativeBonus: 3, initiativeMode: 'advantage' }],
    );
    expect(read({ initiativeBonus: null, initiativeMode: 'normal' })?.combatants).toEqual(
      [row],
    );
    expect(read({ initiativeBonus: 1.5 })).toBeNull();
    expect(read({ initiativeBonus: 101 })).toBeNull();
    expect(read({ initiativeMode: 'elven' })).toBeNull();
  });

  it('updates several participants at once and rejects unknown ids', () => {
    stored([
      { ...base, id: 'a' },
      { ...base, id: 'b', initiativeBonus: 2 },
    ]);
    const store = useInitiativeStore.getState();
    expect(store.updateCombatants({})).toBe(false);
    expect(store.updateCombatants({ a: { initiative: 3 }, missing: {} })).toBe(false);
    expect(
      store.updateCombatants({
        a: { initiative: 3, initiativeMode: 'advantage' },
        b: { initiativeBonus: null },
      }),
    ).toBe(true);
    expect(useInitiativeStore.getState().combatants).toEqual([
      { ...base, id: 'a', initiative: 3, initiativeMode: 'advantage' },
      { ...base, id: 'b' },
    ]);
  });
});

describe('initiative form', () => {
  it('shifts a fixed score with advantage and rolls two d20s', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(() => true);
    render(
      <MemoryRouter>
        <CombatantForm
          mode="preview"
          initial={{ ...base, initiativeBonus: 2 }}
          onSubmit={onSubmit}
        />
      </MemoryRouter>,
    );
    const score = screen.getByLabelText('Initiative');
    const mode = screen.getByLabelText('Initiative roll');
    expect(screen.getByRole('status')).toHaveTextContent('Fixed initiative score');
    await user.selectOptions(mode, 'advantage');
    expect(score).toHaveValue('17');
    await user.selectOptions(mode, 'disadvantage');
    expect(score).toHaveValue('7');
    await user.clear(score);
    await user.type(score, '9');
    await user.selectOptions(mode, 'advantage');
    expect(score).toHaveValue('9');
    expect(screen.queryByRole('status')).toBeNull();
    dice(6, 15);
    await user.click(screen.getByRole('button', { name: 'Roll initiative' }));
    expect(score).toHaveValue('17');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Initiative result: 17 (Advantage, d20: 6, 15, kept 15, modifier +2)',
    );
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        initiative: 17,
        initiativeBonus: 2,
        initiativeMode: 'advantage',
      }),
      1,
    );
  });

  it('blocks rolling and saving with an invalid modifier and resets after adding', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(() => true);
    render(
      <MemoryRouter>
        <CombatantForm onSubmit={onSubmit} />
      </MemoryRouter>,
    );
    await user.type(screen.getByLabelText('Name'), 'Orc');
    dice(7);
    await user.click(screen.getByRole('button', { name: 'Roll initiative' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Initiative result: 7 (d20: 7, modifier +0)',
    );
    await user.clear(screen.getByLabelText('Initiative'));
    const bonus = screen.getByLabelText('Initiative modifier');
    await user.type(bonus, '200');
    await user.click(screen.getByRole('button', { name: 'Roll initiative' }));
    expect(bonus).toHaveFocus();
    expect(bonus).toHaveAccessibleDescription(
      'Enter a whole number from -100 to 100, or leave this blank.',
    );
    expect(screen.getByLabelText('Initiative')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(bonus).toHaveFocus();
    await user.clear(bonus);
    await user.type(bonus, '-1');
    await user.selectOptions(screen.getByLabelText('Initiative roll'), 'disadvantage');
    await user.type(screen.getByLabelText('Initiative'), 'x');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByLabelText('Initiative')).toHaveFocus();
    await user.clear(screen.getByLabelText('Initiative'));
    dice(12);
    await user.click(screen.getByRole('button', { name: 'Roll initiative' }));
    await user.selectOptions(screen.getByLabelText('Initiative roll'), 'normal');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ initiativeBonus: -1, initiativeMode: 'normal' }),
      1,
    );
    expect(screen.getByLabelText('Initiative modifier')).toHaveValue('');
    expect(screen.getByLabelText('Initiative roll')).toHaveValue('normal');
  });

  it('preselects advantage for an invisible character', async () => {
    const user = userEvent.setup();
    const hero = {
      ...createCharacter('Shade'),
      conditionIds: ['invisible' as const],
      exhaustion: 2,
      conditions: 'Cursed',
      abilities: { str: 10, dex: 14, con: 12, int: 10, wis: 8, cha: 10 },
      savingThrowProficiencies: ['dex' as const],
    };
    useCharacterStore.setState({ characters: { [hero.id]: hero }, order: [hero.id] });
    render(
      <MemoryRouter>
        <InitiativeTrackerPage />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Add from roster' }));
    await user.click(screen.getByRole('button', { name: /Shade/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText('Initiative roll')).toHaveValue('advantage');
    expect(within(dialog).getByLabelText('Initiative modifier')).toHaveValue('-2');
    expect(within(dialog).getByLabelText('Notes')).toHaveValue('Exhaustion 2, Cursed');
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(useInitiativeStore.getState().combatants[0]).toMatchObject({
      conditionIds: ['invisible'],
      saves: { str: -4, dex: 0, con: -3, int: -4, wis: -5, cha: -4 },
    });
  });

  it('adds a stat block creature with its advantage', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BestiaryInitiativeAction
          monster={
            {
              name: 'Decaton',
              initiative: '+1 (11)',
              dex: 12,
              hp: '93',
              ac: '15',
              traits: [
                {
                  name: 'Ready',
                  entries: ['The decaton has advantage on initiative rolls.'],
                },
              ],
            } as MonsterEntry
          }
          onAdded={vi.fn()}
        />
      </MemoryRouter>,
    );
    await user.click(
      screen.getByRole('button', { name: 'Add this creature to initiative' }),
    );
    expect(screen.queryByLabelText(/Fight in its lair/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(useInitiativeStore.getState().combatants).toMatchObject([
      {
        initiative: 16,
        initiativeBonus: 1,
        initiativeMode: 'advantage',
        saves: { dex: 1 },
      },
    ]);
  });

  it('adds a legendary creature in its lair with a lair actions entry', async () => {
    const user = userEvent.setup();
    const onAdded = vi.fn();
    const monster = {
      id: 'lich',
      name: 'Lich',
      initiative: '+7 (17)',
      dex: 16,
      hp: '315',
      ac: '20',
      traits: [{ name: 'Legendary Resistance (4/Day, or 5/Day in Lair)', entries: [] }],
      legendaryActions: [{ name: 'Deathly Teleport', entries: [] }],
      legendaryIntro: 'Legendary Action Uses: 3 (4 in Lair).',
      lairActions: ['On initiative count 20...'],
    } as unknown as MonsterEntry;
    render(
      <MemoryRouter>
        <BestiaryInitiativeAction monster={monster} onAdded={onAdded} />
      </MemoryRouter>,
    );
    await user.click(
      screen.getByRole('button', { name: 'Add this creature to initiative' }),
    );
    expect(screen.getByLabelText('Legendary actions')).toHaveValue('3');
    await user.click(screen.getByRole('checkbox', { name: /Fight in its lair/ }));
    expect(screen.getByText(/adds a lair actions entry/)).toBeVisible();
    expect(screen.getByLabelText('Legendary actions')).toHaveValue('4');
    expect(screen.getByLabelText('Legendary Resistance')).toHaveValue('5');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onAdded).toHaveBeenCalled();
    expect(useInitiativeStore.getState().combatants).toMatchObject([
      { name: 'Lich', legendary: { max: 4, used: 0 }, resistance: { max: 5, used: 0 } },
      { name: 'Lair actions: Lich', initiative: 20, lair: true, lairOf: 'lich' },
    ]);
  });

  it('explains the lair counts for a creature without lair actions', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BestiaryInitiativeAction
          monster={
            {
              name: 'Dragon',
              initiative: '+2',
              dex: 14,
              hp: '200',
              ac: '19',
              legendaryActions: [{ name: 'Tail', entries: [] }],
              legendaryIntro: 'Uses: 3 (4 in Lair).',
            } as unknown as MonsterEntry
          }
          onAdded={vi.fn()}
        />
      </MemoryRouter>,
    );
    await user.click(
      screen.getByRole('button', { name: 'Add this creature to initiative' }),
    );
    await user.click(screen.getByRole('checkbox', { name: /Fight in its lair/ }));
    expect(screen.getByText(/higher legendary counts/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(useInitiativeStore.getState().combatants).toHaveLength(1);
  });
});

describe('initiative rolls dialog', () => {
  function openTracker() {
    render(
      <MemoryRouter>
        <InitiativeTrackerPage />
      </MemoryRouter>,
    );
  }

  it('rolls for monsters, everyone, or one participant with saved modes', async () => {
    const user = userEvent.setup();
    stored([
      { ...base, id: 'hero', name: 'Hero', isPlayer: true, initiative: 5 },
      {
        ...base,
        id: 'gob',
        name: 'Goblin',
        initiativeBonus: 2,
        initiativeMode: 'advantage',
      },
      { ...base, id: 'blob', name: ' ', initiative: null },
    ]);
    openTracker();
    expect(screen.getByText('Advantage', { selector: '.badge' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Initiative rolls' }));
    const dialog = screen.getByRole('dialog');
    const headings = within(dialog)
      .getAllByRole('heading', { level: 3 })
      .map((node) => node.textContent);
    expect(headings).toEqual(['Goblin', 'Unnamed', 'Hero']);
    dice(3, 18, 11);
    await user.click(
      within(dialog).getByRole('button', { name: 'Roll for NPCs and monsters (2)' }),
    );
    expect(
      within(dialog).getByText('Rolled initiative for 2 participants.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Initiative result: 20 (Advantage, d20: 3, 18, kept 18, modifier +2)',
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByText('Initiative result: 11 (d20: 11, modifier +0)'),
    ).toBeVisible();
    const state = () =>
      Object.fromEntries(
        useInitiativeStore.getState().combatants.map((row) => [row.id, row.initiative]),
      );
    expect(state()).toEqual({ hero: 5, gob: 20, blob: 11 });

    dice(1, 2, 3, 4);
    await user.click(
      within(dialog).getByRole('button', { name: 'Roll for everyone (3)' }),
    );
    expect(state()).toEqual({ hero: 4, gob: 4, blob: 3 });

    await user.selectOptions(
      within(dialog).getByLabelText('Initiative roll for Hero'),
      'disadvantage',
    );
    const heroBonus = within(dialog).getByLabelText('Initiative modifier for Hero');
    await user.type(heroBonus, '3{Enter}');
    dice(15, 8);
    await user.click(
      within(dialog).getByRole('button', { name: 'Roll initiative for Hero' }),
    );
    expect(useInitiativeStore.getState().combatants[0]).toMatchObject({
      initiative: 11,
      initiativeBonus: 3,
      initiativeMode: 'disadvantage',
    });
    expect(
      within(dialog).getByText(
        'Initiative result: 11 (Disadvantage, d20: 15, 8, kept 8, modifier +3)',
      ),
    ).toBeVisible();
  });

  it('validates, saves, and clears modifiers', async () => {
    const user = userEvent.setup();
    stored([{ ...base, id: 'gob', initiativeBonus: 4 }]);
    openTracker();
    await user.click(screen.getByRole('button', { name: 'Initiative rolls' }));
    const input = screen.getByLabelText('Initiative modifier for Goblin');
    await user.clear(input);
    await user.type(input, 'abc');
    fireEvent.blur(input);
    expect(input).toHaveAccessibleDescription(
      'Enter a whole number from -100 to 100, or leave this blank.',
    );
    expect(useInitiativeStore.getState().combatants[0]!.initiativeBonus).toBe(4);
    await user.clear(input);
    await user.type(input, '-5{Enter}');
    expect(useInitiativeStore.getState().combatants[0]!.initiativeBonus).toBe(-5);
    await user.clear(input);
    fireEvent.blur(input);
    expect(input).toHaveValue('');
    expect(useInitiativeStore.getState().combatants[0]).not.toHaveProperty(
      'initiativeBonus',
    );
  });

  it('disables rolls while data is blocked and ignores a failed save', async () => {
    const user = userEvent.setup();
    stored([{ ...base, id: 'gob' }]);
    const onClose = vi.fn();
    const dialog = (blocked: boolean) => (
      <MemoryRouter>
        <InitiativeRollDialog
          combatants={useInitiativeStore.getState().combatants}
          blocked={blocked}
          onClose={onClose}
        />
      </MemoryRouter>
    );
    const { rerender } = render(dialog(false));
    localStorage.setItem(INITIATIVE_KEY, '{broken');
    const input = screen.getByLabelText('Initiative modifier for Goblin');
    await user.type(input, '2{Enter}');
    expect(input).toHaveValue('2');
    expect(useInitiativeStore.getState().combatants[0]).not.toHaveProperty(
      'initiativeBonus',
    );
    await user.click(screen.getByRole('button', { name: 'Roll for everyone (1)' }));
    expect(screen.queryByText(/Initiative result/)).toBeNull();
    act(() => useInitiativeStore.getState().checkStorage());
    rerender(dialog(true));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Initiative data needs attention',
    );
    expect(screen.getByRole('button', { name: 'Roll for everyone (1)' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Roll for NPCs and monsters (1)' }),
    ).toBeDisabled();
  });
});

describe('encounter initiative', () => {
  it('carries the modifier and advantage from the stat block to the tracker', () => {
    const creature = encounterCreature({
      id: 'decaton',
      name: 'Decaton',
      source: 'MPP',
      srd: false,
      initiative: '+1 (11)',
      dex: 12,
      traits: [
        { name: 'Ready', entries: ['The decaton has advantage on initiative rolls.'] },
      ],
    } as never);
    expect(creature).toMatchObject({
      initiative: 16,
      initiativeBonus: 1,
      initiativeMode: 'advantage',
    });
    render(
      <MemoryRouter>
        <EncounterTransfer
          monsters={[{ ...creature, count: 1, inLair: false }]}
          onClose={vi.fn()}
          onTransfer={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Init 16, Advantage/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add combatants (1)' }));
    expect(useInitiativeStore.getState().combatants).toMatchObject([
      {
        name: 'Decaton',
        initiative: 16,
        initiativeBonus: 1,
        initiativeMode: 'advantage',
      },
    ]);
  });

  it('accepts saved encounters with or without initiative details', () => {
    const creature = encounterCreature({
      id: 'x',
      name: 'X',
      source: 'MM',
      srd: false,
    });
    const encounter = (extra: Record<string, unknown>) => ({
      id: 'e',
      name: 'Fight',
      target: 'moderate',
      party: [{ id: 'p', count: '4', level: '3' }],
      monsters: [{ ...creature, count: 1, inLair: false, ...extra }],
    });
    expect(creature.initiativeBonus).toBeNull();
    const legacy = { ...creature, count: 1, inLair: false };
    delete legacy.initiativeBonus;
    delete legacy.initiativeMode;
    expect(isSavedEncounter({ ...encounter({}), monsters: [legacy] })).toBe(true);
    render(
      <MemoryRouter>
        <EncounterTransfer monsters={[legacy]} onClose={vi.fn()} onTransfer={vi.fn()} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add combatants (1)' }));
    expect(useInitiativeStore.getState().combatants[0]).not.toHaveProperty(
      'initiativeMode',
    );
    expect(
      isSavedEncounter(encounter({ initiativeBonus: 3, initiativeMode: 'advantage' })),
    ).toBe(true);
    expect(isSavedEncounter(encounter({ initiativeBonus: 'x' }))).toBe(false);
    expect(isSavedEncounter(encounter({ initiativeMode: 'x' }))).toBe(false);
    expect(isSavedEncounter(encounter({ combat: { saves: [] } }))).toBe(false);
  });

  it('sends legendary creatures in their lair with one lair actions entry', () => {
    const creature = encounterCreature({
      id: 'lich-mm',
      name: 'Lich',
      source: 'MM',
      srd: false,
      initiative: '',
      dex: 16,
      hp: '135 (18d8 + 54)',
      crDisplay: '21 (XP 33,000, or 41,000 in lair)',
      traits: [{ name: 'Legendary Resistance (3/Day)', entries: [] }],
      legendaryActions: [{ name: 'Cantrip', entries: [] }],
      legendaryIntro: 'The lich can take 3 legendary actions.',
      lairActions: ['On initiative count 20...'],
    } as never);
    expect(creature.combat).toMatchObject({
      legendary: 3,
      resistance: 3,
      lairActions: true,
    });
    render(
      <MemoryRouter>
        <EncounterTransfer
          monsters={[{ ...creature, count: 2, inLair: true }]}
          onClose={vi.fn()}
          onTransfer={vi.fn()}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add combatants (2)' }));
    expect(useInitiativeStore.getState().combatants).toMatchObject([
      { name: 'Lich 1', legendary: { max: 3, used: 0 }, resistance: { max: 3, used: 0 } },
      { name: 'Lich 2', legendary: { max: 3, used: 0 } },
      { name: 'Lair actions: Lich', initiative: 20, lair: true, lairOf: 'lich-mm' },
    ]);
  });
});
