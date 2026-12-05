import { describe, expect, it } from 'vitest';
import type {
  BackgroundEntry,
  ClassEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type { HomebrewEntry } from '@/features/homebrew/store';
import { createCharacter } from './model';
import { withCampaignContent, withCampaignSpells } from './campaignContent';
import { findSubclass, findSubclassPair, syncClassFeatures } from './compendiumSync';

const all = () => true;
const officialOnly = (id: string | undefined) => id === 'paladin-oathbreaker-ua';
const nothing = () => false;

function paladin(name: string): ClassEntry {
  return {
    id: 'paladin',
    name,
    source: 'XPHB',
    srd: true,
    hitDie: 'd10',
    primaryAbility: 'Strength and Charisma',
    savingThrows: 'Wisdom, Charisma',
    proficiencies: '',
    armorProficiencies: 'Light, Medium, Heavy, Shield',
    weaponProficiencies: 'Simple, Martial',
    toolProficiencies: '',
    subclassTitle: 'Paladin Subclass',
    table: { headers: [], rows: [] },
    features: [],
    subclasses: [],
  };
}

function spell(id: string, name: string, level: number): SpellEntry {
  return { id, name, level, source: 'XPHB', srd: true } as unknown as SpellEntry;
}

const oathSpells = new Map(
  [
    spell('hellish-rebuke', 'Piekielna Riposta', 1),
    spell('witch-bolt', 'Wiedźmi Pocisk', 1),
    spell('crown-of-madness', 'Korona Szaleństwa', 2),
  ].map((entry) => [entry.id, entry]),
);

describe('withCampaignContent', () => {
  it('attaches visible Fumble subclasses and syncs their features and spells', () => {
    const localized = withCampaignContent([paladin('Paladyn')], 'classes', 'pl', all, []);
    const english = withCampaignContent([paladin('Paladin')], 'classes', 'en', all, []);
    const cls = localized.find((item) => item.id === 'paladin')!;
    const sub = findSubclass(cls, 'Wiarołomca (UA)')!;
    expect(sub).toMatchObject({
      id: 'paladin-oathbreaker-ua',
      name: 'Wiarołomca',
      englishName: 'Oathbreaker',
    });
    const pair = findSubclassPair(
      { localized: cls, english: english.find((item) => item.id === 'paladin') },
      'paladin-oathbreaker-ua',
    );
    expect(pair.english?.name).toBe('Oathbreaker');
    expect(pair.english).not.toHaveProperty('englishName');

    const patch = syncClassFeatures(
      { ...createCharacter('Tester'), className: 'paladin', level: 5 },
      cls,
      pair.localized,
      undefined,
      undefined,
      { cls: english[0], subclass: pair.english, spellIndex: oathSpells },
    );
    expect(patch.features?.map((feature) => feature.source)).toContain('Wiarołomca 3');
    expect(patch.spells?.map((entry) => entry.name)).toEqual([
      'Piekielna Riposta',
      'Wiedźmi Pocisk',
      'Korona Szaleństwa',
    ]);
    expect(patch.spells?.every((entry) => entry.source === 'Wiarołomca')).toBe(true);
  });

  it('adds visible Fumble classes and resolves their embedded subclasses', () => {
    const classes = withCampaignContent<ClassEntry>([], 'classes', 'pl', all, []);
    const witch = classes.find((item) => item.id === 'witch')!;
    const englishWitch = withCampaignContent<ClassEntry>(
      [],
      'classes',
      'en',
      all,
      [],
    ).find((item) => item.id === 'witch');
    expect(witch.name).toBe('Wiedźma');
    const coven = findSubclassPair(
      { localized: witch, english: englishWitch },
      'Sabat Szponu',
    );
    const patch = syncClassFeatures(
      { ...createCharacter('Tester'), className: 'witch', level: 7 },
      witch,
      coven.localized,
      undefined,
      undefined,
      {
        cls: englishWitch,
        subclass: coven.english,
        spellIndex: new Map([
          ['haste', spell('haste', 'Przyspieszenie', 3)],
          ['wyrding', spell('wyrding', 'Wiedźmienie', 4)],
        ]),
      },
    );
    expect(patch.hitDice).toBe('7d8');
    expect(patch.savingThrowProficiencies).toEqual(['wis', 'cha']);
    expect(patch.features?.some((feature) => feature.source === 'Sabat Szponu 3')).toBe(
      true,
    );
    expect(patch.spells?.map((entry) => entry.name)).toEqual([
      'Przyspieszenie',
      'Wiedźmienie',
    ]);
  });

  it('grants only coven spells to a Witch, not the curse spell list', () => {
    const classes = withCampaignContent<ClassEntry>([], 'classes', 'en', all, []);
    const witch = classes.find((item) => item.id === 'witch')!;
    const coven = findSubclass(witch, 'Coven of the Claw|Fumble');
    const spellIndex = new Map(
      withCampaignSpells(
        [
          'animal-friendship',
          'animal-messenger',
          'poison-spray',
          'speak-with-animals',
          'spider-climb',
          'haste',
          'water-breathing',
          'bane',
          'bestow-curse',
        ].map((id) => spell(id, id, 1)),
        'en',
      ).map((entry) => [entry.id, entry]),
    );
    const patch = syncClassFeatures(
      { ...createCharacter('Tester'), className: 'witch', level: 5 },
      witch,
      coven,
      undefined,
      undefined,
      { spellIndex },
    );
    expect(patch.spells?.map((entry) => entry.spellId)).toEqual([
      'animal-friendship',
      'animal-messenger',
      'poison-spray',
      'speak-with-animals',
      'spider-climb',
      'haste',
      'water-breathing',
    ]);
  });

  it('resolves a Polish Witch coven by its English key', () => {
    const witch = withCampaignContent<ClassEntry>([], 'classes', 'pl', all, []).find(
      (item) => item.id === 'witch',
    )!;
    expect(findSubclass(witch, 'Coven of the Claw|Fumble')).toMatchObject({
      name: 'Sabat Szponu',
      englishName: 'Coven of the Claw',
    });
  });

  it('flags hidden campaign entries so existing characters keep resolving', () => {
    const classes = withCampaignContent(
      [paladin('Paladin')],
      'classes',
      'en',
      nothing,
      [],
    );
    const witch = classes.find((item) => item.id === 'witch')!;
    expect(witch.hidden).toBe(true);
    expect(classes[0]!.hidden).toBeUndefined();
    expect(classes[0]!.subclasses.map((sub) => sub.id)).toEqual([
      'paladin-oathbreaker-ua',
    ]);

    const visible = withCampaignContent<ClassEntry>(
      [],
      'classes',
      'en',
      officialOnly,
      [],
    );
    expect(visible.every((item) => item.hidden)).toBe(true);
    expect(
      withCampaignContent<ClassEntry>([], 'classes', 'en', all, []).some(
        (item) => item.hidden,
      ),
    ).toBe(false);
    expect(withCampaignContent([], 'backgrounds', 'en', nothing, [])).toEqual([]);
  });

  it('keeps official entries when ids collide and skips duplicate subclasses', () => {
    const official = {
      ...paladin('Paladin'),
      subclasses: [
        { name: 'Oathbreaker', source: 'UA10', features: [] },
      ] as ClassEntry['subclasses'],
    };
    const witch = { ...paladin('Official Witch'), id: 'witch' };
    const merged = withCampaignContent([official, witch], 'classes', 'en', all, []);
    expect(merged.filter((item) => item.id === 'witch')).toHaveLength(1);
    expect(merged.find((item) => item.id === 'witch')!.name).toBe('Official Witch');
    expect(merged[0]!.subclasses).toHaveLength(1);
  });

  it('includes class-shaped user homebrew and homebrew subclasses', () => {
    const homebrew: HomebrewEntry[] = [
      {
        kind: 'imported',
        id: 'hb-blade',
        category: 'classes',
        name: 'Bladesinger Class',
        baseLocale: 'en',
        createdAt: 1,
        data: {
          id: 'hb-blade',
          name: 'Bladesinger Class',
          source: 'Homebrew',
          srd: false,
          hitDie: 'd8',
          table: { headers: ['Level'], rows: [['1st']] },
          features: [{ level: 1, name: 'Song', entries: ['Sing.'] }],
          subclasses: [],
        },
      },
      {
        kind: 'imported',
        id: 'hb-odd',
        category: 'classes',
        name: 'Odd',
        baseLocale: 'en',
        createdAt: 1,
        data: { id: 'hb-odd', name: 'Odd', source: 'Homebrew', srd: false },
      },
      {
        kind: 'subclass',
        id: 'hb-oath',
        className: 'Paladin',
        parentClassId: 'paladin',
        createdAt: 1,
        subclass: {
          name: 'Oath of Rain',
          source: 'Homebrew',
          features: [{ level: 3, name: 'Rain', entries: ['Wet.'] }],
        },
      },
    ];
    const merged = withCampaignContent(
      [paladin('Paladin')],
      'classes',
      'en',
      nothing,
      homebrew,
    );
    expect(merged.filter((item) => !item.hidden).map((item) => item.id)).toEqual([
      'paladin',
      'hb-blade',
    ]);
    expect(merged.find((item) => item.id === 'hb-blade')).toMatchObject({
      savingThrows: '',
      subclassTitle: '',
      subclasses: [],
      features: [{ level: 1, name: 'Song', entries: ['Sing.'] }],
      table: { headers: ['Level'], rows: [['1st']] },
    });
    expect(merged[0]!.subclasses.map((sub) => sub.name)).toEqual([
      'Oathbreaker',
      'Oath of Rain',
    ]);
  });

  it('normalizes campaign and homebrew species and backgrounds', () => {
    const homebrew: HomebrewEntry[] = [
      {
        kind: 'imported',
        id: 'hb-glider',
        category: 'species',
        name: 'Glider',
        baseLocale: 'en',
        createdAt: 1,
        data: {
          id: 'hb-glider',
          name: 'Glider',
          source: 'Homebrew',
          srd: false,
          walkSpeed: 25,
          flySpeed: 25,
        },
      },
      {
        kind: 'imported',
        id: 'hb-drifter',
        category: 'species',
        name: 'Drifter',
        baseLocale: 'en',
        createdAt: 1,
        data: { id: 'hb-drifter', name: 'Drifter', source: 'Homebrew', srd: false },
      },
      {
        kind: 'manual',
        id: 'hb-sailor',
        category: 'backgrounds',
        name: 'Sailor',
        subtitle: '',
        body: 'Ships.',
        createdAt: 1,
      },
    ];
    const species = withCampaignContent<SpeciesEntry>([], 'species', 'en', all, homebrew);
    const moth = species.find((item) => item.id === 'nocturnal-moth')!;
    expect(moth).toMatchObject({ walkSpeed: 30, flySpeed: 0, swimSpeed: 0 });
    expect(species.find((item) => item.id === 'hb-glider')).toMatchObject({
      walkSpeed: 25,
      flySpeed: 25,
      climbSpeed: 0,
    });
    expect(species.find((item) => item.id === 'hb-drifter')).toMatchObject({
      walkSpeed: 30,
      speed: '',
      entries: [],
    });

    const backgrounds = withCampaignContent<BackgroundEntry>(
      [],
      'backgrounds',
      'en',
      all,
      homebrew,
    );
    expect(backgrounds).toEqual([
      expect.objectContaining({ id: 'hb-sailor', skills: '', feat: '', tools: '' }),
    ]);
  });
});

describe('withCampaignSpells', () => {
  const official = [spell('haste', 'Haste', 3)];

  it('adds campaign spells without replacing official ones', () => {
    const spells = withCampaignSpells(
      [...official, spell('wyrding', 'Official Wyrding', 4)],
      'en',
    );
    expect(spells.filter((entry) => entry.id === 'wyrding')).toHaveLength(1);
    expect(spells.find((entry) => entry.id === 'wyrding')!.name).toBe('Official Wyrding');
    expect(withCampaignSpells(official, 'pl').map((entry) => entry.id)).toContain(
      'wyrding',
    );
    expect(withCampaignSpells([], 'en')[0]?.id).toBeDefined();
  });
});
