import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import builder from '@/data/generated/builder.json';
import {
  setExtras,
  TEST_PROFILE_ID,
  testProfile,
} from '@/features/campaign/testCampaign';
import { useCampaignStore } from '@/features/campaign/store';
import { useCharacterStore } from '@/features/character/store';
import { clearSpellbookCatalog } from '@/features/spellbook/catalog';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { defaultStatgen } from '@/features/statgen/model';
import { useStatgenStore } from '@/features/statgen/store';
import { CreatorPage } from './CreatorPage';
import { loadCreatorData } from './data';
import { useCreatorStore } from './store';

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

describe('creator choices', () => {
  it('asks for subclass and feat choices and puts them on the sheet', async () => {
    act(() =>
      store().edit({
        step: 'features',
        classId: 'bard',
        level: 4,
        backgroundId: 'soldier',
        improvements: [{ level: 4, feat: 'skill-expert', abilities: ['cha'], max: 20 }],
      }),
    );
    act(() => store().setSubclass('College of Lore|XPHB'));
    mount();
    const lore = await screen.findByRole('group', {
      name: /^College of Lore: skill prof/,
    });
    expect(within(lore).queryByRole('checkbox', { name: 'Athletics' })).toBeNull();
    for (const name of ['Arcana', 'History', 'Nature'])
      fireEvent.click(within(lore).getByRole('checkbox', { name }));
    expect(store().draft.gainPicks).toEqual({
      'subclass:0:training': ['skill:arcana', 'skill:history', 'skill:nature'],
    });
    const expert = screen.getByRole('group', { name: /^Skill Expert: skill prof/ });
    expect(within(expert).queryByRole('checkbox', { name: 'Arcana' })).toBeNull();
    fireEvent.click(within(expert).getByRole('checkbox', { name: 'Religion' }));
    fireEvent.click(
      within(screen.getByRole('group', { name: /^Skill Expert: Expertise/ })).getByRole(
        'checkbox',
        { name: 'Religion' },
      ),
    );
    expect(Object.keys(store().draft.gainPicks!)).toHaveLength(3);
    fireEvent.change(
      within(screen.getByRole('group', { name: 'Level 4: feat' })).getByLabelText('Feat'),
      { target: { value: 'actor' } },
    );
    expect(Object.keys(store().draft.gainPicks!)).toEqual(['subclass:0:training']);
    act(() => store().setSubclass(''));
    expect(store().draft.gainPicks).toEqual({});
  });

  it('asks for class features at higher levels', async () => {
    act(() =>
      store().edit({
        step: 'features',
        classId: 'fighter',
        level: 4,
        subclass: 'Champion|XPHB',
        backgroundId: 'soldier',
        plus2: 'str',
        plus1: 'con',
        arrayAssign: { str: 0, dex: 2, con: 1, int: 5, wis: 3, cha: 4 },
      }),
    );
    mount();
    const level = await screen.findByRole('group', { name: 'Level 4: feat' });
    fireEvent.change(within(level).getByLabelText('Feat'), {
      target: { value: 'ability-score-improvement' },
    });
    fireEvent.change(within(level).getByLabelText('Ability score 1'), {
      target: { value: 'str' },
    });
    fireEvent.change(within(level).getByLabelText('Ability score 2'), {
      target: { value: 'con' },
    });
    expect(store().draft.improvements).toEqual([
      { level: 4, feat: 'ability-score-improvement', abilities: ['str', 'con'], max: 20 },
    ]);
    fireEvent.change(within(level).getByLabelText('Feat'), {
      target: { value: 'great-weapon-master' },
    });
    expect(within(level).queryByLabelText('Ability score 2')).toBeNull();
    fireEvent.change(within(level).getByLabelText('Ability score 1'), {
      target: { value: 'str' },
    });
    expect(store().draft.improvements![0]).toMatchObject({
      feat: 'great-weapon-master',
      abilities: ['str'],
    });
    expect(
      within(within(level).getByLabelText('Feat')).queryByRole('option', {
        name: 'Boon of Fate',
      }),
    ).toBeNull();
    const styles = screen.getByLabelText('Fighting Style');
    expect(within(styles).queryByRole('option', { name: 'Druidic Warrior' })).toBeNull();
    fireEvent.change(styles, { target: { value: 'defense' } });
    expect(store().draft.fightingStyle).toBe('defense');
    checkIn(/^Weapon Mastery/, 'Greatsword', 'Longbow', 'Dagger', 'Handaxe');
    expect(store().draft.masteries).toHaveLength(4);
    cleanup();
    act(() => store().reset());
    act(() => store().edit({ step: 'features', classId: 'ranger', level: 2 }));
    mount();
    fireEvent.change(await screen.findByLabelText('Fighting Style'), {
      target: { value: 'druidic-warrior' },
    });
    step('Spells');
    expect(
      screen.getByRole('heading', { name: 'Spells from Druidic Warrior' }),
    ).toBeInTheDocument();
    checkIn(/^Druid cantrips/, 'Guidance', 'Druidcraft');
    expect(store().draft.featSpells?.style?.cantrips).toEqual(['guidance', 'druidcraft']);
    step('Class features');
    fireEvent.change(screen.getByLabelText('Fighting Style'), {
      target: { value: 'archery' },
    });
    expect(store().draft.featSpells?.style).toBeUndefined();
  });

  it('picks invocations, Pact of the Tome spells, metamagic and expertise', async () => {
    act(() => store().edit({ step: 'features', classId: 'warlock', level: 2 }));
    mount();
    const group = await screen.findByRole('group', { name: /^Eldritch Invocations/ });
    expect(
      within(group).queryByRole('checkbox', { name: /^Thirsting Blade/ }),
    ).toBeNull();
    checkIn(
      /^Eldritch Invocations/,
      'Pact of the Tome',
      'Agonizing Blast',
      'Eldritch Mind',
    );
    step('Spells');
    expect(
      screen.getByRole('heading', { name: 'Spells from Pact of the Tome' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Spell list')).toBeNull();
    const rituals = within(
      screen.getByRole('group', { name: /^Any class level 1 spell/ }),
    );
    expect(rituals.getByRole('checkbox', { name: /^Detect Magic/ })).toBeInTheDocument();
    expect(rituals.queryByRole('checkbox', { name: /^Magic Missile/ })).toBeNull();
    const cantrips = within(screen.getByRole('group', { name: /^Any class cantrip/ }));
    expect(cantrips.getByRole('checkbox', { name: /^Fire Bolt/ })).toBeInTheDocument();
    step('Class features');
    checkIn(/^Eldritch Invocations/, 'Pact of the Tome');
    expect(store().draft.invocations).toEqual(['agonizing-blast', 'eldritch-mind']);
    cleanup();
    act(() => store().reset());
    act(() =>
      store().edit({
        step: 'features',
        classId: 'rogue',
        level: 1,
        backgroundId: 'criminal',
        classSkills: ['acrobatics', 'perception', 'deception', 'insight'],
      }),
    );
    mount();
    await screen.findByRole('group', { name: /^Expertise/ });
    checkIn(/^Expertise/, 'Stealth', 'Perception');
    expect(store().draft.expertise).toEqual(['stealth', 'perception']);
    cleanup();
    act(() => store().reset());
    act(() => store().edit({ step: 'features', classId: 'sorcerer', level: 2 }));
    mount();
    await screen.findByRole('group', { name: /^Metamagic/ });
    checkIn(/^Metamagic/, 'Quickened Spell', 'Twinned Spell');
    expect(store().draft.metamagic).toEqual(['quickened-spell', 'twinned-spell']);
    cleanup();
    act(() => store().reset());
    act(() => store().edit({ step: 'features', classId: 'monk' }));
    mount();
    expect(
      await screen.findByText('Your class has nothing to choose here at this level.'),
    ).toBeInTheDocument();
    cleanup();
    act(() => store().reset());
    act(() => store().edit({ step: 'features' }));
    mount();
    expect(
      await screen.findByText('Choose a class to see what it lets you choose.'),
    ).toBeInTheDocument();
  });

  it('asks for species, background and equipment choices', async () => {
    act(() =>
      store().edit({
        step: 'species',
        classId: 'cleric',
        backgroundId: 'mist-wanderer',
        speciesId: 'elf-high',
        classEquipment: 'A',
        backgroundEquipment: 'A',
      }),
    );
    mount();
    await screen.findByRole('group', { name: /^Cantrip from your species/ });
    checkIn(/^Cantrip from your species/, 'Fire Bolt');
    expect(store().draft.speciesSpells).toEqual(['fire-bolt']);
    expect(screen.queryByLabelText(/^Spellcasting ability/)).toBeNull();
    act(() => store().setSpecies('human-mark-of-making'));
    fireEvent.change(await screen.findByLabelText("Tool proficiency: Artisan's Tools"), {
      target: { value: 'smith-s-tools' },
    });
    expect(store().draft.toolPicks).toEqual({ species: 'smith-s-tools' });
    act(() => store().setSpecies('human'));
    fireEvent.change(await screen.findByLabelText('Origin feat'), {
      target: { value: 'skilled' },
    });
    checkIn(/^Skilled: proficiencies/, 'History', 'Lute', 'Dice Set');
    expect(store().draft.featPicks).toEqual({ origin: ['history', 'lute', 'dice-set'] });
    act(() => store().setSpecies('elf-xphb'));
    fireEvent.click(await screen.findByLabelText('Drow'));
    fireEvent.change(screen.getByLabelText(/^Spellcasting ability/), {
      target: { value: 'cha' },
    });
    expect(store().draft.spellAbilities).toEqual({ species: 'cha' });
    step('Background');
    fireEvent.change(screen.getByLabelText("Tool proficiency: Artisan's Tools"), {
      target: { value: 'smith-s-tools' },
    });
    const gift = screen.getByLabelText('Second feat');
    expect(within(gift).getAllByRole('option').length).toBeGreaterThan(5);
    fireEvent.change(gift, {
      target: { value: within(gift).getAllByRole('option')[1]!.getAttribute('value') },
    });
    expect(store().draft.extraFeat).not.toBe('');
    step('Skills');
    fireEvent.change(screen.getByLabelText('Holy Symbol from your equipment'), {
      target: { value: 'emblem' },
    });
    expect(store().draft.equipmentPicks).toEqual({ 'class:3': 'emblem' });
    expect(screen.queryByLabelText(/Artisan's Tools from your equipment/)).toBeNull();
    step('Class features');
    expect(
      screen.getByText('Your class has nothing to choose here at this level.'),
    ).toBeInTheDocument();
  });

  it('keeps choices working when data or earlier picks are missing', async () => {
    act(() =>
      store().edit({
        step: 'species',
        classId: 'fighter',
        speciesId: 'human',
        originFeat: 'skilled',
        featPicks: { background: ['insight'] },
      }),
    );
    mount();
    const skilled = await screen.findByRole('group', { name: /^Skilled: proficiencies/ });
    expect(within(skilled).queryByRole('checkbox', { name: /^Insight/ })).toBeNull();
    act(() =>
      store().edit({ speciesId: 'half-elf', originFeat: '', languages: ['elvish'] }),
    );
    step('Skills');
    const languages = within(screen.getByRole('group', { name: /^Languages/ }));
    expect(languages.getByRole('checkbox', { name: /^Elvish/ })).toBeInTheDocument();
    expect(screen.getByText('You also know: Common, Elvish.')).toBeInTheDocument();
  });

  it('fills improvements in any order and resets the cap without a feat', async () => {
    act(() =>
      store().edit({
        step: 'features',
        classId: 'fighter',
        level: 6,
        arrayAssign: { str: 0, dex: 2, con: 1, int: 5, wis: 3, cha: 4 },
      }),
    );
    mount();
    const six = await screen.findByRole('group', { name: 'Level 6: feat' });
    fireEvent.change(within(six).getByLabelText('Feat'), {
      target: { value: 'ability-score-improvement' },
    });
    expect(store().draft.improvements).toEqual([
      { level: 0, feat: '', abilities: [] },
      { level: 6, feat: 'ability-score-improvement', abilities: [], max: 20 },
    ]);
    const four = screen.getByRole('group', { name: 'Level 4: feat' });
    fireEvent.change(within(four).getByLabelText('Feat'), {
      target: { value: 'great-weapon-master' },
    });
    fireEvent.change(within(four).getByLabelText('Feat'), { target: { value: '' } });
    expect(store().draft.improvements![0]).toEqual({
      level: 4,
      feat: '',
      abilities: [],
      max: 20,
    });
    cleanup();
    act(() => store().reset());
    act(() =>
      store().edit({
        step: 'features',
        classId: 'wizard',
        level: 2,
        backgroundId: 'sage',
        speciesId: 'elf-xphb',
        speciesSkills: ['perception'],
      }),
    );
    mount();
    const expertise = within(await screen.findByRole('group', { name: /^Expertise/ }));
    expect(expertise.getByRole('checkbox', { name: /^Arcana/ })).toBeInTheDocument();
    expect(expertise.queryByRole('checkbox', { name: /^Perception/ })).toBeNull();
  });

  it('shows spells that a campaign hides and blocks the background list', async () => {
    useCampaignStore.setState({
      profiles: [
        testProfile({
          blocked: [
            { id: 'wizard', name: 'Wizard', category: 'classes' },
            { id: 'dancing-lights', name: 'Dancing Lights', category: 'spells' },
          ],
        }),
      ],
      activeId: TEST_PROFILE_ID,
    });
    const draft = {
      ...store().draft,
      step: 'spells' as const,
      classId: 'cleric',
      backgroundId: 'sage',
      speciesId: 'elf-xphb',
      lineage: 'Drow',
    };
    delete draft.bookSpells;
    useCreatorStore.setState({ draft });
    mount();
    expect(
      await screen.findByRole('heading', { name: 'Spells from Magic Initiate' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /^Wizard cantrips/ })).toBeInTheDocument();
    expect(screen.queryByText(/Dancing Lights/)).toBeNull();
    cleanup();
    act(() => setExtras(false));
    const sage = builder.backgrounds.sage as { featLabel: string };
    const label = sage.featLabel;
    sage.featLabel = 'Magic Initiate';
    try {
      act(() => store().reset());
      act(() =>
        store().edit({
          step: 'spells',
          classId: 'fighter',
          backgroundId: 'sage',
          speciesId: 'human',
          originFeat: 'magic-initiate',
          featSpells: { background: { list: 'Cleric', cantrips: [], spells: [] } },
        }),
      );
      loadCreatorData.clear();
      mount();
      const lists = await screen.findAllByLabelText('Spell list');
      expect(within(lists[1]!).queryByRole('option', { name: 'Cleric' })).toBeNull();
      expect(
        within(lists[1]!).getByRole('option', { name: 'Druid' }),
      ).toBeInTheDocument();
    } finally {
      sage.featLabel = label;
    }
  });

  it('reads drafts saved before spellbook and feat picks existed', async () => {
    const draft = {
      ...store().draft,
      step: 'spells' as const,
      classId: 'wizard',
      speciesId: 'human',
      originFeat: 'skilled',
    };
    delete draft.bookSpells;
    delete draft.featPicks;
    useCreatorStore.setState({ draft });
    mount();
    expect(
      await screen.findByRole('group', { name: /^Other spells in your spellbook/ }),
    ).toBeInTheDocument();
    step('Species');
    expect(
      screen.getByRole('group', { name: /^Skilled: proficiencies/ }),
    ).toBeInTheDocument();
  });

  it('asks for instruments, a later skill, a strike, and the Mystic Arcanum', async () => {
    act(() => store().edit({ step: 'equipment', classId: 'bard' }));
    mount();
    fireEvent.click(await screen.findByRole('checkbox', { name: /^Lute/ }));
    expect(store().draft.classTools).toEqual(['lute']);

    act(() => {
      store().setClass('monk');
      store().edit({ step: 'equipment' });
    });
    expect(screen.getAllByRole('checkbox', { name: /Smith/ }).length).toBeGreaterThan(0);
    expect(screen.getByText(/The tool you chose for your class/)).toBeInTheDocument();

    act(() => {
      store().setClass('barbarian');
      store().edit({ step: 'features', level: 3, classSkills: ['athletics'] });
    });
    checkIn(/Extra class skill/, 'Nature');
    expect(store().draft.bonusSkills).toEqual(['nature']);

    act(() => {
      store().setClass('cleric');
      store().edit({ step: 'features', level: 7 });
    });
    checkIn(/Blessed Strikes/, 'Potent Spellcasting');
    expect(store().draft.strike).toBe('potent-spellcasting');
    checkIn(/Blessed Strikes/, 'Potent Spellcasting');
    expect(store().draft.strike).toBe('');

    act(() => {
      store().setClass('warlock');
      store().edit({ step: 'spells', level: 13 });
    });
    checkIn(/level 7 spell/, 'Finger of Death');
    expect(store().draft.arcana).toEqual(['', 'finger-of-death']);
    checkIn(/level 7 spell/, 'Finger of Death');
    expect(store().draft.arcana).toEqual(['', '']);
  });

  it('shows class steps as waiting until a class is chosen', async () => {
    mount();
    await screen.findByRole('navigation', { name: 'Creator steps' });
    expect(screen.getAllByText(/choose a class first/).length).toBe(3);
  });

  it('adds free school spells for a specialist Wizard', async () => {
    act(() => store().edit({ step: 'spells', classId: 'wizard', level: 3 }));
    act(() => store().setSubclass('Evoker|XPHB'));
    mount();
    const group = await screen.findByRole('group', {
      name: /^Free spells of your school \(Evocation\)/,
    });
    expect(group).toHaveAccessibleName(/0 of 2/);
    expect(within(group).queryByRole('checkbox', { name: /^Detect Magic/ })).toBeNull();
    fireEvent.click(within(group).getByRole('checkbox', { name: /^Burning Hands/ }));
    fireEvent.click(within(group).getByRole('checkbox', { name: /^Shatter/ }));
    expect(store().draft.schoolSpells).toHaveLength(2);
    expect(screen.getAllByRole('checkbox', { name: /^Shatter/ })).toHaveLength(1);
  });

  it('describes invocations and takes a repeatable one again', async () => {
    act(() => store().edit({ step: 'features', classId: 'warlock', level: 5 }));
    mount();
    const group = within(
      await screen.findByRole('group', { name: /^Eldritch Invocations/ }),
    );
    expect(group.queryByRole('checkbox', { name: /^Agonizing Blast \(2\)/ })).toBeNull();
    checkIn(/^Eldritch Invocations/, 'Agonizing Blast');
    fireEvent.click(group.getByRole('checkbox', { name: /^Agonizing Blast \(2\)/ }));
    expect(store().draft.invocations).toEqual(['agonizing-blast', 'agonizing-blast#2']);
    const about = group.getByText(': Agonizing Blast').closest('details')!;
    about.open = true;
    fireEvent(about, new Event('toggle'));
    expect(about).toHaveTextContent(/add your Charisma modifier/);
  });

  it('asks what an invocation gives', async () => {
    act(() =>
      store().edit({
        step: 'features',
        classId: 'warlock',
        level: 2,
        invocations: ['lessons-of-the-first-ones', 'armor-of-shadows'],
      }),
    );
    mount();
    const feats = await screen.findByRole('group', {
      name: /^Lessons of the First Ones/,
    });
    fireEvent.click(within(feats).getByRole('checkbox', { name: /^Skilled/ }));
    const skills = await screen.findByRole('group', { name: /^Skilled/ });
    fireEvent.click(within(skills).getByRole('checkbox', { name: /^Arcana/ }));
    expect(Object.values(store().draft.gainPicks!)).toEqual([
      ['skilled'],
      ['skill:arcana'],
    ]);
  });
});
