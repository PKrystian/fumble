import { beforeEach, describe, expect, it } from 'vitest';
import type { ClassEntry, ItemEntry } from '@/data/compendium/types';
import {
  blankForm,
  type BackgroundForm,
  type ClassForm,
  type FeatForm,
  type SpeciesForm,
  type SpellForm,
} from '@/features/homebrew/forms';
import { useHomebrewStore } from '@/features/homebrew/store';
import { campaignClassBuilder, withHomebrewCreatorData, type CreatorData } from './data';

const official = {
  id: 'alert',
  en: { id: 'alert', name: 'Alert', category: 'Origin' },
  local: { id: 'alert', name: 'Czujny', category: 'Pochodzenia' },
};
const torch = { id: 'torch', name: 'Pochodnia', englishName: 'Torch' } as ItemEntry;
const data = {
  builder: {
    classes: {},
    backgrounds: { acolyte: { feat: 'magic-initiate' } },
    species: {},
  },
  classes: [],
  originFeats: [official],
  feats: new Map([['alert', official]]),
  options: [],
  species: [],
  backgrounds: [],
  items: new Map([['torch', torch]]),
  spells: [],
} as unknown as CreatorData;
const entries = () => useHomebrewStore.getState().entries;

describe('creator homebrew', () => {
  beforeEach(() => {
    localStorage.clear();
    useHomebrewStore.getState().loadStored();
  });

  it('keeps the data when there is no usable homebrew', () => {
    const store = useHomebrewStore.getState();
    store.addManual({ category: 'feats', name: 'Notes', subtitle: '', body: '' });
    store.addForm(
      { ...(blankForm('feat') as FeatForm), name: { en: 'Late' }, category: 'General' },
      'en',
    );
    expect(withHomebrewCreatorData(data, entries(), 'en')).toBe(data);
  });

  it('adds homebrew origin feats and spells in the chosen language', () => {
    const store = useHomebrewStore.getState();
    const feat = store.addForm(
      { ...(blankForm('feat') as FeatForm), name: { en: 'Ember Born', pl: 'Żar' } },
      'en',
    );
    const spell = store.addForm(
      {
        ...(blankForm('spell') as SpellForm),
        name: { en: 'Ember' },
        classes: ['Wizard'],
      },
      'en',
    );
    const result = withHomebrewCreatorData(data, entries(), 'pl');
    expect(result.originFeats.map((pair) => pair.local.name)).toEqual(['Czujny', 'Żar']);
    expect(result.originFeats[1]).toEqual({
      id: feat,
      en: expect.objectContaining({ name: 'Ember Born', category: 'Origin' }),
      local: expect.objectContaining({ category: 'Pochodzenia' }),
    });
    expect(result.spells).toEqual([
      expect.objectContaining({ id: spell, classes: ['Czarodziej'] }),
    ]);
  });

  it('adds homebrew species and backgrounds with their builder rules', () => {
    const store = useHomebrewStore.getState();
    const species = store.addForm(
      {
        ...(blankForm('species') as SpeciesForm),
        name: { en: 'Emberkin' },
        size: 'Small or Medium',
        skillChoices: 2,
        originFeat: true,
      },
      'en',
    );
    const plain = store.addForm(
      { ...(blankForm('species') as SpeciesForm), name: { en: 'Ashling' } },
      'en',
    );
    store.addImported(
      [
        {
          category: 'species',
          data: { id: 'json', name: 'Jsonling', source: 'HB', srd: false },
        },
      ],
      'en',
    );
    store.addImported(
      [
        {
          category: 'backgrounds',
          data: { id: 'json-bg', name: 'Json Sage', source: 'HB', srd: false },
        },
      ],
      'en',
    );
    const background = store.addForm(
      {
        ...(blankForm('background') as BackgroundForm),
        name: { en: 'Ember Keeper' },
        abilities: ['str', 'con', 'cha'],
        skills: ['athletics', 'survival'],
        feat: 'alert',
        featName: { en: 'Alert', pl: 'Czujny' },
        equipment: '2 x Torch\nOdd Stone',
        gold: 12,
      },
      'en',
    );
    const result = withHomebrewCreatorData(data, entries(), 'en');
    expect(result.species.map((pair) => pair.local.name)).toEqual([
      'Ashling',
      'Emberkin',
      'Jsonling',
    ]);
    expect(result.builder.species[species]).toEqual({
      skills: { count: 2, from: null },
      originFeat: true,
      lineages: [],
      spells: [],
    });
    expect(result.builder.species[plain]).toMatchObject({
      skills: null,
      originFeat: false,
    });
    expect(result.backgrounds.map((pair) => pair.id)).toEqual([background]);
    expect(result.backgrounds[0]).not.toHaveProperty('form');
    expect(result.builder.backgrounds).toMatchObject({
      acolyte: { feat: 'magic-initiate' },
      [background]: {
        abilities: ['str', 'con', 'cha'],
        feat: 'alert',
        skills: ['athletics', 'survival'],
        equipment: [
          {
            key: 'A',
            items: [
              { id: 'torch', name: 'Torch', quantity: 2 },
              { id: null, name: 'Odd Stone', quantity: 1 },
            ],
            gp: 12,
          },
          { key: 'B', items: [], gp: 50 },
        ],
      },
    });
  });

  it('adds homebrew classes with their subclasses, skills and equipment', () => {
    const store = useHomebrewStore.getState();
    const form = {
      ...(blankForm('class') as ClassForm),
      name: { en: 'Emberwright' },
      primaryAbilities: ['int'],
      savingThrows: ['int', 'con'],
      skillCount: 2,
      skillOptions: ['arcana', 'history', 'nature'],
      casting: 'full',
      castingAbility: 'int',
      equipment: 'Torch',
      gold: 3,
      goldB: 40,
    } as ClassForm;
    const id = store.addForm(form, 'en');
    const martial = store.addForm(
      { ...form, name: { en: 'Ashblade' }, skillCount: 0, casting: 'none' },
      'en',
    );
    store.addSubclass({
      className: 'Emberwright',
      parentClassId: id,
      name: 'Forge',
      source: 'HB',
      features: [],
    });
    store.addImported(
      [
        {
          category: 'classes',
          data: { id: 'json', name: 'Jsonclass', source: 'HB', srd: false },
        },
      ],
      'en',
    );
    const result = withHomebrewCreatorData(data, entries(), 'en');
    expect(result.classes.map((pair) => pair.id)).toEqual([martial, id]);
    expect(result.classes[1]!.en.subclasses).toEqual([
      expect.objectContaining({ name: 'Forge' }),
    ]);
    expect(result.classes[1]!.local.subclasses).toHaveLength(1);
    expect(result.builder.classes[id]).toEqual({
      skills: { count: 2, from: ['arcana', 'history', 'nature'] },
      spellcastingAbility: 'int',
      cantrips: null,
      prepared: null,
      equipment: [
        { key: 'A', items: [{ id: 'torch', name: 'Torch', quantity: 1 }], gp: 3 },
        { key: 'B', items: [], gp: 40 },
      ],
    });
    expect(result.builder.classes[martial]).toMatchObject({
      skills: null,
      spellcastingAbility: null,
    });
    store.addForm({ ...form, name: { en: 'Open' }, skillOptions: [] }, 'en');
    const open = withHomebrewCreatorData(data, entries(), 'en');
    expect(
      Object.values(open.builder.classes).some(
        (entry) => entry.skills?.from === null && entry.skills.count === 2,
      ),
    ).toBe(true);
  });

  it('gives campaign classes a skill choice from their text', () => {
    const cls = (proficiencies: string) => ({ proficiencies }) as ClassEntry;
    expect(
      campaignClassBuilder(
        cls('Weapons: simple - Skills: choose 2 from Arcana, Animal Handling, Luck'),
      ).skills,
    ).toEqual({ count: 2, from: ['arcana', 'animal-handling'] });
    expect(campaignClassBuilder(cls('Weapons: simple')).skills).toBeNull();
  });
});
