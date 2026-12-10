import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generatedItems } from '@/features/spellbook/testCatalog';
import { ConfirmDialog } from '@/features/ui/ConfirmDialog';
import { HomebrewPage } from './HomebrewPage';
import { loadOriginFeats } from './originFeats';
import {
  blankForm,
  formEntryParts,
  type BackgroundForm,
  type FeatForm,
  type HomebrewForm,
  type ItemForm,
} from './forms';
import {
  HOMEBREW_KEY,
  serializeHomebrew,
  useHomebrewStore,
  type HomebrewImportedEntry,
} from './store';

const mocks = vi.hoisted(() => ({ fail: false }));

vi.mock('@/features/compendium/categories', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/features/compendium/categories')>();
  return {
    ...actual,
    getCategory: (id: string) => ({
      ...actual.getCategory(id)!,
      load: () =>
        mocks.fail
          ? Promise.reject(new Error('offline'))
          : Promise.resolve(generatedItems(id)),
    }),
  };
});

vi.mock('@/data/compendium/overlay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/data/compendium/overlay')>();
  return {
    ...actual,
    loadLocalizedItems: async (
      id: string,
      load: () => Promise<Array<{ id: string; name: string }>>,
      locale: string,
    ) => {
      const items = await load();
      if (locale !== 'pl') return items;
      const names = JSON.parse(
        readFileSync(join(process.cwd(), 'src/data/generated/pl', `${id}.json`), 'utf8'),
      ) as Record<string, { name?: string }>;
      return items.map((item) => ({ ...item, name: names[item.id]?.name ?? item.name }));
    },
  };
});

function renderPage(path = '/homebrew') {
  const page = (
    <>
      <HomebrewPage />
      <ConfirmDialog />
    </>
  );
  const router = createMemoryRouter(
    [
      { path: '/homebrew', element: page },
      { path: '/pl/homebrew', element: page },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
}

function seedForm(form: HomebrewForm, id: string) {
  const parts = formEntryParts(form, 'en', id);
  localStorage.setItem(
    HOMEBREW_KEY,
    serializeHomebrew([
      {
        kind: 'imported',
        id,
        category: parts.category,
        name: parts.name,
        baseLocale: 'en',
        data: parts.data,
        translations: parts.translations,
        createdAt: 1,
        form,
      },
    ]),
  );
  useHomebrewStore.getState().loadStored();
}

const dialog = () => within(screen.getByRole('dialog'));
const click = (name: string | RegExp) =>
  fireEvent.click(dialog().getByRole('button', { name }));
const form = () =>
  within(
    [...screen.getByRole('dialog').querySelectorAll('form')].find(
      (element) => !element.closest('[hidden]'),
    )!,
  );
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(form().getByLabelText(label), { target: { value } });
const check = (label: string | RegExp) => fireEvent.click(form().getByLabelText(label));
const alert = () => screen.getByRole('alert');
const entries = () => useHomebrewStore.getState().entries as HomebrewImportedEntry[];
const waitClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
const open = (kind: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'New entry' }));
  click(kind);
};

describe('homebrew rules forms', () => {
  beforeEach(() => {
    mocks.fail = false;
    loadOriginFeats.clear();
    localStorage.clear();
    useHomebrewStore.getState().loadStored();
  });

  it('creates a spell with rules fields and a Polish translation', async () => {
    renderPage();
    open('Spell');
    click('Create spell');
    expect(alert()).toHaveTextContent('Enter a name in the base version.');
    type('Name', 'Ember Lance');
    type('Spell level', '3');
    type('School', 'Necromancy');
    type('Casting time', 'bonusAction');
    type('Range in feet', '2');
    click('Create spell');
    expect(alert()).toHaveTextContent('Range in feet must be a whole number from 5');
    type('Range in feet', '120');
    type('Duration', 'round');
    check('Concentration');
    expect(form().getByLabelText('Duration')).toHaveValue('minute');
    check('Concentration');
    check('Concentration');
    type('Duration', 'hour');
    check('Ritual');
    check('Verbal (V)');
    check('Somatic (S)');
    check('Verbal (V)');
    check('Material (M)');
    type('Material components, optional', 'a coal');
    check('Wizard');
    check('Cleric');
    check('Cleric');
    type('Description', 'Fire.');
    type('Higher-level slot or cantrip upgrade, optional', 'More fire.');
    click('Polski');
    expect(form().queryByLabelText('School')).toBeNull();
    expect(form().getByLabelText('Name')).toHaveAttribute('placeholder', 'Ember Lance');
    type('Name', 'Lanca Żaru');
    click('Base (EN)');
    type('Range', 'touch');
    expect(form().queryByLabelText('Range in feet')).toBeNull();
    type('Range', 'feet');
    click('Create spell');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      kind: 'imported',
      category: 'spells',
      name: 'Ember Lance',
      baseLocale: 'en',
      form: { kind: 'spell', level: 3, classes: ['Wizard'], ritual: true },
      data: {
        level: 3,
        school: 'Necromancy',
        castingTime: '1 bonus action',
        range: '120 feet',
        components: 'V, M (a coal)',
        duration: 'Concentration, up to 1 hour',
        entries: ['Fire.'],
      },
      translations: { pl: { name: 'Lanca Żaru', school: 'Nekromancja' } },
    });
  });

  it('checks weapon dice, regained charges and numbers before creating an item', async () => {
    renderPage();
    open('Item');
    type('Name', 'Ember Blade');
    type('Type', 'Melee Weapon');
    type('Rarity', '');
    type('Damage dice', 'eight');
    click('Create item');
    expect(alert()).toHaveTextContent('Enter damage dice such as 1d8');
    type('Damage dice', '1d10');
    type('Damage type', 'fire');
    type('Category', 'simple');
    type('Mastery', 'Vex');
    check('Finesse');
    check('Light');
    check('Light');
    type('Normal range (ft), optional', '20');
    type('Long range (ft), optional', '60');
    type('Weight (lb)', '3.5');
    type('Price', '15');
    type('Coin', 'sp');
    type('Attack and damage bonus', '2');
    type('Charges', '3');
    type('Charges return', 'long');
    type('Charges regained, optional', 'all');
    click('Create item');
    expect(alert()).toHaveTextContent('Enter regained charges as dice');
    type('Charges regained, optional', '1d4');
    type('Saving throw bonus', '1.5');
    click('Create item');
    expect(alert()).toHaveTextContent('Saving throw bonus must be a whole number');
    type('Saving throw bonus', '');
    check('Requires attunement');
    type('Attunement by, optional', 'a fighter');
    type('Description', 'Hot.');
    click('Create item');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      category: 'items',
      form: { kind: 'item', bonusSave: 0, weight: 3.5 },
      data: {
        type: 'Melee Weapon',
        rarity: '',
        damage: '1d10 fire',
        weaponCategory: 'simple',
        mastery: 'Vex',
        properties: 'Finesse',
        range: '20/60 ft.',
        weight: '3.5 lb.',
        value: '15 sp',
        attunement: 'Requires attunement by a fighter',
        bonuses: { attack: 2, damage: 2 },
        charges: { max: 3, reset: 'long', regain: '1d4' },
      },
    });
  });

  it('creates armor with its Armor Class and leaves optional numbers empty', async () => {
    renderPage();
    open('Item');
    type('Name', 'Ember Plate');
    type('Type', 'Heavy Armor');
    expect(form().queryByLabelText('Damage dice')).toBeNull();
    type('Armor Class', '19');
    type('Armor Class bonus', '1');
    click('Create item');
    await waitClosed();
    expect(entries()[0]!.data).toMatchObject({
      type: 'Heavy Armor',
      ac: '19',
      weight: '',
      bonuses: { ac: 1 },
    });
  });

  it('creates and edits a feat in the stored base language', async () => {
    renderPage('/pl/homebrew');
    fireEvent.click(screen.getByRole('button', { name: 'Nowy wpis' }));
    click('Atut');
    type('Nazwa', 'Zrodzony z Żaru');
    type('Kategoria atutu', 'General');
    type('Wymagania, opcjonalnie', 'Poziom 4+');
    type('Opis', 'Płoniesz.');
    click('Utwórz atut');
    await waitClosed();
    const created = entries()[0]!;
    expect(created).toMatchObject({
      baseLocale: 'pl',
      data: { name: 'Zrodzony z Żaru', category: 'Ogólny', prerequisite: 'Poziom 4+' },
      translations: { en: { category: 'General', prerequisite: 'Poziom 4+' } },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Edytuj Zrodzony z Żaru' }));
    expect(form().queryByLabelText(/JSON/)).toBeNull();
    click('English');
    type('Nazwa', 'Ember Born');
    click('Zapisz zmiany');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      id: created.id,
      translations: { en: { name: 'Ember Born' } },
    });
  });

  it('opens a stored item with its numbers and keeps them on save', async () => {
    const item = {
      ...(blankForm('item') as ItemForm),
      name: { en: 'Old Ring' },
      type: 'Ring' as const,
      weight: 2,
      value: 5,
      bonusAc: 1,
    };
    seedForm(item, 'hb-ring');
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Old Ring' }));
    expect(form().getByLabelText('Weight (lb)')).toHaveValue(2);
    expect(form().getByLabelText('Armor Class bonus')).toHaveValue(1);
    click('Save changes');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      id: 'hb-ring',
      data: { weight: '2 lb.', value: '5 gp', bonuses: { ac: 1 } },
    });
  });

  it('creates a species with speeds, traits and a translated trait', async () => {
    renderPage();
    open('Species');
    type('Name', 'Emberkin');
    type('Size', 'Small or Medium');
    type('Creature type', 'Fey');
    type('Speed (ft)', '35');
    type('Fly speed (ft), 0 for none', '30');
    type('Darkvision (ft), 0 for none', '400');
    click('Create species');
    expect(alert()).toHaveTextContent(
      'Darkvision (ft), 0 for none must be a whole number',
    );
    type('Darkvision (ft), 0 for none', '60');
    type('Skills of choice', '2');
    check('Gains an Origin feat of choice');
    type('Description', 'Born of embers.');
    click('Add trait');
    click('Add trait');
    const names = () => form().getAllByLabelText('Trait name');
    fireEvent.change(names()[0]!, { target: { value: 'Warm' } });
    fireEvent.change(form().getAllByLabelText('Trait description')[0]!, {
      target: { value: 'You resist cold.' },
    });
    click('Remove trait 2');
    expect(names()).toHaveLength(1);
    click('Polski');
    expect(dialog().queryByRole('button', { name: 'Add trait' })).toBeNull();
    expect(names()[0]).toHaveAttribute('placeholder', 'Warm');
    expect(form().getByLabelText('Trait description')).toHaveAttribute(
      'placeholder',
      'You resist cold.',
    );
    fireEvent.change(names()[0]!, { target: { value: 'Ciepło' } });
    click('Create species');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      category: 'species',
      form: { kind: 'species', skillChoices: 2, originFeat: true, darkvision: 60 },
      data: {
        size: 'Small or Medium',
        speed: '35 ft., fly 30 ft.',
        creatureType: 'Fey',
        entries: [
          'Born of embers.',
          { name: 'Darkvision' },
          { name: 'Warm', entries: ['You resist cold.'] },
        ],
      },
      translations: {
        pl: { size: 'Mały lub Średni', entries: [{}, {}, { name: 'Ciepło' }] },
      },
    });
  });

  it('checks the background choices and saves its feat, skills and equipment', async () => {
    renderPage();
    open('Background');
    type('Name', 'Ember Keeper');
    click('Create background');
    expect(alert()).toHaveTextContent('Choose exactly 3 ability scores.');
    for (const ability of ['Strength', 'Constitution', 'Charisma', 'Wisdom', 'Wisdom'])
      check(ability);
    click('Create background');
    expect(alert()).toHaveTextContent('Choose exactly 2 skills.');
    check('Athletics');
    check('Survival');
    click('Create background');
    expect(alert()).toHaveTextContent('Choose an Origin feat.');
    await waitFor(() => expect(form().getByLabelText('Origin feat')).toBeEnabled());
    type('Origin feat', 'alert');
    type('Tool proficiency', "Smith's Tools");
    type('Equipment option A, one item per line, optional', '2 x Torch');
    type('Gold in option A (GP)', '8');
    click('Polski');
    type('Tool proficiency', 'Narzędzia kowala');
    click('Create background');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      category: 'backgrounds',
      form: {
        abilities: ['str', 'con', 'cha'],
        skills: ['athletics', 'survival'],
        feat: 'alert',
        featName: { en: 'Alert', pl: 'Czujność' },
        gold: 8,
      },
      data: {
        abilityScores: 'Strength, Constitution, Charisma',
        skills: 'Athletics, Survival',
        tools: "Smith's Tools",
        feat: 'Alert',
      },
      translations: { pl: { tools: 'Narzędzia kowala', feat: 'Czujność' } },
    });
  });

  it('offers to retry when the feats cannot be loaded', async () => {
    mocks.fail = true;
    renderPage();
    open('Background');
    expect(await form().findByText('Feats could not be loaded.')).toBeVisible();
    mocks.fail = false;
    click('Try again');
    await waitFor(() => expect(form().getByLabelText('Origin feat')).toBeEnabled());
  });

  it('offers homebrew origin feats and keeps a feat that is no longer listed', async () => {
    seedForm(
      {
        ...(blankForm('background') as BackgroundForm),
        name: { en: 'Old Keeper' },
        abilities: ['str', 'dex', 'con'],
        skills: ['arcana', 'history'],
        feat: 'gone',
        featName: { en: 'Lost Feat' },
      },
      'hb-keeper',
    );
    useHomebrewStore
      .getState()
      .addForm({ ...(blankForm('feat') as FeatForm), name: { en: 'Ember Born' } }, 'en');
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Old Keeper' }));
    await waitFor(() => expect(form().getByLabelText('Origin feat')).toBeEnabled());
    expect(form().getByRole('option', { name: 'Lost Feat' })).toBeInTheDocument();
    const own = form().getByRole('option', { name: 'Ember Born' }) as HTMLOptionElement;
    type('Origin feat', own.value);
    click('Save changes');
    await waitClosed();
    expect(entries().find((entry) => entry.id === 'hb-keeper')).toMatchObject({
      form: { feat: own.value, featName: { en: 'Ember Born', pl: 'Ember Born' } },
    });
  });

  it('creates a spellcasting class with features and a translation', async () => {
    renderPage();
    open('Class');
    type('Name', 'Emberwright');
    click('Create class');
    expect(alert()).toHaveTextContent('Choose 1 or 2 primary abilities.');
    const primary = within(
      form().getByRole('group', { name: 'Primary ability, choose 1 or 2' }),
    );
    fireEvent.click(primary.getByLabelText('Intelligence'));
    const saves = within(
      form().getByRole('group', { name: 'Saving throw proficiencies, choose 2' }),
    );
    fireEvent.click(saves.getByLabelText('Intelligence'));
    click('Create class');
    expect(alert()).toHaveTextContent('Choose exactly 2 saving throws.');
    fireEvent.click(saves.getByLabelText('Wisdom'));
    fireEvent.click(saves.getByLabelText('Constitution'));
    fireEvent.click(saves.getByLabelText('Wisdom'));
    type('Hit Die', 'd10');
    type('Subclass at level', '1');
    check('Light armor');
    check('Shields');
    check('Martial weapons');
    check('Martial weapons');
    type('Skills to choose', '3');
    const skills = within(form().getByRole('group', { name: 'Skill proficiencies' }));
    fireEvent.click(skills.getByLabelText('Arcana'));
    fireEvent.click(skills.getByLabelText('History'));
    click('Create class');
    expect(alert()).toHaveTextContent('Check at least as many skills');
    fireEvent.click(skills.getByLabelText('Nature'));
    fireEvent.click(skills.getByLabelText('Nature'));
    fireEvent.click(skills.getByLabelText('Nature'));
    expect(form().queryByLabelText('Spellcasting ability')).toBeNull();
    type('Spellcasting progression', 'full');
    type('Spellcasting ability', 'wis');
    type('Spell list', 'Druid');
    type('Cantrips at level 1', '2');
    check(/^Ability Score Improvement at levels/);
    type('Subclass name, optional', 'Forge');
    type('Other weapon proficiencies, optional', 'Hand Crossbow');
    type('Tool proficiencies, optional', "Smith's Tools");
    type('Description', 'Smiths of flame.');
    click('Add feature');
    click('Add feature');
    const level = () => form().getAllByLabelText('Level');
    fireEvent.change(level()[0]!, { target: { value: '2' } });
    fireEvent.change(form().getAllByLabelText('Feature name')[0]!, {
      target: { value: 'Kindle' },
    });
    fireEvent.change(form().getAllByLabelText('Feature description')[0]!, {
      target: { value: 'Fire.' },
    });
    click('Remove feature 2');
    click('Add feature');
    expect(level()[1]).toHaveValue('2');
    click('Remove feature 2');
    type('Starting equipment option A, one item per line, optional', 'Dagger');
    type('Gold in option A (GP)', '4');
    type('Gold in option B (GP)', '2000');
    click('Create class');
    expect(alert()).toHaveTextContent('Gold in option B (GP) must be a whole number');
    type('Gold in option B (GP)', '45');
    click('Polski');
    expect(form().getByText('Level 2')).toBeVisible();
    expect(form().getByLabelText('Subclass name, optional')).toHaveAttribute(
      'placeholder',
      'Forge',
    );
    fireEvent.change(form().getByLabelText('Feature name'), {
      target: { value: 'Rozpałka' },
    });
    fireEvent.change(form().getByLabelText('Feature description'), {
      target: { value: 'Ogień.' },
    });
    click('Create class');
    await waitClosed();
    expect(entries()[0]).toMatchObject({
      category: 'classes',
      form: {
        kind: 'class',
        hitDie: 'd10',
        primaryAbilities: ['int'],
        savingThrows: ['int', 'con'],
        armor: ['light', 'shields'],
        weapons: ['simple'],
        skillCount: 3,
        skillOptions: ['arcana', 'history', 'nature'],
        casting: 'full',
        castingAbility: 'wis',
        spellList: 'Druid',
        cantrips: 2,
        subclassLevel: 1,
        standardFeats: false,
        gold: 4,
        goldB: 45,
      },
      data: {
        subclassTitle: 'Forge',
        spellcastingAbility: 'wis',
        features: [
          { level: 1, name: 'Forge' },
          { level: 2, name: 'Kindle', entries: ['Fire.'] },
        ],
      },
      translations: { pl: { features: [{}, { name: 'Rozpałka', entries: ['Ogień.'] }] } },
    });
  });

  it('shows the default subclass name with the class name', () => {
    renderPage();
    open('Class');
    expect(form().getByLabelText('Subclass name, optional')).toHaveAttribute(
      'placeholder',
      'Class Subclass',
    );
    type('Name', 'Emberwright');
    expect(form().getByLabelText('Subclass name, optional')).toHaveAttribute(
      'placeholder',
      'Emberwright Subclass',
    );
  });

  it('reports a write that the store refuses', async () => {
    seedForm({ ...(blankForm('feat') as FeatForm), name: { en: 'Old' } }, 'hb-old');
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Old' }));
    type('Name', 'New');
    localStorage.setItem(HOMEBREW_KEY, 'broken');
    click('Save changes');
    await waitFor(() => expect(alert()).toBeVisible());
    expect(entries()[0]!.name).toBe('Old');
  });
});
