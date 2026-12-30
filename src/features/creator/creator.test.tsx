import { useContentModeStore } from '@/features/ui/contentModeStore';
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
import { useCharacterStore } from '@/features/character/store';
import { setExtras } from '@/features/campaign/testCampaign';
import { clearSpellbookCatalog } from '@/features/spellbook/catalog';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { defaultStatgen } from '@/features/statgen/model';
import { useStatgenStore } from '@/features/statgen/store';
import { useDialogStore } from '@/features/ui/confirmStore';
import { CreatorPage } from './CreatorPage';
import { loadCreatorData } from './data';
import { loadNameSets } from '@/features/generators/names';
import { CREATOR_KEY, emptyDraft } from './model';
import { useCreatorStore } from './store';
import {
  blankForm,
  type BackgroundForm,
  type ClassForm,
  type SpeciesForm,
} from '@/features/homebrew/forms';
import { useHomebrewStore } from '@/features/homebrew/store';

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
  return <span data-testid="location">{location.pathname}</span>;
}

function mount(path = '/character/new') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/character/new" element={<CreatorPage />} />
        <Route path="/pl/character/new" element={<CreatorPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Location />
    </MemoryRouter>,
  );
}

const store = () => useCreatorStore.getState();
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
const radio = (name: RegExp) => screen.getByRole('radio', { name });
const step = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('navigation', { name: 'Creator steps' })).getByRole(
      'button',
      {
        name: new RegExp(`^(\\d+ )?${name}`),
      },
    ),
  );
const checkIn = (group: RegExp, ...names: string[]) => {
  const scope = within(screen.getByRole('group', { name: group }));
  for (const name of names)
    fireEvent.click(
      scope.getByRole('checkbox', { name: new RegExp(`^${name}($|[^a-z])`) }),
    );
};
const check = (...names: string[]) => {
  for (const name of names)
    fireEvent.click(
      screen.getByRole('checkbox', { name: new RegExp(`^${name}($|[^a-z])`) }),
    );
};

beforeEach(() => {
  vi.stubGlobal('fetch', async (url: string) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(join(process.cwd(), url), 'utf8')),
  }));
  localStorage.clear();
  mocks.fail = false;
  loadCreatorData.clear();
  clearSpellbookCatalog();
  act(() => store().reset());
  useCharacterStore.setState({ characters: {}, order: [] });
  useStatgenStore.setState(defaultStatgen());
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('character creator', () => {
  it('builds a wizard through every step', async () => {
    mount();
    fireEvent.click(await screen.findByRole('radio', { name: /^Wizard/ }));
    expect(screen.getByRole('button', { name: /Class complete/ })).toHaveAttribute(
      'aria-current',
      'step',
    );
    fireEvent.change(screen.getByLabelText('Starting level'), { target: { value: '3' } });
    expect(screen.queryByRole('radio', { name: /^Bladesinger/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^Evoker/ }));
    expect(store().draft.subclass).toBe('Evoker|XPHB');
    expect(screen.getByText('About Evoker')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /^Show options from books/ }));
    expect(screen.getByRole('radio', { name: /^Bladesinger/ })).toBeInTheDocument();
    expect(screen.getByText('About Wizard')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Starting level'), { target: { value: '1' } });
    expect(store().draft.subclass).toBe('');
    next();
    expect(screen.getByRole('heading', { name: 'Background' })).toHaveFocus();
    expect(screen.queryByRole('radio', { name: /^House Orien Heir/ })).toBeNull();
    fireEvent.click(screen.getByLabelText(/Show options from books other than/));
    expect(radio(/^House Orien Heir/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search backgrounds'), {
      target: { value: 'zzz' },
    });
    expect(screen.getByText('Nothing matches this search.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search backgrounds'), {
      target: { value: 'sag' },
    });
    fireEvent.click(radio(/^Sage/));
    fireEvent.change(screen.getByLabelText('Search backgrounds'), {
      target: { value: 'zzz' },
    });
    expect(radio(/^Sage/)).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'int' },
    });
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'con' },
    });
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'con' },
    });
    expect(store().draft).toMatchObject({ plus2: 'con', plus1: null });
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'int' },
    });
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'con' },
    });
    fireEvent.click(screen.getByLabelText('+1 to all three'));
    expect(screen.queryByLabelText('Increase by 2')).toBeNull();
    fireEvent.click(screen.getByLabelText('+2 to one and +1 to another'));
    fireEvent.change(screen.getByLabelText('Increase by 1'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Increase by 2'), { target: { value: '' } });
    expect(store().draft).toMatchObject({ plus2: null, plus1: null });
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'int' },
    });
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'con' },
    });
    fireEvent.change(screen.getByLabelText(/^Spellcasting ability/), {
      target: { value: 'int' },
    });
    expect(store().draft.spellAbilities).toEqual({ background: 'int' });
    next();
    fireEvent.click(radio(/^Elf/));
    expect(screen.getByLabelText('High Elf')).toHaveAccessibleDescription(
      /Prestidigitation/,
    );
    fireEvent.click(screen.getByLabelText('High Elf'));
    fireEvent.change(screen.getByLabelText(/^Spellcasting ability/), {
      target: { value: 'int' },
    });
    check('Perception');
    expect(screen.getByRole('checkbox', { name: /^Insight/ })).toBeDisabled();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Suggested for Wizard' }));
    const row = (name: string) =>
      screen.getByRole('row', { name: new RegExp(`^${name}`) });
    expect(within(row('Intelligence')).getByText('17')).toBeInTheDocument();
    expect(within(row('Intelligence')).getByText('+3')).toBeInTheDocument();
    fireEvent.change(within(row('Strength')).getByRole('combobox'), {
      target: { value: '' },
    });
    expect(within(row('Strength')).getAllByText('-')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Point buy' }));
    expect(screen.getByRole('status')).toHaveTextContent('27 of 27 points left');
    expect(screen.getByRole('button', { name: 'Lower Strength' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Raise Strength' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lower Strength' }));
    fireEvent.click(screen.getByRole('button', { name: 'Raise Strength' }));
    expect(store().draft.pointBuy.str).toBe(9);
    expect(screen.getByText(/Score costs:/)).toBeInTheDocument();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Roll 4d6' }));
    fireEvent.click(screen.getByRole('button', { name: 'Roll scores' }));
    expect(screen.getByText('Rolled: 12, 12, 12, 12, 12, 12')).toBeInTheDocument();
    fireEvent.change(within(row('Dexterity')).getByRole('combobox'), {
      target: { value: '0' },
    });
    expect(store().draft.rolledAssign.dex).toBe(0);
    expect(screen.getByRole('button', { name: 'Roll again' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Manual' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Charisma' }), {
      target: { value: '18' },
    });
    expect(store().draft.manual.cha).toBe(18);
    act(() =>
      useStatgenStore.setState({
        method: 'manual',
        manual: { str: 2, dex: 30, con: 12, int: 12, wis: 12, cha: 12 },
      }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Use scores from the Ability Score Generator' }),
    );
    expect(store().draft.manual).toMatchObject({ str: 3, dex: 20 });
    fireEvent.click(screen.getByRole('button', { name: 'Standard array' }));
    fireEvent.click(screen.getByRole('button', { name: 'Suggested for Wizard' }));
    next();
    expect(
      screen.getByText('From your background: Arcana, History.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Already proficient')).toHaveLength(2);
    check('Insight', 'Nature', 'Nature', 'Investigation');
    expect(screen.getByRole('checkbox', { name: /^Religion/ })).toBeDisabled();
    fireEvent.click(screen.getAllByRole('radio', { name: /^Option A/ })[0]!);
    fireEvent.click(screen.getAllByRole('radio', { name: /^Option B/ })[1]!);
    expect(screen.getByText(/2 x Dagger/)).toBeInTheDocument();
    check('Elvish', 'Draconic');
    expect(screen.getByText('You also know: Common.')).toBeInTheDocument();
    next();
    expect(
      screen.getByText('Your class has nothing to choose here at this level.'),
    ).toBeInTheDocument();
    next();
    expect(
      screen.getByText(/You cast spells with Intelligence: save DC 13/),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search Cantrips'), {
      target: { value: 'fire' },
    });
    checkIn(/^Cantrips/, 'Fire Bolt');
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear search' })[0]!);
    checkIn(/^Cantrips/, 'Light', 'Mage Hand');
    checkIn(/^Prepared spells/, 'Shield', 'Magic Missile', 'Sleep', 'Detect Magic');
    expect(screen.getAllByText(/Concentration/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ritual/).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { name: 'Spells from Magic Initiate' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('group', { name: /^Wizard cantrips/ })).queryByRole(
        'checkbox',
        { name: /^Fire Bolt/ },
      ),
    ).toBeNull();
    expect(
      screen.getByText(
        'You also know these spells from your class, subclass, species, and feats: Prestidigitation.',
      ),
    ).toBeInTheDocument();
    checkIn(/^Wizard cantrips/, 'Minor Illusion', 'Ray of Frost');
    checkIn(/^Wizard level 1 spell/, 'Find Familiar');
    checkIn(/^Other spells in your spellbook/, 'Mage Armor', 'Feather Fall');
    next();
    expect(screen.getByText('A name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create character' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Character name'), {
      target: { value: 'Mira' },
    });
    expect(
      screen.getByText('Everything is chosen. Create the character to open its sheet.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Elf, High Elf')).toBeInTheDocument();
    expect(screen.getByText('Intelligence, save DC 13, attack +5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    const [id] = useCharacterStore.getState().order;
    expect(screen.getByTestId('location')).toHaveTextContent(`/character/${id}`);
    expect(useCharacterStore.getState().characters[id!]).toMatchObject({
      name: 'Mira',
      className: 'wizard',
      species: 'elf-xphb',
      hp: { max: 8 },
      languages: 'Common, Elvish, Draconic',
    });
    expect(useCharacterStore.getState().characters[id!]!.features[0]!.name).toBe(
      'Lineage: High Elf',
    );
    const spells = useCharacterStore.getState().characters[id!]!.spells;
    expect(
      spells.filter((spell) => spell.extra).map((spell) => [spell.name, spell.source]),
    ).toEqual([
      ['Prestidigitation', 'Elf'],
      ['Minor Illusion', 'Magic Initiate'],
      ['Ray of Frost', 'Magic Initiate'],
      ['Find Familiar', 'Magic Initiate'],
    ]);
    expect(spells.filter((spell) => !spell.extra && spell.level === 0)).toHaveLength(3);
    expect(spells.filter((spell) => !spell.prepared).map((spell) => spell.name)).toEqual([
      'Mage Armor',
      'Feather Fall',
    ]);
    expect(spells.find((spell) => spell.name === 'Prestidigitation')!.ability).toBe(
      'int',
    );
    expect(store().draft).toEqual(emptyDraft());
  });

  it('covers other classes, species, missing choices, and restarting', async () => {
    mount();
    fireEvent.click(await screen.findByRole('radio', { name: /^Fighter/ }));
    fireEvent.change(screen.getByLabelText('Starting level'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('radio', { name: /^Champion/ }));
    step('Species');
    fireEvent.click(radio(/^Human/));
    fireEvent.click(screen.getByLabelText('Small'));
    expect(
      within(screen.getByRole('group', { name: /^Skill proficiency/ })).getAllByRole(
        'checkbox',
      ),
    ).toHaveLength(18);
    check('Stealth');
    fireEvent.change(screen.getByLabelText('Origin feat'), {
      target: { value: 'alert' },
    });
    expect(screen.getByText('About Alert')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Show options from books other than/));
    fireEvent.click(radio(/^Boggart/));
    fireEvent.click(radio(/^Tiefling.*ft\.$/));
    fireEvent.click(screen.getByLabelText('Infernal'));
    fireEvent.click(screen.getByLabelText('Small'));
    step('Ability scores');
    expect(
      screen.getByText('Choose a background to add its ability score increases.'),
    ).toBeInTheDocument();
    step('Skills');
    expect(screen.queryByText(/From your background/)).toBeNull();
    step('Spells');
    expect(
      screen.getByText(
        'Your class does not cast spells at this level. You can skip this step.',
      ),
    ).toBeInTheDocument();
    step('Name');
    expect(screen.getByText('Tiefling, Small, Infernal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Background' }));
    expect(screen.getByRole('heading', { name: 'Background' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(store().draft.step).toBe('class');
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await act(async () => useDialogStore.getState().respond(false));
    expect(store().draft.classId).toBe('fighter');
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await act(async () => useDialogStore.getState().respond(true));
    expect(store().draft).toEqual(emptyDraft());
    step('Skills');
    expect(
      screen.getByText('Choose a class to see its skills and equipment.'),
    ).toBeInTheDocument();
    step('Name');
    expect(screen.getAllByText('-').length).toBeGreaterThan(3);
    fireEvent.click(screen.getByRole('button', { name: 'Blank sheet instead' }));
    const [id] = useCharacterStore.getState().order;
    expect(screen.getByTestId('location')).toHaveTextContent(`/character/${id}`);
  });

  it('creates characters from saved drafts with subclass spells and other lineages', async () => {
    act(() =>
      store().edit({
        step: 'spells',
        classId: 'druid',
        level: 3,
        subclass: 'Circle of the Land|XPHB',
        backgroundId: 'sage',
        plus2: 'wis',
        plus1: 'con',
        speciesId: 'elf',
        lineage: 'Lorwyn',
        speciesSkills: ['insight'],
        order: 'warden',
        spellAbilities: { background: 'wis', species: 'wis' },
        speciesSpells: ['druidcraft'],
        equipmentPicks: { 'class:3': 'sprig-of-mistletoe' },
        arrayAssign: { str: 5, dex: 2, con: 1, int: 3, wis: 0, cha: 4 },
        classSkills: ['animal-handling', 'nature'],
        classEquipment: 'A',
        backgroundEquipment: 'A',
        languages: ['elvish', 'giant'],
        name: 'Rowan',
      }),
    );
    mount();
    for (const group of await screen.findAllByRole('group', { name: /chosen$/ })) {
      const max = Number(/of (\d+) chosen/.exec(group.textContent!)![1]);
      within(group)
        .getAllByRole('checkbox')
        .slice(0, max)
        .forEach((box) => fireEvent.click(box));
    }
    step('Skills');
    expect(screen.getByLabelText('Druidic Focus from your equipment')).toHaveValue(
      'sprig-of-mistletoe',
    );
    expect(screen.getByText('You also know: Common, Druidic.')).toBeInTheDocument();
    step('Species');
    expect(screen.getByLabelText('Lorwyn')).toBeChecked();
    step('Name');
    expect(screen.getByText('Elf, Lorwyn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    const [druid] = useCharacterStore.getState().order;
    expect(useCharacterStore.getState().characters[druid!]).toMatchObject({
      subclass: 'Circle of the Land|XPHB',
      languages: 'Common, Druidic, Elvish, Giant',
      features: [
        expect.objectContaining({ name: 'Lineage: Lorwyn' }),
        expect.objectContaining({
          name: 'Primal Order: Warden',
          grants: { armor: ['medium'], weapons: ['martial'] },
        }),
      ],
    });
    cleanup();
    act(() =>
      store().edit({
        step: 'details',
        classId: 'fighter',
        backgroundId: 'soldier',
        plus2: 'str',
        plus1: 'con',
        speciesId: 'human',
        size: 'M',
        originFeat: 'alert',
        speciesSkills: ['stealth'],
        arrayAssign: { str: 0, dex: 2, con: 1, int: 5, wis: 3, cha: 4 },
        classSkills: ['acrobatics', 'perception'],
        classEquipment: 'C',
        backgroundEquipment: 'B',
        languages: ['orc', 'giant'],
        name: 'Bryn',
        toolPicks: { background: 'dice-set' },
        fightingStyle: 'defense',
        masteries: ['longsword', 'shortbow', 'dagger'],
      }),
    );
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Create character' }));
    const fighter = useCharacterStore.getState().order[1]!;
    expect(useCharacterStore.getState().characters[fighter]!.features).toEqual([
      expect.objectContaining({ name: 'Size: Medium' }),
      expect.objectContaining({ name: 'Alert', featId: 'alert' }),
      expect.objectContaining({
        name: 'Proficiencies',
        notes: 'Dice Set',
        source: 'Soldier',
        grants: { tools: ['Dice Set'], toolChoice: 'background' },
      }),
      expect.objectContaining({ name: 'Defense', featId: 'defense' }),
      expect.objectContaining({ name: 'Weapon Mastery: Longsword, Shortbow, Dagger' }),
    ]);
    expect(useCharacterStore.getState().characters[fighter]!.features[1]!.notes).not.toBe(
      '',
    );
  });

  it('asks for a Divine Order and Magic Initiate spells from two lists', async () => {
    act(() =>
      store().edit({
        step: 'class',
        classId: 'cleric',
        backgroundId: 'acolyte',
        plus2: 'wis',
        plus1: 'int',
        speciesId: 'human',
        size: 'M',
        speciesSkills: ['stealth'],
        originFeat: 'magic-initiate',
        spellAbilities: { background: 'wis', origin: 'wis' },
        equipmentPicks: { 'class:3': 'emblem' },
        arrayAssign: { str: 4, dex: 2, con: 1, int: 3, wis: 0, cha: 5 },
        classSkills: ['history', 'medicine'],
        classEquipment: 'A',
        backgroundEquipment: 'B',
        languages: ['elvish', 'giant'],
        name: 'Vale',
      }),
    );
    mount();
    expect(
      await screen.findByRole('group', { name: 'Divine Order' }),
    ).toBeInTheDocument();
    fireEvent.click(radio(/^Thaumaturge/));
    expect(store().draft.order).toBe('thaumaturge');
    step('Spells');
    expect(screen.getByRole('group', { name: /^Cantrips/ })).toHaveTextContent(
      /of 4 chosen/,
    );
    expect(
      screen.getAllByRole('heading', { name: 'Spells from Magic Initiate' }),
    ).toHaveLength(2);
    const lists = screen.getByLabelText('Spell list');
    expect(within(lists).queryByRole('option', { name: 'Cleric' })).toBeNull();
    fireEvent.change(lists, { target: { value: 'Druid' } });
    expect(screen.getByRole('group', { name: /^Druid cantrips/ })).toBeInTheDocument();
    checkIn(/^Cantrips/, 'Guidance', 'Light', 'Mending', 'Thaumaturgy');
    checkIn(/^Prepared spells/, 'Bless', 'Command', 'Cure Wounds', 'Healing Word');
    checkIn(/^Cleric cantrips/, 'Sacred Flame', 'Spare the Dying');
    checkIn(/^Cleric level 1 spell/, 'Sanctuary');
    expect(
      within(screen.getByRole('group', { name: /^Druid cantrips/ })).queryByRole(
        'checkbox',
        { name: /^Guidance/ },
      ),
    ).toBeNull();
    checkIn(/^Druid cantrips/, 'Druidcraft', 'Produce Flame');
    checkIn(/^Druid level 1 spell/, 'Goodberry');
    step('Name');
    expect(screen.getByText(/Cleric 1, Thaumaturge/)).toBeInTheDocument();
    expect(screen.getByText(/Sanctuary/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    const [id] = useCharacterStore.getState().order;
    const vale = useCharacterStore.getState().characters[id!]!;
    expect(vale.features.map((feature) => feature.name)).toContain(
      'Divine Order: Thaumaturge',
    );
    expect(vale.spells.filter((spell) => spell.extra).map((spell) => spell.name)).toEqual(
      [
        'Sacred Flame',
        'Spare the Dying',
        'Sanctuary',
        'Druidcraft',
        'Produce Flame',
        'Goodberry',
      ],
    );
  });

  it('says that only 2024 rules are available when the content is set to 2014', () => {
    useContentModeStore.setState({ mode: '2014' });
    mount();
    expect(screen.getByText(/builds characters with the 2024 rules only/)).toBeVisible();
    cleanup();
    useContentModeStore.setState({ mode: '2024' });
    mount();
    expect(screen.queryByText(/builds characters with the 2024 rules only/)).toBeNull();
  });

  it('offers Fumble subclasses and spells only when enabled or already chosen', async () => {
    act(() =>
      store().edit({
        step: 'class',
        classId: 'warlock',
        level: 3,
        subclass: 'Great Serpent|Fumble',
      }),
    );
    mount();
    expect(await screen.findByRole('radio', { name: /^Great Serpent/ })).toBeChecked();
    act(() => store().edit({ subclass: '' }));
    expect(screen.queryByRole('radio', { name: /^Great Serpent/ })).toBeNull();
    act(() => store().edit({ step: 'spells' }));
    expect(await screen.findByRole('heading', { name: 'Spells' })).toBeInTheDocument();
    expect(screen.queryByText('Breath of Belladonna')).toBeNull();
    act(() => store().edit({ spells: ['breath-of-belladonna'] }));
    expect(screen.getByText('Breath of Belladonna')).toBeInTheDocument();
    act(() => store().edit({ spells: [] }));
    act(() => setExtras(true));
    expect(screen.getByText('Breath of Belladonna')).toBeInTheDocument();
    act(() => setExtras(false));
  });

  it('loads in Polish and retries after an error', async () => {
    mocks.fail = true;
    mount('/pl/character/new');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    mocks.fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    fireEvent.click(await screen.findByRole('radio', { name: /^Czarodziej/ }));
    fireEvent.click(screen.getByRole('button', { name: /^\d+ Gatunek/ }));
    fireEvent.click(screen.getByRole('radio', { name: /^Diabelstwo/ }));
    expect(screen.getByLabelText('Piekielna')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Piekielna'));
    expect(screen.getByLabelText('Mały')).toBeInTheDocument();
  });
});

describe('random characters and warnings', () => {
  it('fills a random character and asks before replacing choices', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.42);
    mount();
    await screen.findByRole('radio', { name: /^Wizard/ });
    fireEvent.click(screen.getByRole('button', { name: 'Random character' }));
    await waitFor(() => expect(store().draft.name).not.toBe(''));
    expect(useDialogStore.getState().request).toBeNull();
    expect(store().draft.step).toBe('details');
    expect(
      screen.getByText('Everything is chosen. Create the character to open its sheet.'),
    ).toBeInTheDocument();
    const first = store().draft;
    act(() => store().edit({ name: 'Mine' }));
    const again = (item: RegExp) => {
      fireEvent.click(screen.getByRole('button', { name: 'Random character' }));
      fireEvent.click(screen.getByRole('menuitem', { name: item }));
    };
    again(/^Any class/);
    await act(async () => useDialogStore.getState().respond(false));
    expect(store().draft.name).toBe('Mine');
    again(/^Any class/);
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(store().draft.name).toBe(first.name));
    expect(store().draft.classId).toBe(first.classId);
    act(() => store().edit({ step: 'class' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Wizard/ }));
    again(/^Keep the class: Wizard/);
    await act(async () => useDialogStore.getState().respond(true));
    await waitFor(() => expect(store().draft.step).toBe('details'));
    expect(store().draft.classId).toBe('wizard');
  });

  it('leaves the name empty when no names can be loaded', async () => {
    loadNameSets.clear();
    mount();
    await screen.findByRole('radio', { name: /^Wizard/ });
    mocks.fail = true;
    fireEvent.click(screen.getByRole('button', { name: 'Random character' }));
    await waitFor(() => expect(store().draft.classId).not.toBe(''));
    expect(store().draft.name).toBe('');
    expect(screen.getByText('A name')).toBeInTheDocument();
  });

  it('lists choices worth checking with a way back to their step', async () => {
    act(() =>
      store().edit({
        step: 'details',
        classId: 'wizard',
        backgroundId: 'sage',
        plus2: 'wis',
        plus1: 'con',
        speciesId: 'elf',
        lineage: 'High Elf',
        speciesSkills: ['arcana'],
        arrayAssign: { str: 0, dex: 1, con: 5, int: 4, wis: 2, cha: 3 },
        classSkills: ['history', 'investigation'],
        name: 'Ash',
      }),
    );
    mount();
    expect(await screen.findByText('Worth checking')).toBeInTheDocument();
    expect(
      screen.getByText('You are proficient in Arcana twice. Pick another skill instead.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Intelligence is the main ability of your class (Wizard), but it is only 10. Most characters start with 15 or more there.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Constitution 9 lowers your hit points at every level.'),
    ).toBeInTheDocument();
    const item = screen.getByText(/proficient in History twice/).closest('li')!;
    fireEvent.click(within(item).getByRole('button', { name: /^Go to/ }));
    expect(store().draft.step).toBe('equipment');
  });
});

describe('custom background', () => {
  it('builds a 2024 custom background and puts it on the character', async () => {
    act(() =>
      store().edit({
        step: 'background',
        classId: 'fighter',
        speciesId: 'dwarf',
        arrayAssign: { str: 0, dex: 2, con: 1, int: 5, wis: 3, cha: 4 },
        classSkills: ['acrobatics', 'perception'],
        classEquipment: 'C',
        languages: ['orc', 'giant'],
        name: 'Gorm',
        fightingStyle: 'defense',
        masteries: ['longsword', 'shortbow', 'dagger'],
      }),
    );
    mount();
    fireEvent.click(await screen.findByRole('radio', { name: /^Custom background/ }));
    expect(
      screen.getByText(/A custom background follows the 2024 rules/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Ability score increases:/)).toBeNull();
    step('Name');
    expect(
      screen.getByText(/A name, three abilities, an origin feat, two skills, and a tool/),
    ).toBeInTheDocument();
    step('Background');
    fireEvent.change(screen.getByLabelText('Background name'), {
      target: { value: "Ship's Cook" },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'Fed a pirate crew for years.' },
    });
    fireEvent.change(screen.getByLabelText('Origin feat'), {
      target: { value: 'alert' },
    });
    check('Wisdom', 'Strength', 'Constitution');
    check('Athletics', 'Survival');
    fireEvent.change(screen.getByLabelText('Tool proficiency'), {
      target: { value: "Cook's Utensils" },
    });
    expect(
      document.querySelector('datalist option[value="Cook\'s Utensils"]'),
    ).not.toBeNull();
    fireEvent.change(screen.getByLabelText('Equipment option A, one item per line'), {
      target: { value: 'Dagger\n2 Pouch\nLucky spoon x3' },
    });
    fireEvent.change(screen.getByLabelText('Coins in option A (GP)'), {
      target: { value: '12' },
    });
    expect(store().draft.custom!.abilities).toEqual(['str', 'con', 'wis']);
    expect(
      screen.getByText('Ability score increases: Strength, Constitution, Wisdom'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'str' },
    });
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'con' },
    });
    step('Skills');
    expect(screen.getByText(/Athletics, Survival/)).toBeInTheDocument();
    const option = screen.getByText(/Dagger, 2 x Pouch, 3 x Lucky spoon, 12 GP/);
    fireEvent.click(option);
    step('Name');
    expect(screen.getByText("Ship's Cook")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    const id = useCharacterStore.getState().order[0]!;
    const gorm = useCharacterStore.getState().characters[id]!;
    expect(gorm).toMatchObject({
      background: "Ship's Cook",
      toolProficiencies: "Cook's Utensils",
      abilities: { str: 17 },
    });
    expect(gorm.skillProficiencies).toEqual(
      expect.arrayContaining(['athletics', 'survival']),
    );
    expect(gorm.features).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "Ship's Cook",
          source: 'Custom background',
          notes: 'Fed a pirate crew for years.',
        }),
        expect.objectContaining({
          name: 'Alert',
          featId: 'alert',
          source: "Ship's Cook",
        }),
      ]),
    );
    expect(gorm.inventory).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Dagger', itemId: 'dagger' }),
        expect.objectContaining({ name: 'Lucky spoon', quantity: 3 }),
      ]),
    );
  });

  it('lists homebrew species and backgrounds next to the core options', async () => {
    useHomebrewStore.getState().loadStored();
    const homebrew = useHomebrewStore.getState();
    const speciesId = homebrew.addForm(
      {
        ...(blankForm('species') as SpeciesForm),
        name: { en: 'Emberkin' },
        skillChoices: 1,
      },
      'en',
    );
    const backgroundId = homebrew.addForm(
      {
        ...(blankForm('background') as BackgroundForm),
        name: { en: 'Ember Keeper' },
        abilities: ['str', 'con', 'cha'],
        skills: ['athletics', 'survival'],
        feat: 'alert',
        featName: { en: 'Alert' },
        equipment: 'Dagger',
        gold: 5,
      },
      'en',
    );
    act(() =>
      store().edit({
        step: 'background',
        classId: 'fighter',
        arrayAssign: { str: 0, dex: 2, con: 1, int: 5, wis: 3, cha: 4 },
        classSkills: ['acrobatics', 'perception'],
        classEquipment: 'C',
        languages: ['orc', 'giant'],
        name: 'Ash',
        fightingStyle: 'defense',
        masteries: ['longsword', 'shortbow', 'dagger'],
      }),
    );
    mount();
    const background = await screen.findByRole('radio', { name: /^Ember Keeper/ });
    expect(background).toHaveAccessibleName(/Strength, Constitution, Charisma, Alert/);
    fireEvent.click(background);
    fireEvent.change(screen.getByLabelText('Increase by 2'), {
      target: { value: 'str' },
    });
    fireEvent.change(screen.getByLabelText('Increase by 1'), {
      target: { value: 'con' },
    });
    step('Species');
    fireEvent.click(screen.getByRole('radio', { name: /^Emberkin/ }));
    check('History');
    step('Skills');
    fireEvent.click(screen.getByText(/Dagger, 5 GP/));
    step('Name');
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    const id = useCharacterStore.getState().order[0]!;
    const ash = useCharacterStore.getState().characters[id]!;
    expect(ash).toMatchObject({ background: backgroundId, species: speciesId });
    expect(ash.skillProficiencies).toEqual(
      expect.arrayContaining(['athletics', 'survival', 'history']),
    );
    useHomebrewStore.setState({ entries: [] });
  });

  it('creates a character with a homebrew class and its subclass', async () => {
    useHomebrewStore.getState().loadStored();
    const homebrew = useHomebrewStore.getState();
    const classId = homebrew.addForm(
      {
        ...(blankForm('class') as ClassForm),
        name: { en: 'Emberwright' },
        hitDie: 'd10',
        primaryAbilities: ['str'],
        savingThrows: ['str', 'con'],
        skillCount: 2,
        skillOptions: ['athletics', 'history', 'survival'],
        features: [{ level: 1, name: { en: 'Kindle' }, description: { en: 'Fire.' } }],
        equipment: 'Dagger',
        gold: 2,
      },
      'en',
    );
    homebrew.addSubclass({
      className: 'Emberwright',
      parentClassId: classId,
      name: 'Forge',
      source: 'HB',
      features: [{ level: 3, name: 'Anvil', entries: ['Strike.'] }],
    });
    act(() =>
      store().edit({
        step: 'class',
        classId,
        level: 3,
        backgroundId: 'sage',
        plus2: 'con',
        plus1: 'int',
        speciesId: 'dwarf',
        arrayAssign: { str: 0, dex: 2, con: 1, int: 3, wis: 5, cha: 4 },
        classSkills: ['athletics', 'survival'],
        classEquipment: 'A',
        backgroundEquipment: 'A',
        languages: ['elvish', 'giant'],
        name: 'Brann',
        spellAbilities: { background: 'int' },
        featSpells: {
          background: {
            list: 'Wizard',
            cantrips: ['minor-illusion', 'ray-of-frost'],
            spells: ['find-familiar'],
          },
        },
      }),
    );
    mount();
    expect(await screen.findByRole('radio', { name: /^Emberwright/ })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: /^Forge/ }));
    step('Skills');
    expect(screen.getByText(/Dagger, 2 GP/)).toBeInTheDocument();
    step('Name');
    expect(screen.getByRole('button', { name: 'Create character' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Create character' }));
    const id = useCharacterStore.getState().order[0]!;
    expect(useCharacterStore.getState().characters[id]).toMatchObject({
      className: classId,
      subclass: 'Forge|HB',
      level: 3,
    });
    useHomebrewStore.setState({ entries: [] });
  });

  it('shows the background name fallback and keeps the custom draft when switching', async () => {
    act(() =>
      store().edit({
        step: 'equipment',
        backgroundId: 'custom',
        custom: {
          name: '',
          description: '',
          abilities: ['str', 'dex', 'con'],
          feat: '',
          skills: [],
          tool: '',
          items: '',
          gp: 0,
        },
      }),
    );
    mount();
    expect(
      await screen.findByText('Custom background starting equipment'),
    ).toBeInTheDocument();
    step('Background');
    fireEvent.click(screen.getByRole('radio', { name: /^Acolyte/ }));
    expect(store().draft.custom!.abilities).toEqual(['str', 'dex', 'con']);
    fireEvent.click(screen.getByRole('radio', { name: /^Custom background/ }));
    expect(screen.getByRole('checkbox', { name: 'Dexterity' })).toBeChecked();
  });
});

describe('creator store', () => {
  it('clears dependent choices and follows other tabs', async () => {
    act(() => {
      store().edit({ classSkills: ['arcana'], subclass: 'x', speciesSkills: ['a'] });
      store().setClass('wizard');
      store().setSpecies('human');
      store().setBackground('sage');
      store().setLevel(5);
    });
    expect(store().draft).toMatchObject({
      classId: 'wizard',
      classSkills: [],
      speciesSkills: [],
      backgroundId: 'sage',
      level: 5,
      subclass: '',
    });
    act(() => store().edit({ subclass: 'Evoker|XPHB' }));
    act(() => store().setLevel(4));
    expect(store().draft.subclass).toBe('Evoker|XPHB');
    const rehydrate = vi.spyOn(useCreatorStore.persist, 'rehydrate');
    localStorage.setItem(
      CREATOR_KEY,
      JSON.stringify({ state: { draft: { ...emptyDraft(), name: 'Ana' } }, version: 1 }),
    );
    window.dispatchEvent(new StorageEvent('storage', { key: CREATOR_KEY }));
    await waitFor(() => expect(rehydrate).toHaveBeenCalled());
    await waitFor(() => expect(store().draft.name).toBe('Ana'));
    localStorage.setItem(
      CREATOR_KEY,
      JSON.stringify({ state: { draft: 1 }, version: 1 }),
    );
    await act(async () => useCreatorStore.persist.rehydrate());
    expect(store().draft.name).toBe('Ana');
    localStorage.setItem(CREATOR_KEY, JSON.stringify({ state: null, version: 1 }));
    await act(async () => useCreatorStore.persist.rehydrate());
    expect(store().draft.name).toBe('Ana');
  });
});
