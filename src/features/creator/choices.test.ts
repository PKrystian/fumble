import { describe, expect, it } from 'vitest';
import type {
  ClassEntry,
  FeatEntry,
  ItemEntry,
  OptionalFeatureEntry,
  SpellEntry,
} from '@/data/compendium/types';
import builderJson from '@/data/generated/builder.json';
import overlay from '@/data/generated/pl/items.json';
import type { BuilderData, BuilderSpecies } from '@/data/transform/builder';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  ASI_FEAT,
  choiceItems,
  classChoices,
  equipmentKey,
  featAbilities,
  featCastingChoice,
  featCategory,
  featProficiencyOptions,
  FEAT_PROFICIENCIES,
  grantAbilities,
  grantSpells,
  improvementCap,
  improvementCount,
  masteryWeapons,
  meetsPrerequisites,
  strikeOptions,
  armorTraining,
  type PrerequisiteContext,
  optionList,
  speciesGrant,
  speciesSpellOptions,
} from './choices';

const builder = builderJson as unknown as BuilderData;
const classes = generatedItems('classes') as ClassEntry[];
const items = generatedItems('items') as ItemEntry[];
const feats = generatedItems('feats') as FeatEntry[];
const options = generatedItems('optionalfeatures') as OptionalFeatureEntry[];
const cls = (id: string) => classes.find((entry) => entry.id === id)!;
const ids = (list: { id: string }[]) => list.map((entry) => entry.id);

describe('class feature choices', () => {
  it('counts what each 2024 class asks for at a level', () => {
    expect(classChoices(cls('fighter'), 1)).toMatchObject({
      masteries: 3,
      styles: ['Fighting Style'],
      improvements: [],
    });
    expect(classChoices(cls('fighter'), 6).improvements).toEqual([4, 6]);
    expect(classChoices(cls('fighter'), 20).improvements).toEqual([
      4, 6, 8, 12, 14, 16, 19,
    ]);
    expect(classChoices(cls('paladin'), 2)).toMatchObject({
      masteries: 2,
      styles: ['Fighting Style', 'FS:P'],
    });
    expect(classChoices(cls('ranger'), 2)).toMatchObject({
      styles: ['Fighting Style', 'FS:R'],
      expertise: 1,
      languages: 2,
    });
    expect(classChoices(cls('ranger'), 9).expertise).toBe(3);
    expect(classChoices(cls('rogue'), 6)).toMatchObject({ expertise: 4, masteries: 2 });
    expect(classChoices(cls('bard'), 2).expertise).toBe(2);
    expect(classChoices(cls('wizard'), 2)).toMatchObject({
      expertise: 1,
      expertiseFrom: expect.arrayContaining(['arcana', 'religion']),
    });
    expect(classChoices(cls('warlock'), 5).invocations).toBe(5);
    expect(classChoices(cls('sorcerer'), 17).metamagic).toBe(6);
    expect(classChoices(cls('monk'), 3)).toMatchObject({
      masteries: 0,
      styles: [],
      expertise: 0,
    });
    expect(classChoices(cls('fighter-phb'), 4).improvements).toEqual([]);
    const short = { ...cls('warlock'), table: { ...cls('warlock').table, rows: [] } };
    expect(classChoices(short, 5).invocations).toBe(0);
    const blank = {
      ...cls('warlock'),
      table: {
        ...cls('warlock').table,
        rows: cls('warlock').table.rows.map((row) => row.map(() => '-')),
      },
    };
    expect(classChoices(blank, 5).invocations).toBe(0);
    expect(classChoices(undefined, 4).improvements).toEqual([]);
  });

  it('lists weapons for Weapon Mastery', () => {
    const fighter = ids(masteryWeapons(cls('fighter'), items));
    expect(fighter).toEqual(expect.arrayContaining(['dagger', 'greatsword', 'longbow']));
    const rogue = ids(masteryWeapons(cls('rogue'), items));
    expect(rogue).toEqual(expect.arrayContaining(['dagger', 'rapier', 'shortsword']));
    expect(rogue).not.toContain('greatsword');
    expect(fighter).not.toContain('dagger-phb');
  });

  it('keeps weapons working with translated item data', () => {
    const polish = items.map((item) => ({
      ...item,
      ...((overlay as Record<string, Partial<ItemEntry>>)[item.id] ?? {}),
    }));
    for (const id of ['fighter', 'rogue', 'barbarian', 'paladin', 'ranger'])
      expect(ids(masteryWeapons(cls(id), polish))).toEqual(
        ids(masteryWeapons(cls(id), items)),
      );
    expect(ids(choiceItems('weaponMartialMelee', polish))).toEqual(
      ids(choiceItems('weaponMartialMelee', items)),
    );
    const fighter = ids(masteryWeapons(cls('fighter'), items));
    expect(fighter).toContain('greatsword');
    expect(fighter).not.toContain('laser-rifle');
    expect(ids(masteryWeapons(cls('barbarian'), items))).not.toContain('longbow');
  });

  it('adds later class choices: skills, strikes and Mystic Arcanum', () => {
    expect(classChoices(cls('barbarian'), 2).skills).toBe(0);
    expect(classChoices(cls('barbarian'), 3).skills).toBe(1);
    expect(classChoices(cls('warlock'), 10).arcana).toEqual([]);
    expect(classChoices(cls('warlock'), 20).arcana).toEqual([6, 7, 8, 9]);
    const names = (id: string) =>
      strikeOptions(cls(id), undefined, classChoices(cls(id), 7).strike).map(
        (option) => option.id,
      );
    expect(names('cleric')).toEqual(['divine-strike', 'potent-spellcasting']);
    expect(names('druid')).toEqual(['potent-spellcasting', 'primal-strike']);
    expect(names('fighter')).toEqual([]);
    const local = strikeOptions(cls('cleric'), cls('cleric'), 'Blessed Strikes');
    expect(local[0]!.name).toBe('Divine Strike');
    expect(strikeOptions(undefined, undefined, 'Blessed Strikes')).toEqual([]);
  });

  it('filters invocations by level and required pact', () => {
    const list = (level: number, chosen: string[]) =>
      ids(optionList(options, 'Eldritch Invocation', level, builder, chosen));
    expect(list(1, [])).toEqual(
      expect.arrayContaining(['pact-of-the-tome', 'eldritch-mind']),
    );
    expect(list(1, [])).not.toContain('agonizing-blast');
    expect(list(2, [])).toContain('agonizing-blast');
    expect(list(5, [])).not.toContain('thirsting-blade');
    expect(list(5, ['pact-of-the-blade'])).toContain('thirsting-blade');
    expect(list(5, [])).not.toContain('agonizing-blast-phb');
    expect(
      ids(
        optionList(
          [{ ...options[0]!, id: 'mystery', source: 'XPHB', featureType: 'Metamagic' }],
          'Metamagic',
          20,
          builder,
          ['mystery'],
        ),
      ),
    ).toEqual(['mystery']);
  });
});

describe('ability score improvements and feats', () => {
  it('reads ability increases and caps', () => {
    expect(featAbilities(builder, ASI_FEAT)?.ability).toHaveLength(6);
    expect(featAbilities(builder, 'great-weapon-master')).toEqual({
      ability: ['str'],
      max: 20,
    });
    expect(featAbilities(builder, 'boon-of-fate')?.max).toBe(30);
    expect(featAbilities(builder, 'missing')).toBeUndefined();
    expect(improvementCount(ASI_FEAT, builder)).toBe(2);
    expect(improvementCount('great-weapon-master', builder)).toBe(1);
    expect(improvementCount('missing', builder)).toBe(0);
    expect(improvementCap(4)).toBe(20);
    expect(improvementCap(19)).toBe(30);
    expect(featCategory(8)).toBe('General');
    expect(featCategory(19)).toBe('Epic Boon');
  });

  it('checks feat prerequisites', () => {
    const known: PrerequisiteContext = {
      level: 4,
      scores: { str: 10, dex: 14 },
      className: 'Fighter',
      armor: new Set(['light']),
      martialWeapons: false,
      feats: new Set<string>(),
      featCategories: new Set<string>(),
      spellcasting: false,
    };
    const meets = (id: string, patch: Partial<PrerequisiteContext> = {}) =>
      meetsPrerequisites(builder.prerequisites![id], { ...known, ...patch });
    expect(meetsPrerequisites(undefined, known)).toBe(true);
    expect(meetsPrerequisites([], known)).toBe(true);
    expect(meets('athlete')).toBe(true);
    expect(meets('athlete', { level: 3 })).toBe(false);
    expect(meets('athlete', { scores: { str: null, dex: 12 } })).toBe(false);
    expect(meets('heavily-armored')).toBe(false);
    expect(meets('heavily-armored', { armor: new Set(['medium']) })).toBe(true);
    expect(meets('war-caster')).toBe(false);
    expect(meets('war-caster', { spellcasting: true })).toBe(true);
    expect(meets('greater-mark-of-storm')).toBe(false);
    expect(meets('greater-mark-of-storm', { feats: new Set(['mark-of-storm']) })).toBe(
      true,
    );
    expect(meets('potent-dragonmark')).toBe(false);
    expect(meets('potent-dragonmark', { featCategories: new Set(['D']) })).toBe(true);
    expect(meets('fighting-initiate')).toBe(false);
    expect(meets('fighting-initiate', { martialWeapons: true })).toBe(true);
    expect(meets('elven-accuracy')).toBe(false);
    expect(meets('squire-of-solamnia')).toBe(true);
    expect(meets('squire-of-solamnia', { className: 'Wizard' })).toBe(false);
  });

  it('collects armor training from the class, orders and feats', () => {
    expect([...armorTraining('Light, Shield', [], [])]).toEqual(['light', 'shield']);
    expect(
      armorTraining('', ['heavy', 'shields'], ['moderately-armored', 'alert']),
    ).toEqual(new Set(['medium', 'heavy', 'shield']));
  });
});

describe('species and feat choices', () => {
  const species = builder.species as Record<string, BuilderSpecies>;
  const spells = generatedItems('spells') as SpellEntry[];

  it('picks the lineage grant and the spells for a level', () => {
    const drow = speciesGrant(species['elf-xphb'], 'Drow');
    expect(grantSpells(drow, 1)).toEqual(['dancing-lights']);
    expect(grantSpells(drow, 5)).toEqual(['dancing-lights', 'faerie-fire', 'darkness']);
    expect(grantAbilities(drow)).toEqual(['int', 'wis', 'cha']);
    expect(speciesGrant(species['elf-xphb'], '')).toBeUndefined();
    expect(speciesGrant(species.aasimar, '')).toBe(species.aasimar);
    expect(speciesGrant(undefined, '')).toBeUndefined();
    expect(grantSpells(undefined, 5)).toEqual([]);
    expect(grantAbilities(undefined)).toEqual([]);
    const high = speciesGrant(species['elf-high'], '');
    expect(speciesSpellOptions(spells, high).every((spell) => spell.level === 0)).toBe(
      true,
    );
    expect(ids(speciesSpellOptions(spells, high))).toContain('fire-bolt');
    expect(speciesSpellOptions(spells, drow)).toEqual([]);
  });

  it('lists proficiency picks for origin feats', () => {
    const skilled = featProficiencyOptions(FEAT_PROFICIENCIES.skilled!, items);
    expect(skilled.filter((option) => option.kind === 'skill')).toHaveLength(18);
    expect(ids(skilled)).toEqual(
      expect.arrayContaining(['dice-set', 'lute', 'smith-s-tools']),
    );
    expect(
      ids(featProficiencyOptions(FEAT_PROFICIENCIES['purple-dragon-rook']!, items)),
    ).toEqual(['insight', 'performance', 'persuasion']);
    const feat = (id: string) => feats.find((entry) => entry.id === id);
    expect(featCastingChoice(feat('magic-initiate'))).toBe(true);
    expect(featCastingChoice(feat('alert'))).toBe(false);
    expect(featCastingChoice(undefined)).toBe(false);
  });

  it('lists items for each equipment choice', () => {
    expect(ids(choiceItems('focusSpellcastingHoly', items))).toEqual(
      expect.arrayContaining(['amulet', 'emblem', 'reliquary']),
    );
    expect(ids(choiceItems('instrumentMusical', items))).toContain('lute');
    expect(ids(choiceItems('setGaming', items))).toContain('dice-set');
    expect(ids(choiceItems('toolArtisan', items))).toContain('smith-s-tools');
    const simpleMelee = ids(choiceItems('weaponSimpleMelee', items));
    expect(simpleMelee).toContain('dagger');
    expect(simpleMelee).not.toContain('shortbow');
    expect(ids(choiceItems('weaponMartial', items))).toContain('longbow');
    expect(equipmentKey('class', 2)).toBe('class:2');
  });
});
