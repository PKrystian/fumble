import { describe, expect, it } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  blankForm,
  classCantrips,
  formData,
  formEntryParts,
  formName,
  formText,
  hasArmorClass,
  hasFormTexts,
  isArmor,
  isWeapon,
  itemBonuses,
  normalizeForm,
  type BackgroundForm,
  type ClassForm,
  type FeatForm,
  type ItemForm,
  type SpeciesForm,
  type SpellForm,
} from './forms';

const spell = (changes: Partial<SpellForm> = {}): SpellForm => ({
  ...(blankForm('spell') as SpellForm),
  name: { en: 'Ember Lance', pl: 'Lanca Żaru' },
  description: { en: 'A lance of fire.\n\nIt burns.', pl: 'Lanca ognia.' },
  ...changes,
});

const item = (changes: Partial<ItemForm> = {}): ItemForm => ({
  ...(blankForm('item') as ItemForm),
  name: { en: 'Ember Blade' },
  ...changes,
});

const feat = (changes: Partial<FeatForm> = {}): FeatForm => ({
  ...(blankForm('feat') as FeatForm),
  name: { en: 'Ember Born', pl: 'Zrodzony z Żaru' },
  ...changes,
});

const species = (changes: Partial<SpeciesForm> = {}): SpeciesForm => ({
  ...(blankForm('species') as SpeciesForm),
  name: { en: 'Emberkin', pl: 'Żarzak' },
  ...changes,
});

const background = (changes: Partial<BackgroundForm> = {}): BackgroundForm => ({
  ...(blankForm('background') as BackgroundForm),
  name: { en: 'Ember Keeper' },
  abilities: ['str', 'con', 'cha'],
  skills: ['athletics', 'survival'],
  feat: 'alert',
  featName: { en: 'Alert', pl: 'Czujny' },
  ...changes,
});

const cls = (changes: Partial<ClassForm> = {}): ClassForm => ({
  ...(blankForm('class') as ClassForm),
  name: { en: 'Emberwright', pl: 'Żarotwórca' },
  primaryAbilities: ['int'],
  savingThrows: ['int', 'con'],
  ...changes,
});

const official = (id: string) =>
  (generatedItems('classes') as ClassEntry[]).find((entry) => entry.id === id)!;

const column = (table: { headers: string[]; rows: string[][] }, header: string) =>
  table.rows.map((row) => row[table.headers.indexOf(header)]);

describe('homebrew forms', () => {
  it('accepts blank forms of every kind and rejects malformed values', () => {
    for (const kind of ['spell', 'item', 'feat', 'species'] as const) {
      expect(normalizeForm(blankForm(kind))).toEqual(blankForm(kind));
    }
    expect(normalizeForm(null)).toBeNull();
    expect(normalizeForm([])).toBeNull();
    expect(normalizeForm({ kind: 'monster' })).toBeNull();
    expect(normalizeForm({ ...spell(), level: 10 })).toBeNull();
    expect(normalizeForm({ ...spell(), school: 'Chronurgy' })).toBeNull();
    expect(normalizeForm({ ...spell(), classes: ['Fighter'] })).toBeNull();
    expect(normalizeForm({ ...spell(), classes: 'Wizard' })).toBeNull();
    expect(normalizeForm({ ...spell(), name: { de: 'Glut' } })).toBeNull();
    expect(normalizeForm({ ...spell(), name: { en: 1 } })).toBeNull();
    expect(normalizeForm({ ...spell(), name: 'Ember' })).toBeNull();
    expect(normalizeForm({ ...spell(), name: { en: 'x'.repeat(501) } })).toBeNull();
    expect(normalizeForm({ ...spell(), ritual: 'yes' })).toBeNull();
    expect(
      normalizeForm({ ...spell(), concentration: true, duration: 'instantaneous' }),
    ).toBeNull();
    expect(normalizeForm({ ...item(), damageDice: '8' })).toBeNull();
    expect(normalizeForm({ ...item(), damageDice: 3 })).toBeNull();
    expect(normalizeForm({ ...item(), chargeRegain: 'all' })).toBeNull();
    expect(normalizeForm({ ...item(), chargeRegain: 2 })).toBeNull();
    expect(normalizeForm({ ...item(), properties: ['Sharp'] })).toBeNull();
    expect(normalizeForm({ ...item(), properties: 'Light' })).toBeNull();
    expect(normalizeForm({ ...item(), weight: -1 })).toBeNull();
    expect(normalizeForm({ ...item(), weight: Infinity })).toBeNull();
    expect(normalizeForm({ ...item(), weight: '3' })).toBeNull();
    expect(normalizeForm({ ...item(), value: 2_000_000 })).toBeNull();
    expect(normalizeForm({ ...item(), ac: 31 })).toBeNull();
    expect(normalizeForm({ ...item(), bonusAc: 11 })).toBeNull();
    expect(normalizeForm({ ...item(), charges: 1.5 })).toBeNull();
    expect(normalizeForm({ ...item(), attunedBy: null })).toBeNull();
    expect(normalizeForm({ ...feat(), category: 'Dragonmark' })).toBeNull();
    expect(normalizeForm({ ...feat(), prerequisite: [] })).toBeNull();
    expect(normalizeForm(blankForm('background'))).toBeNull();
    expect(normalizeForm(background())).toEqual(background());
    expect(
      normalizeForm({ ...background(), abilities: ['str', 'str', 'con'] }),
    ).toBeNull();
    expect(
      normalizeForm({ ...background(), abilities: ['str', 'luck', 'con'] }),
    ).toBeNull();
    expect(normalizeForm({ ...background(), skills: 'athletics' })).toBeNull();
    expect(normalizeForm({ ...background(), feat: '' })).toBeNull();
    expect(normalizeForm({ ...background(), feat: 4 })).toBeNull();
    expect(normalizeForm({ ...background(), feat: 'x'.repeat(501) })).toBeNull();
    expect(normalizeForm({ ...background(), equipment: null })).toBeNull();
    expect(normalizeForm({ ...background(), equipment: 'x'.repeat(2001) })).toBeNull();
    expect(normalizeForm({ ...background(), gold: 1001 })).toBeNull();
    expect(normalizeForm({ ...background(), tool: null })).toBeNull();
    expect(normalizeForm({ ...species(), size: 'Huge' })).toBeNull();
    expect(normalizeForm({ ...species(), creatureType: 'Robot' })).toBeNull();
    expect(normalizeForm({ ...species(), walk: 201 })).toBeNull();
    expect(normalizeForm({ ...species(), darkvision: -5 })).toBeNull();
    expect(normalizeForm({ ...species(), skillChoices: 4 })).toBeNull();
    expect(normalizeForm({ ...species(), originFeat: 1 })).toBeNull();
    expect(normalizeForm({ ...species(), description: 1 })).toBeNull();
    expect(normalizeForm({ ...species(), traits: {} })).toBeNull();
    expect(normalizeForm({ ...species(), traits: [null] })).toBeNull();
    expect(normalizeForm({ ...species(), traits: [{ name: {} }] })).toBeNull();
    expect(
      normalizeForm({
        ...species(),
        traits: Array.from({ length: 21 }, () => ({ name: {}, description: {} })),
      }),
    ).toBeNull();
    expect(
      normalizeForm({ ...species(), traits: [{ name: { en: 'A' }, description: {} }] }),
    ).toMatchObject({ traits: [{ name: { en: 'A' } }] });
    expect(normalizeForm({ ...spell(), classes: ['Wizard', 'Wizard'] })).toMatchObject({
      classes: ['Wizard'],
    });
    expect(
      normalizeForm({ ...item(), properties: ['Light', 'Light'], chargeRegain: '1d6+1' }),
    ).toMatchObject({ properties: ['Light'], chargeRegain: '1d6+1' });
  });

  it('reads texts with a fallback to the base language', () => {
    expect(formText({ en: 'Base ', pl: '  ' }, 'pl', 'en')).toBe('Base');
    expect(formText({ pl: 'Polski' }, 'pl', 'en')).toBe('Polski');
    expect(formText({}, 'pl', 'en')).toBe('');
    expect(formName(spell(), 'pl')).toBe('Lanca Żaru');
    expect(isWeapon('Ranged Weapon')).toBe(true);
    expect(isWeapon('Ring')).toBe(false);
    expect(isArmor('Medium Armor')).toBe(true);
    expect(hasArmorClass('Shield')).toBe(true);
    expect(hasArmorClass('Wand')).toBe(false);
  });

  it('builds spell data in both languages', () => {
    const form = spell({
      level: 3,
      castingTime: 'reaction',
      castingNote: { en: 'which you take when hit' },
      range: 'feet',
      rangeFeet: 120,
      material: true,
      materialText: { en: 'a coal', pl: 'węgielek' },
      concentration: true,
      duration: 'minute',
      ritual: true,
      classes: ['Wizard', 'Sorcerer'],
      higherLevels: { en: 'More fire.' },
    });
    expect(formData(form, 'en', 'en')).toEqual({
      id: '',
      name: 'Ember Lance',
      source: '',
      srd: false,
      level: 3,
      school: 'Evocation',
      castingTime: '1 reaction, which you take when hit',
      range: '120 feet',
      components: 'V, S, M (a coal)',
      duration: 'Concentration, up to 1 minute',
      concentration: true,
      ritual: true,
      classes: ['Wizard', 'Sorcerer'],
      entries: ['A lance of fire.', 'It burns.'],
      entriesHigherLevel: [
        {
          type: 'entries',
          name: 'Using a Higher-Level Spell Slot',
          entries: ['More fire.'],
        },
      ],
    });
    expect(formData(form, 'pl', 'en')).toMatchObject({
      name: 'Lanca Żaru',
      school: 'Wywoływanie',
      castingTime: '1 reakcja, which you take when hit',
      range: '120 stóp',
      components: 'W, S, M (węgielek)',
      duration: 'Koncentracja, do 1 minuty',
      classes: ['Czarodziej', 'Zaklinacz'],
      _englishClasses: ['Wizard', 'Sorcerer'],
      entries: ['Lanca ognia.'],
      entriesHigherLevel: [
        {
          type: 'entries',
          name: 'Użycie miejsca zaklęcia wyższego poziomu',
          entries: ['More fire.'],
        },
      ],
    });
    const cantrip = formData(
      spell({
        level: 0,
        range: 'touch',
        verbal: false,
        somatic: false,
        material: true,
        higherLevels: { en: 'Scales.' },
      }),
      'en',
      'en',
    );
    expect(cantrip).toMatchObject({
      range: 'Touch',
      components: 'M',
      duration: 'Instantaneous',
      entriesHigherLevel: [{ name: 'Cantrip Upgrade' }],
    });
    expect(formData(spell(), 'en', 'en')).not.toHaveProperty('entriesHigherLevel');
  });

  it('builds weapon, armor and magic item data with sheet effects', () => {
    const weapon = item({
      type: 'Ranged Weapon',
      rarity: '',
      damageDice: '1d6',
      damageType: 'piercing',
      weaponCategory: 'simple',
      properties: ['Ammunition', 'Two-Handed'],
      normalRange: 80,
      longRange: null,
      mastery: 'Slow',
      weight: 2,
      value: 25,
      bonusWeapon: 1,
    });
    expect(formData(weapon, 'en', 'en')).toMatchObject({
      type: 'Ranged Weapon',
      rarity: '',
      damage: '1d6 piercing',
      properties: 'Ammunition, Two-Handed',
      propertyRefs: ['A|XPHB', '2H|XPHB'],
      range: '80/80 ft.',
      weaponCategory: 'simple',
      mastery: 'Slow',
      masteryRefs: ['Slow|XPHB'],
      weight: '2 lb.',
      value: '25 gp',
      ac: '',
      bonuses: { attack: 1, damage: 1 },
    });
    expect(formData(weapon, 'pl', 'en')).toMatchObject({
      type: 'Broń Dystansowa',
      damage: '1d6 kłute',
      properties: 'Amunicja, Dwuręczna',
      range: '80/80 stóp',
      weaponCategory: 'prosty',
      weight: '2 funty',
      value: '25 sz',
    });
    const plain = formData(
      item({ type: 'Melee Weapon', damageDice: '', properties: [], mastery: '' }),
      'en',
      'en',
    );
    expect(plain).toMatchObject({ damage: '', range: '', properties: '' });
    expect(plain).not.toHaveProperty('propertyRefs');
    expect(plain).not.toHaveProperty('masteryRefs');
    expect(plain).not.toHaveProperty('bonuses');

    const armor = item({ type: 'Heavy Armor', ac: 17, weight: 1, rarity: 'Rare' });
    expect(formData(armor, 'en', 'en')).toMatchObject({ ac: '17', weight: '1 lb.' });
    expect(formData(armor, 'pl', 'en')).toMatchObject({
      type: 'Ciężka Zbroja',
      rarity: 'Rzadka',
      weight: '1 funt',
    });
    expect(formData(armor, 'en', 'en')).not.toHaveProperty('weaponCategory');

    const ring = item({
      type: 'Ring',
      attunement: true,
      attunedBy: { en: 'a wizard', pl: 'czarodzieja' },
      ac: 3,
      bonusAc: 1,
      bonusSave: 2,
      charges: 7,
      chargeReset: 'dawn',
      chargeRegain: '1d6+1',
      weight: 0.5,
      value: 0,
      coin: 'pp',
      description: { en: 'Shiny.' },
    });
    expect(formData(ring, 'en', 'en')).toMatchObject({
      attunement: 'Requires attunement by a wizard',
      ac: '',
      weight: '0.5 lb.',
      value: '',
      bonuses: { ac: 1, save: 2 },
      charges: { max: 7, reset: 'dawn', regain: '1d6+1' },
      entries: ['Shiny.'],
    });
    expect(formData(ring, 'pl', 'en')).toMatchObject({
      attunement: 'Wymaga dostrojenia przez czarodzieja',
      weight: '0.5 funta',
    });
    expect(
      formData(item({ attunement: true, charges: 2, chargeReset: 'none' }), 'pl', 'en'),
    ).toMatchObject({
      attunement: 'Wymaga dostrojenia',
      charges: { max: 2, reset: 'none' },
    });
    for (const [weight, label] of [
      [5, '5 funtów'],
      [12, '12 funtów'],
      [22, '22 funty'],
      [100, '100 funtów'],
    ] as const)
      expect(formData(item({ weight }), 'pl', 'en')).toMatchObject({ weight: label });
    expect(formData(item({ value: 3, coin: 'cp' }), 'pl', 'en')).toMatchObject({
      value: '3 sm',
    });
    expect(itemBonuses(item())).toEqual({});
  });

  it('builds species data with speeds, darkvision and traits', () => {
    const form = species({
      size: 'Small or Medium',
      creatureType: 'Fey',
      walk: 35,
      fly: 30,
      climb: 20,
      darkvision: 60,
      description: { en: 'Born of embers.' },
      traits: [
        { name: { en: 'Warm', pl: 'Ciepło' }, description: { en: 'You resist cold.' } },
        { name: {}, description: {} },
      ],
    });
    expect(formData(form, 'en', 'en')).toEqual({
      id: '',
      name: 'Emberkin',
      source: '',
      srd: false,
      size: 'Small or Medium',
      speed: '35 ft., fly 30 ft., climb 20 ft.',
      walkSpeed: 35,
      flySpeed: 30,
      swimSpeed: 0,
      climbSpeed: 20,
      creatureType: 'Fey',
      parentRace: '',
      entries: [
        'Born of embers.',
        {
          type: 'entries',
          name: 'Darkvision',
          entries: ['You have {@sense Darkvision|XPHB} with a range of 60 feet.'],
        },
        { type: 'entries', name: 'Warm', entries: ['You resist cold.'] },
      ],
    });
    expect(formData(form, 'pl', 'en')).toMatchObject({
      name: 'Żarzak',
      size: 'Mały lub Średni',
      speed: '35 stóp, lot 30 stóp, wspinaczka 20 stóp',
      creatureType: 'Fej',
      entries: [
        'Born of embers.',
        { name: 'Widzenie w Ciemności' },
        { name: 'Ciepło', entries: ['You resist cold.'] },
      ],
    });
    expect(formData(species(), 'en', 'en')).toMatchObject({
      speed: '30 ft.',
      entries: [],
    });
  });

  it('builds background data with ability scores, skills and equipment', () => {
    const form = background({
      tool: { en: "Smith's Tools", pl: 'Narzędzia kowala' },
      equipment: ' 2 x Torch \n\nBedroll',
      gold: 8,
      description: { en: 'You kept the forge.' },
    });
    expect(formData(form, 'en', 'en')).toEqual({
      id: '',
      name: 'Ember Keeper',
      source: '',
      srd: false,
      abilityScores: 'Strength, Constitution, Charisma',
      skills: 'Athletics, Survival',
      tools: "Smith's Tools",
      feat: 'Alert',
      entries: [
        'You kept the forge.',
        {
          type: 'list',
          style: 'list-hang-notitle',
          items: [
            {
              type: 'item',
              name: 'Equipment:',
              entry: 'Choose A or B: (A) 2 x Torch, Bedroll, 8 GP; or (B) 50 GP',
            },
          ],
        },
      ],
    });
    expect(formData(form, 'pl', 'en')).toMatchObject({
      abilityScores: 'Siła, Kondycja, Charyzma',
      skills: 'Atletyka, Sztuka przetrwania',
      tools: 'Narzędzia kowala',
      feat: 'Czujny',
      entries: [
        'You kept the forge.',
        {
          items: [
            {
              name: 'Ekwipunek:',
              entry: 'Wybierz A lub B: (A) 2 x Torch, Bedroll, 8 SZ; lub (B) 50 SZ',
            },
          ],
        },
      ],
    });
    expect(
      (
        formData(background({ equipment: 'Bedroll' }), 'en', 'en').entries as unknown[]
      )[0],
    ).toMatchObject({
      items: [{ entry: 'Choose A or B: (A) Bedroll; or (B) 50 GP' }],
    });
    expect(
      (formData(background({ gold: 15 }), 'en', 'en').entries as unknown[])[0],
    ).toMatchObject({ items: [{ entry: 'Choose A or B: (A) 15 GP; or (B) 50 GP' }] });
    expect(formData(background(), 'en', 'en').entries).toEqual([]);
    expect(formEntryParts(background(), 'en', 'x').category).toBe('backgrounds');
    expect(formEntryParts(species(), 'en', 'x').category).toBe('species');
  });

  it('validates classes and keeps their lists in a stable order', () => {
    expect(normalizeForm(blankForm('class'))).toBeNull();
    expect(
      normalizeForm(
        cls({
          armor: ['shields', 'light'],
          weapons: ['martial', 'simple'],
          skillOptions: ['survival', 'arcana'],
          features: [
            { level: 5, name: { en: 'B' }, description: {} },
            { level: 1, name: { en: 'A' }, description: {} },
          ],
        }),
      ),
    ).toMatchObject({
      armor: ['light', 'shields'],
      weapons: ['simple', 'martial'],
      skillOptions: ['arcana', 'survival'],
      features: [{ level: 1 }, { level: 5 }],
    });
    for (const changes of [
      { primaryAbilities: [] },
      { primaryAbilities: ['str', 'dex', 'con'] },
      { savingThrows: ['int'] },
      { armor: ['robes'] },
      { weapons: 'simple' },
      { skillOptions: ['arcana'], skillCount: 2 },
      { skillCount: 5 },
      { hitDie: 'd20' },
      { casting: 'third' },
      { castingAbility: 'str' },
      { spellList: 'Fighter' },
      { cantrips: 6 },
      { subclassLevel: 4 },
      { standardFeats: 'yes' },
      { features: {} },
      { features: [{ level: 21, name: {}, description: {} }] },
      { features: [{ level: 2, name: {} }] },
      { features: [null] },
      {
        features: Array.from({ length: 61 }, () => ({
          level: 1,
          name: {},
          description: {},
        })),
      },
      { equipment: 4 },
      { equipment: 'x'.repeat(2001) },
      { gold: -1 },
      { goldB: 1001 },
      { tools: [] },
    ])
      expect(normalizeForm({ ...cls(), ...changes })).toBeNull();
  });

  it('builds class tables that follow the 2024 caster progressions', () => {
    const cleric = official('cleric').table;
    const paladin = official('paladin').table;
    const warlock = official('warlock').table;
    const full = formData(cls({ casting: 'full', cantrips: 3 }), 'en', 'en').table as {
      headers: string[];
      rows: string[][];
    };
    expect(full.headers).toEqual([
      'Level',
      'Prof. Bonus',
      'Features',
      'Cantrips',
      'Prepared Spells',
      '1st',
      '2nd',
      '3rd',
      '4th',
      '5th',
      '6th',
      '7th',
      '8th',
      '9th',
    ]);
    for (const header of [
      'Prof. Bonus',
      'Cantrips',
      'Prepared Spells',
      '1st',
      '5th',
      '9th',
    ])
      expect(column(full, header)).toEqual(column(cleric, header));
    const half = formData(cls({ casting: 'half' }), 'en', 'en').table as typeof full;
    expect(half.headers).not.toContain('Cantrips');
    expect(half.headers).not.toContain('6th');
    for (const header of ['Prepared Spells', '1st', '2nd', '3rd', '4th', '5th'])
      expect(column(half, header)).toEqual(column(paladin, header));
    const pact = formData(cls({ casting: 'pact', cantrips: 2 }), 'en', 'en')
      .table as typeof full;
    for (const header of ['Cantrips', 'Prepared Spells', 'Spell Slots', 'Slot Level'])
      expect(column(pact, header)).toEqual(column(warlock, header));
    const none = formData(cls(), 'en', 'en');
    expect((none.table as typeof full).headers).toEqual([
      'Level',
      'Prof. Bonus',
      'Features',
    ]);
    expect(none).not.toHaveProperty('spellcastingAbility');
    expect(classCantrips(cls({ casting: 'full', cantrips: 0 }), 10)).toBe(0);
    expect(classCantrips(cls({ cantrips: 3 }), 10)).toBe(0);
    expect(
      (formData(cls({ casting: 'pact', cantrips: 0 }), 'pl', 'en').table as typeof full)
        .headers,
    ).toEqual([
      'Poziom',
      'Premia biegłości',
      'Cechy',
      'Przygotowane zaklęcia',
      'Miejsca zaklęć',
      'Poziom miejsca',
    ]);
  });

  it('builds class proficiencies and features in both languages', () => {
    const form = cls({
      hitDie: 'd10',
      primaryAbilities: ['str', 'dex'],
      armor: ['light', 'shields'],
      weapons: ['simple', 'martial'],
      otherWeapons: { en: 'Hand Crossbow' },
      tools: { en: "Smith's Tools", pl: 'Narzędzia kowala' },
      skillCount: 2,
      skillOptions: ['athletics', 'survival'],
      casting: 'half',
      castingAbility: 'wis',
      spellList: 'Ranger',
      subclassLevel: 1,
      features: [
        {
          level: 1,
          name: { en: 'Kindle', pl: 'Rozpałka' },
          description: { en: 'Fire.' },
        },
        { level: 2, name: {}, description: {} },
      ],
      description: { en: 'Smiths of flame.' },
    });
    const en = formData(form, 'en', 'en');
    expect(en).toMatchObject({
      name: 'Emberwright',
      intro: ['Smiths of flame.'],
      hitDie: 'd10',
      primaryAbility: 'Strength or Dexterity',
      savingThrows: 'Intelligence, Constitution',
      armorProficiencies: 'Light, Shield',
      weaponProficiencies: 'Simple, Martial, Hand Crossbow',
      toolProficiencies: "Smith's Tools",
      proficiencies:
        "Armor: Light, Shield - Weapons: Simple, Martial, Hand Crossbow - Tools: Smith's Tools - Skills: choose 2 from Athletics, Survival",
      subclassTitle: 'Emberwright Subclass',
      spellcastingAbility: 'wis',
      spellListClass: 'Ranger',
      subclasses: [],
    });
    const features = en.features as Array<{ level: number; name: string }>;
    expect(features.map((feature) => `${feature.level} ${feature.name}`)).toEqual([
      '1 Kindle',
      '1 Emberwright Subclass',
      '4 Ability Score Improvement',
      '8 Ability Score Improvement',
      '12 Ability Score Improvement',
      '16 Ability Score Improvement',
      '19 Epic Boon',
    ]);
    const table = en.table as { rows: string[][] };
    expect(table.rows[0]![2]).toBe('Kindle, Emberwright Subclass');
    expect(table.rows[1]![2]).toBe('-');
    expect(formData(form, 'pl', 'en')).toMatchObject({
      name: 'Żarotwórca',
      primaryAbility: 'Siła lub Zręczność',
      armorProficiencies: 'Lekki, Tarcza',
      weaponProficiencies: 'Prosta, Wojskowa, Hand Crossbow',
      proficiencies:
        'Pancerz: Lekki, Tarcza - Broń: Prosta, Wojskowa, Hand Crossbow - Narzędzia: Narzędzia kowala - Umiejętności: wybierz 2 spośród Atletyka, Sztuka przetrwania',
      subclassTitle: 'Podklasa: Żarotwórca',
      features: expect.arrayContaining([
        expect.objectContaining({ name: 'Rozpałka' }),
        expect.objectContaining({ name: 'Epicki Dar' }),
      ]),
    });
    const plain = formData(
      cls({
        weapons: [],
        skillCount: 3,
        standardFeats: false,
        subclassTitle: { en: 'Forge' },
      }),
      'en',
      'en',
    );
    expect(plain).toMatchObject({
      proficiencies: 'Skills: choose any 3',
      armorProficiencies: '',
      weaponProficiencies: '',
      subclassTitle: 'Forge',
    });
    expect(plain).not.toHaveProperty('intro');
    expect((plain.features as unknown[]).length).toBe(1);
    expect(formData(cls({ weapons: [], skillCount: 0 }), 'en', 'en').proficiencies).toBe(
      '',
    );
    expect(formEntryParts(cls(), 'en', 'x').category).toBe('classes');
  });

  it('builds feat data and entry parts for every language', () => {
    const form = feat({
      category: 'Fighting Style',
      prerequisite: { en: 'Level 4+' },
      description: { en: 'You burn.' },
    });
    expect(formData(form, 'en', 'en')).toEqual({
      id: '',
      name: 'Ember Born',
      source: '',
      srd: false,
      category: 'Fighting Style',
      prerequisite: 'Level 4+',
      entries: ['You burn.'],
    });
    expect(formData(form, 'pl', 'en')).toMatchObject({
      name: 'Zrodzony z Żaru',
      category: 'Styl walki',
      prerequisite: 'Level 4+',
    });
    const parts = formEntryParts(feat(), 'pl', 'hb-1');
    expect(parts).toMatchObject({
      category: 'feats',
      name: 'Zrodzony z Żaru',
      data: { id: 'hb-1', name: 'Zrodzony z Żaru', category: 'Pochodzenia' },
      translations: { en: { id: 'hb-1', name: 'Ember Born', category: 'Origin' } },
    });
    expect(formEntryParts(spell(), 'en', 'x').category).toBe('spells');
    expect(formEntryParts(item(), 'en', 'x').category).toBe('items');
  });
});

describe('translated forms', () => {
  it('counts a form as translated only with its own texts in that language', () => {
    expect(hasFormTexts(spell(), 'pl')).toBe(true);
    expect(hasFormTexts(item(), 'pl')).toBe(false);
    expect(hasFormTexts(item({ name: { en: 'Ember Blade', pl: ' ' } }), 'pl')).toBe(
      false,
    );
    expect(hasFormTexts(null, 'pl')).toBe(false);
  });
});
