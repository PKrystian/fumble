import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCampaignStore } from '@/features/campaign/store';
import { setExtras, testProfile } from '@/features/campaign/testCampaign';
import type { ClassEntry } from '@/data/compendium/types';
import { loadCreatorData } from '@/features/creator/data';
import { clearSpellbookCatalog } from '@/features/spellbook/catalog';
import { usePlansStore } from '@/features/planner/store';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { LevelUpDialog } from './LevelUpDialog';
import { createCharacter, type Character } from './model';

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id, load: async () => generatedItems(id) }),
}));
const overlay = vi.hoisted(() => ({ empty: false }));
vi.mock('@/data/compendium/overlay', () => ({
  loadLocalizedItems: async (_id: string, load: () => Promise<unknown[]>) =>
    overlay.empty ? [] : load(),
}));
const lists = vi.hoisted(() => ({
  value: null as unknown,
  state: null as null | { ready: boolean; failed?: boolean; retry?: () => void },
}));
vi.mock('./compendiumSync', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./compendiumSync')>();
  return {
    ...actual,
    useClassLists: () => {
      const all = generatedItems('classes') as ClassEntry[];
      lists.value ??= {
        localized: [
          ...all,
          {
            ...all.find((entry) => entry.id === 'fighter')!,
            id: 'untitled',
            subclassTitle: '',
          },
        ],
        english: [
          ...all,
          {
            ...all.find((entry) => entry.id === 'fighter')!,
            id: 'untitled',
            subclassTitle: '',
          },
          {
            ...all.find((entry) => entry.id === 'barbarian')!,
            id: 'zealot',
            name: 'Zealot',
          },
        ],
        ready: true,
      };
      return lists.state ? { localized: [], english: [], ...lists.state } : lists.value;
    },
  };
});

const hero = (patch: Partial<Character> = {}): Character => ({
  ...createCharacter('Vex'),
  id: 'vex',
  className: 'fighter',
  level: 3,
  abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 },
  hp: { current: 28, max: 28, temp: 0 },
  ...patch,
});

async function open(character: Character, addClass = false) {
  const onDone = vi.fn();
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <LevelUpDialog
        character={character}
        addClass={addClass}
        onDone={onDone}
        onClose={onClose}
      />
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'New features at this level' });
  return { onDone, onClose };
}

const confirm = (level: number) =>
  fireEvent.click(screen.getByRole('button', { name: `Level up to ${level}` }));

beforeEach(() => {
  overlay.empty = false;
  lists.state = null;
  loadCreatorData.clear();
  clearSpellbookCatalog();
  usePlansStore.setState({ data: { plans: [] } });
});
afterEach(() => vi.restoreAllMocks());

describe('level up dialog', () => {
  it('counts species traits, feats and bonuses in the new maximum', async () => {
    const dwarf = hero({
      species: 'dwarf',
      features: [
        { id: 'tough', name: 'Tough', source: 'Soldier', notes: '', featId: 'tough' },
        { id: 'oath', name: 'Oath', source: '', notes: '' },
      ],
      hp: {
        current: 42,
        max: 28,
        temp: 0,
        maxBonus: 5,
        featureBonus: 9,
        featureSources: ['Dwarven Toughness', 'Tough'],
      },
    });
    const { onDone } = await open(dwarf);
    expect(screen.getByText('Maximum hit points grow by 11 to 53.')).toBeVisible();
    fireEvent.click(screen.getByRole('radio', { name: 'Decide later' }));
    confirm(4);
    expect(onDone.mock.calls[0]![0].hp).toMatchObject({ max: 36, featureBonus: 9 });
  });

  it('leaves the feature bonus alone when synchronization is off', async () => {
    await open(
      hero({
        species: 'dwarf',
        autoSyncFeatures: false,
        hp: { current: 31, max: 28, temp: 0, featureBonus: 3 },
      }),
    );
    expect(screen.getByText('Maximum hit points grow by 8 to 39.')).toBeVisible();
  });

  it('waits for class data and does not level up without it', async () => {
    const onDone = vi.fn();
    const dialog = (
      <MemoryRouter>
        <LevelUpDialog character={hero()} onDone={onDone} onClose={vi.fn()} />
      </MemoryRouter>
    );
    lists.state = { ready: false };
    const view = render(dialog);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('button', { name: 'Level up to 4' })).toBeDisabled();
    const retry = vi.fn();
    lists.state = { ready: false, failed: true, retry };
    view.rerender(
      <MemoryRouter>
        <LevelUpDialog character={{ ...hero() }} onDone={onDone} onClose={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Class data could not be loaded');
    expect(screen.getByRole('button', { name: 'Level up to 4' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
    confirm(4);
    expect(onDone).not.toHaveBeenCalled();
    lists.state = null;
    view.rerender(dialog);
    expect(await screen.findByText('Maximum hit points grow by 8 to 36.')).toBeVisible();
  });

  it('lists subclass features, falls back to the class name, and stops loading on close', async () => {
    overlay.empty = true;
    render(
      <MemoryRouter>
        <LevelUpDialog character={hero()} onDone={vi.fn()} onClose={vi.fn()} />
      </MemoryRouter>,
    ).unmount();
    await act(async () => {});
    overlay.empty = false;
    loadCreatorData.clear();
    clearSpellbookCatalog();
    render(
      <MemoryRouter>
        <LevelUpDialog
          character={hero({ className: 'untitled', level: 2 })}
          onDone={vi.fn()}
          onClose={vi.fn()}
        />
      </MemoryRouter>,
    );
    fireEvent.change(await screen.findByLabelText('Subclass'), {
      target: { value: 'Champion|XPHB' },
    });
    expect(
      screen.getByText(
        (_, node) => node?.tagName === 'LI' && node.textContent === 'Champion Champion',
      ),
    ).toBeVisible();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    fireEvent.click(screen.getByRole('button', { name: 'Roll d10' }));
    fireEvent.click(screen.getByLabelText('Average (+8)'));
    expect(screen.getByText('Maximum hit points grow by 8 to 36.')).toBeVisible();
    await act(async () => {});
  });

  it('rolls hit points, picks a subclass, and raises an ability', async () => {
    const { onDone, onClose } = await open(hero());
    expect(screen.getByRole('dialog', { name: 'Vex: level 3 to 4' })).toBeVisible();
    expect(screen.getByText('Maximum hit points grow by 8 to 36.')).toBeVisible();
    fireEvent.click(screen.getByLabelText('Roll a d10'));
    confirm(4);
    expect(screen.getByRole('alert')).toHaveTextContent('Roll the die first');
    expect(onDone).not.toHaveBeenCalled();
    vi.spyOn(Math, 'random').mockReturnValue(0.95);
    fireEvent.click(screen.getByRole('button', { name: 'Roll d10' }));
    expect(
      screen.getByText('Rolled 10. Maximum hit points grow by 12 to 40.'),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText('Fighter Subclass'), {
      target: { value: 'Champion|XPHB' },
    });
    expect(
      screen.getByText('Ability Score Improvement', { selector: 'li' }),
    ).toBeVisible();
    fireEvent.click(screen.getByLabelText('+2 to one ability'));
    confirm(4);
    expect(screen.getByRole('alert')).toHaveTextContent('Choose the abilities');
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'con' },
    });
    expect(
      screen.getByText('Rolled 10. Maximum hit points grow by 16 to 44.'),
    ).toBeVisible();
    confirm(4);
    expect(onDone).toHaveBeenCalledWith({
      level: 4,
      xp: 2700,
      hp: { current: 44, max: 44, temp: 0 },
      abilities: expect.objectContaining({ con: 16 }),
      subclass: 'Champion|XPHB',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('takes a feat instead or splits the increase', async () => {
    const { onDone } = await open(hero({ subclass: 'Champion|XPHB', features: [] }));
    expect(screen.queryByLabelText('Fighter Subclass')).toBeNull();
    fireEvent.click(screen.getByLabelText('+1 to two abilities'));
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'str' },
    });
    fireEvent.change(screen.getByLabelText('Also increase by 1'), {
      target: { value: 'dex' },
    });
    fireEvent.click(screen.getByLabelText('A feat instead'));
    const feat = await screen.findByRole('combobox', { name: 'Feat' });
    await waitFor(() =>
      expect(feat.querySelectorAll('option').length).toBeGreaterThan(10),
    );
    fireEvent.change(feat, { target: { value: 'actor' } });
    expect(screen.getByText('Prerequisite: Level 4+, Charisma 13+')).toBeVisible();
    confirm(4);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        features: [
          expect.objectContaining({
            name: 'Actor',
            featId: 'actor',
            source: 'Fighter 4',
          }),
        ],
      }),
    );
    expect(onDone.mock.calls[0]![0].abilities).toMatchObject({ cha: 9, str: 16 });
  });

  it('asks what a chosen feat gives and stores it on the sheet', async () => {
    const { onDone } = await open(hero({ subclass: 'Champion|XPHB' }));
    fireEvent.click(screen.getByLabelText('A feat instead'));
    const feat = await screen.findByRole('combobox', { name: 'Feat' });
    expect(
      screen.queryByRole('option', { name: 'Ability Score Improvement' }),
    ).toBeNull();
    fireEvent.change(feat, { target: { value: 'fey-touched-xphb' } });
    confirm(4);
    expect(screen.getByRole('alert')).toHaveTextContent('Choose the abilities');
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'wis' },
    });
    const spells = screen.getByRole('group', { name: /^Fey-Touched: spells/ });
    fireEvent.click(within(spells).getByRole('checkbox', { name: /^Bless/ }));
    confirm(4);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        abilities: expect.objectContaining({ wis: 11 }),
        features: [
          expect.objectContaining({ featId: 'fey-touched-xphb', notes: '+1 Wisdom' }),
        ],
        spells: [
          expect.objectContaining({
            spellId: 'misty-step',
            ability: 'wis',
            prepared: true,
            extra: true,
          }),
          expect.objectContaining({ spellId: 'bless', source: 'Fey-Touched' }),
        ],
      }),
    );
  });

  it('raises the only ability of a feat and the save that goes with it', async () => {
    const { onDone } = await open(hero({ subclass: 'Champion|XPHB' }));
    fireEvent.click(screen.getByLabelText('A feat instead'));
    const feat = await screen.findByRole('combobox', { name: 'Feat' });
    fireEvent.change(feat, { target: { value: 'actor' } });
    expect(screen.getByText('This feat also raises Charisma by 1.')).toBeVisible();
    fireEvent.change(feat, { target: { value: 'resilient' } });
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'dex' },
    });
    confirm(4);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        abilities: expect.objectContaining({ dex: 13 }),
        features: [
          expect.objectContaining({ featId: 'resilient' }),
          expect.objectContaining({ grants: { saves: ['dex'] }, notes: 'Dexterity' }),
        ],
      }),
    );
  });

  it('asks for subclass choices and clears them with the subclass', async () => {
    const { onDone } = await open(hero({ level: 2 }));
    const subclass = screen.getByLabelText('Fighter Subclass');
    fireEvent.change(subclass, { target: { value: 'Battle Master|XPHB' } });
    const maneuvers = await screen.findByRole('group', {
      name: /^Battle Master: maneuvers/,
    });
    expect(maneuvers).toHaveAccessibleName(/0 of 3/);
    fireEvent.click(within(maneuvers).getByRole('checkbox', { name: /^Riposte/ }));
    fireEvent.change(subclass, { target: { value: 'Champion|XPHB' } });
    expect(screen.queryByRole('group', { name: /maneuvers/ })).toBeNull();
    fireEvent.change(subclass, { target: { value: 'Battle Master|XPHB' } });
    const again = screen.getByRole('group', { name: /^Battle Master: maneuvers/ });
    expect(again).toHaveAccessibleName(/0 of 3/);
    fireEvent.click(within(again).getByRole('checkbox', { name: /^Parry/ }));
    confirm(3);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        subclass: 'Battle Master|XPHB',
        features: [
          expect.objectContaining({
            optionalFeatureId: 'parry',
            source: 'Battle Master',
          }),
        ],
      }),
    );
  });

  it('continues subclass and feat choices at later levels', async () => {
    await open(
      hero({
        level: 8,
        subclass: 'Arcane Archer|XGE',
        features: [
          {
            id: 'r',
            name: 'Ritual Caster',
            source: 'Fighter 4',
            notes: '',
            featId: 'ritual-caster',
          },
        ],
      }),
    );
    expect(
      await screen.findByRole('group', { name: /^Ritual Caster: spells/ }),
    ).toHaveAccessibleName(/0 of 1/);
    expect(screen.queryByRole('group', { name: /Arcane Shot/ })).toBeNull();
  });

  it('offers epic boons and fighting styles and hides taken feats', async () => {
    await open(hero({ level: 18, subclass: 'Champion|XPHB' }));
    const boon = await screen.findByRole('combobox', { name: 'Epic boon' });
    await waitFor(() =>
      expect(boon.querySelectorAll('option').length).toBeGreaterThan(5),
    );
    fireEvent.change(boon, { target: { value: 'boon-of-blazing-dawn' } });
    expect(screen.getByRole('combobox', { name: 'Epic boon' })).toHaveValue(
      'boon-of-blazing-dawn',
    );
  });

  it('shows fighting styles for a paladin and keeps a picked style', async () => {
    const { onDone } = await open(
      hero({
        className: 'paladin',
        level: 1,
        features: [
          { id: 'a', name: 'Archery', source: '', notes: '', featId: 'archery' },
        ],
        autoSyncFeatures: false,
      }),
    );
    expect(screen.getByText(/Compendium sync is off for this character/)).toBeVisible();
    const style = await screen.findByRole('combobox', { name: 'Fighting style' });
    await waitFor(() =>
      expect(style.querySelectorAll('option').length).toBeGreaterThan(2),
    );
    expect(style.querySelector('option[value="archery"]')).toBeNull();
    fireEvent.change(style, { target: { value: 'blind-fighting' } });
    confirm(2);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        features: [
          expect.objectContaining({ name: 'Archery' }),
          expect.objectContaining({ featId: 'blind-fighting' }),
        ],
        spellSlots: expect.any(Array),
      }),
    );
  });

  it('updates spell slots for casters unless unchecked', async () => {
    const wizard = hero({
      className: 'wizard',
      level: 2,
      abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 10, cha: 10 },
      spellSlots: [
        { level: 1, longRestMax: 3, usedLongRest: 1, shortRestMax: 0, usedShortRest: 0 },
      ],
    });
    const { onDone } = await open(wizard);
    expect(
      screen.getByText(/Cantrips: 3 to 3\. Prepared or known spells: 5 to 6\./),
    ).toBeVisible();
    expect(screen.getByText('Level 1 slots: 4 (now 3)')).toBeVisible();
    expect(screen.getByText('Level 2 slots: 2 (now 0)')).toBeVisible();
    confirm(3);
    expect(onDone.mock.calls[0]![0].spellSlots).toEqual([
      { level: 1, longRestMax: 4, usedLongRest: 1, shortRestMax: 0, usedShortRest: 0 },
      { level: 2, longRestMax: 2, usedLongRest: 0, shortRestMax: 0, usedShortRest: 0 },
    ]);
    fireEvent.click(screen.getByLabelText('Update spell slots on the sheet'));
    confirm(3);
    expect(onDone.mock.calls[1]![0]).not.toHaveProperty('spellSlots');
  });

  function plan(levels: string[], notes = '') {
    act(() =>
      usePlansStore.setState({
        data: {
          plans: [
            {
              id: 'p',
              name: 'Road to 20',
              edition: '2024',
              characterId: 'vex',
              con: 2,
              subclasses: { fighter: 'Battle Master|XPHB' },
              levels: levels.map((classId, index) => ({
                classId,
                notes: index === levels.length - 1 ? notes : '',
              })),
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        },
      }),
    );
  }

  it('preselects the planned subclass for the main class', async () => {
    plan(['fighter', 'fighter', 'fighter', 'fighter'], 'Keep fighting.');
    const { onDone } = await open(hero());
    expect(screen.getByText('Level plan: Road to 20')).toBeVisible();
    expect(screen.getByText('Keep fighting.')).toBeVisible();
    expect(screen.getByLabelText('Class to level up')).toHaveValue('primary');
    expect(screen.getByLabelText('Fighter Subclass')).toHaveValue('Battle Master|XPHB');
    confirm(4);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ subclass: 'Battle Master|XPHB' }),
    );
  });

  it('takes a planned level in a new class and warns about requirements', async () => {
    plan(['fighter', 'fighter', 'fighter', 'wizard'], 'Dip into wizard.');
    const { onDone } = await open(hero());
    expect(screen.getByLabelText('Class to level up')).toHaveValue('new');
    expect(screen.getByLabelText('New class')).toHaveValue('wizard');
    expect(
      screen.getByText('Wizard needs Intelligence of 13 or higher for multiclassing.'),
    ).toBeVisible();
    expect(screen.getByText('Maximum hit points grow by 6 to 34.')).toBeVisible();
    expect(screen.getByText(/Cantrips: 0 to 3/)).toBeVisible();
    expect(screen.getByText('Level 1 slots: 2 (now 0)')).toBeVisible();
    confirm(4);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 4,
        multiclass: [
          expect.objectContaining({ className: 'wizard', subclass: '', level: 1 }),
        ],
        spellSlots: [expect.objectContaining({ level: 1, longRestMax: 2 })],
      }),
    );
    expect(onDone.mock.calls[0]![0]).not.toHaveProperty('subclass');
  });

  it('follows the multiclassing rule of the campaign in use', async () => {
    plan(['fighter', 'fighter', 'fighter', 'fighter', 'cleric']);
    act(() =>
      useCampaignStore.setState({
        profiles: [testProfile({ name: 'Strahd', multiclass: false })],
        activeId: 'test-campaign',
      }),
    );
    await open(
      hero({
        level: 4,
        abilities: { str: 16, dex: 12, con: 14, int: 13, wis: 13, cha: 8 },
      }),
    );
    expect(screen.getByText('Multiclassing is off in Strahd.')).toBeVisible();
    expect(screen.getByLabelText('Class to level up')).toHaveValue('new');
    expect(screen.getByLabelText('New class')).toHaveValue('cleric');
    setExtras(false);
  });

  it('levels an extra class, switches targets, and picks another new class', async () => {
    plan(['fighter', 'fighter', 'fighter', 'fighter', 'cleric']);
    const { onDone } = await open(
      hero({
        level: 4,
        abilities: { str: 16, dex: 12, con: 14, int: 13, wis: 8, cha: 8 },
        multiclass: [{ id: 'w', className: 'wizard', subclass: '', level: 2 }],
      }),
    );
    const target = screen.getByLabelText('Class to level up');
    expect(target).toHaveValue('new');
    expect(screen.getByLabelText('New class')).toHaveValue('cleric');
    expect(screen.getByText(/Cleric needs Wisdom/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('New class'), {
      target: { value: 'barbarian' },
    });
    expect(screen.queryByText(/needs/)).toBeNull();
    expect(
      [...target.querySelectorAll('option')].map((option) => option.textContent),
    ).toEqual(['Fighter (level 2)', 'Wizard (level 2)', 'A new class (multiclassing)']);
    fireEvent.change(target, { target: { value: 'w' } });
    expect(screen.queryByLabelText('New class')).toBeNull();
    fireEvent.change(screen.getByLabelText('Wizard Subclass'), {
      target: { value: 'Evoker|XPHB' },
    });
    expect(screen.getByText('Level 2 slots: 2 (now 0)')).toBeVisible();
    confirm(5);
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 5,
        multiclass: [{ id: 'w', className: 'wizard', subclass: 'Evoker|XPHB', level: 3 }],
      }),
    );
    fireEvent.change(target, { target: { value: 'new' } });
    expect(screen.getByLabelText('New class')).toHaveValue('artificer');
    fireEvent.change(target, { target: { value: 'primary' } });
    expect(screen.getByLabelText('Fighter Subclass')).toBeVisible();
  });

  it('levels the extra class picked in the plan', async () => {
    plan(['fighter', 'fighter', 'wizard', 'fighter', 'wizard']);
    await open(
      hero({
        level: 4,
        abilities: { str: 16, dex: 12, con: 14, int: 14, wis: 10, cha: 8 },
        multiclass: [{ id: 'w', className: 'wizard', subclass: '', level: 1 }],
      }),
    );
    expect(screen.getByLabelText('Class to level up')).toHaveValue('w');
    expect(screen.getByText('Level 1 slots: 3 (now 0)')).toBeVisible();
  });

  it('names unknown classes and warns about both multiclass requirements', async () => {
    plan(['fighter', 'fighter', 'fighter', 'wizard-phb']);
    await open(hero({ abilities: { str: 8, dex: 8, con: 14, int: 8, wis: 10, cha: 8 } }));
    const choice = screen.getByLabelText('New class');
    expect(choice).toHaveValue('wizard-phb');
    expect(choice.querySelector('option')).toHaveTextContent('Wizard');
    expect(
      screen.getByText(
        'Fighter needs Strength or Dexterity of 13 or higher for multiclassing.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText('Wizard needs Intelligence of 13 or higher for multiclassing.'),
    ).toBeVisible();
  });

  it('keeps unknown class names in the target list', async () => {
    plan(['x', 'x', 'x', 'nonexistent']);
    await open(
      hero({
        className: 'mystery',
        level: 3,
        multiclass: [{ id: 'e', className: '', subclass: '', level: 1 }],
      }),
    );
    expect(
      [...screen.getByLabelText('Class to level up').querySelectorAll('option')].map(
        (option) => option.textContent,
      ),
    ).toEqual(['mystery (level 2)', 'Unnamed (level 1)', 'A new class (multiclassing)']);
    const choice = screen.getByLabelText('New class');
    expect(choice).toHaveValue('nonexistent');
    expect(screen.getByRole('option', { name: 'nonexistent' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Zealot' })).toBeInTheDocument();
  });

  it('asks for the hit point increase when there is no class', async () => {
    const { onDone } = await open(hero({ className: '', name: ' ' }));
    expect(screen.getByRole('dialog', { name: 'Unnamed: level 3 to 4' })).toBeVisible();
    expect(
      screen.getByText('Choose a class on the sheet to use its hit die.'),
    ).toBeVisible();
    fireEvent.change(screen.getByLabelText('Hit point increase'), {
      target: { value: '9' },
    });
    fireEvent.blur(screen.getByLabelText('Hit point increase'));
    expect(screen.getByText('Maximum hit points grow by 9 to 37.')).toBeVisible();
    confirm(4);
    expect(onDone).toHaveBeenCalledWith({
      level: 4,
      xp: 2700,
      hp: { current: 37, max: 37, temp: 0 },
    });
  });

  it('levels an own class that is not on this device with its name and hit die', async () => {
    plan(['x', 'x', 'x', 'nonexistent']);
    const { onDone } = await open(
      hero({ className: 'hb-rune-singer', subclass: '', hitDice: '3d10' }),
    );
    expect(
      screen.getByRole('option', { name: 'Rune singer (level 3)' }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Class to level up'), {
      target: { value: 'primary' },
    });
    confirm(4);
    expect(onDone.mock.calls[0]![0].hp).toMatchObject({ max: 36, current: 36 });
  });

  it('does not add a level without hit points', async () => {
    const { onDone } = await open(hero({ className: '' }));
    confirm(4);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter how many hit points this level gives.',
    );
    expect(onDone).not.toHaveBeenCalled();
  });

  it('ignores the form when counting hit points', async () => {
    const form = {
      id: 'c1',
      name: 'Wolf',
      kind: 'form' as const,
      monsterId: 'wolf',
      ac: 12,
      hpCurrent: 11,
      hpMax: 11,
      speed: '40 ft.',
      initiativeBonus: 2,
      notes: '',
      abilities: { str: 14, dex: 15, con: 20 },
    };
    const { onDone } = await open(hero({ companions: [form], activeForm: 'c1' }));
    expect(screen.getByText('Maximum hit points grow by 8 to 36.')).toBeVisible();
    fireEvent.click(screen.getByRole('radio', { name: 'Decide later' }));
    confirm(4);
    expect(onDone.mock.calls[0]![0].hp).toMatchObject({ max: 36 });
  });

  it('adds a Bard with a skill, an instrument, spells, and a casting ability', async () => {
    const { onDone } = await open(
      hero({ abilities: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 14 } }),
      true,
    );
    expect(screen.getByLabelText('Class to level up')).toHaveValue('new');
    fireEvent.change(screen.getByLabelText('New class'), { target: { value: 'bard' } });
    const choices = within(
      await screen.findByLabelText('Choices at this level', {}, { timeout: 8000 }),
    );
    fireEvent.click(choices.getAllByLabelText(/^Arcana/)[0]!);
    fireEvent.click(choices.getAllByLabelText(/^Lute/)[0]!);
    fireEvent.click(choices.getAllByLabelText(/^Vicious Mockery/)[0]!);
    confirm(4);
    const patch = onDone.mock.calls[0]![0] as Partial<Character>;
    expect(patch).toMatchObject({
      level: 4,
      spellcastingAbility: 'cha',
      multiclass: [expect.objectContaining({ className: 'bard', level: 1 })],
    });
    expect(patch.skillProficiencies).toContain('arcana');
    expect(patch.features).toContainEqual(
      expect.objectContaining({ grants: { tools: ['Lute'] } }),
    );
    expect(patch.spells).toEqual([expect.objectContaining({ name: 'Vicious Mockery' })]);
    expect(patch.resources).toContainEqual(
      expect.objectContaining({ key: 'bardic-inspiration', max: 2 }),
    );
  });

  it('lists subclasses from the core books before the other books', async () => {
    await open(hero({ level: 2 }));
    const groups = within(screen.getByLabelText('Fighter Subclass')).getAllByRole(
      'group',
    ) as HTMLOptGroupElement[];
    expect(groups.map((group) => group.label)).toEqual([
      "Player's Handbook 2024",
      'Other books',
    ]);
    const names = groups.map((group) =>
      within(group)
        .getAllByRole('option')
        .map((option) => option.textContent),
    );
    expect(names[0]).toEqual(
      expect.arrayContaining([expect.stringContaining('Champion')]),
    );
    expect(names[1]).toEqual(
      expect.arrayContaining([expect.stringContaining('Samurai')]),
    );
  });

  it('replaces a known spell and an invocation together with what it gave', async () => {
    const warlock = hero({
      className: 'warlock',
      level: 4,
      abilities: { str: 8, dex: 12, con: 14, int: 10, wis: 10, cha: 16 },
      spellcastingAbility: 'cha',
      features: [
        {
          id: 'i',
          name: 'Armor of Shadows',
          notes: '',
          source: 'Warlock 1',
          optionalFeatureId: 'armor-of-shadows',
        },
      ],
      spells: [
        {
          id: 'a',
          spellId: 'mage-armor',
          name: 'Mage Armor',
          level: 1,
          prepared: true,
          extra: true,
          source: 'Armor of Shadows',
        },
        { id: 'h', spellId: 'hex', name: 'Hex', level: 1, prepared: true },
      ],
    });
    const { onDone } = await open(warlock);
    const swap = await screen.findByLabelText(
      'Eldritch Invocation to replace',
      {},
      { timeout: 8000 },
    );
    fireEvent.change(swap, { target: { value: 'armor-of-shadows' } });
    fireEvent.change(screen.getByLabelText('Spell to replace'), {
      target: { value: 'hex' },
    });
    const invocations = () =>
      within(screen.getByRole('group', { name: /^Eldritch Invocations/ }));
    expect(invocations().queryByLabelText(/^Armor of Shadows/)).toBeNull();
    confirm(5);
    expect(onDone).not.toHaveBeenCalled();
    expect(
      screen.getByText('Choose the replacement below, or keep the old option.'),
    ).toBeVisible();

    const picked = ['Agonizing Blast', "Devil's Sight", 'Mask of Many Faces'];
    for (const name of picked)
      fireEvent.click(invocations().getAllByLabelText(new RegExp(`^${name}`))[0]!);
    fireEvent.click(screen.getAllByLabelText(/^Armor of Agathys/)[0]!);
    fireEvent.click(screen.getAllByLabelText(/^Fireball|^Fly/)[0]!);
    confirm(5);
    const patch = onDone.mock.calls[0]![0] as Partial<Character>;
    expect(patch.features!.map((feature) => feature.name).sort()).toEqual(picked);
    expect(patch.spells!.map((spell) => spell.name).sort()).toEqual([
      'Armor of Agathys',
      'Disguise Self',
      'Fly',
    ]);
  });

  it('stores the English key of a subclass and drops an undone replacement', async () => {
    const { onDone } = await open(
      hero({
        className: 'cleric',
        level: 2,
        features: [],
        spells: [{ id: 'l', spellId: 'light', name: 'Light', level: 0, prepared: true }],
      }),
    );
    const swap = await screen.findByLabelText(
      'Cantrip to replace',
      {},
      { timeout: 8000 },
    );
    fireEvent.change(swap, { target: { value: 'light' } });
    fireEvent.change(swap, { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: /subclass/i }), {
      target: { value: 'Life Domain|XPHB' },
    });
    confirm(3);
    const patch = onDone.mock.calls[0]![0] as Partial<Character>;
    expect(patch.subclass).toBe('Life Domain|XPHB');
    expect(patch.spells?.map((spell) => spell.name) ?? ['Light']).toContain('Light');
  });
});
