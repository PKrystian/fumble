import { describe, expect, it } from 'vitest';
import type {
  ClassEntry,
  FeatEntry,
  ItemEntry,
  OptionalFeatureEntry,
  SpellEntry,
} from '@/data/compendium/types';
import builderJson from '@/data/generated/builder.json';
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
  meetsPrerequisite,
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
    expect(meetsPrerequisite('', 1, {})).toBe(true);
    expect(meetsPrerequisite(undefined, 1, {})).toBe(true);
    expect(meetsPrerequisite('Level 4+', 3, {})).toBe(false);
    expect(meetsPrerequisite('Level 4+', 4, {})).toBe(true);
    const either = 'Level 4+, Strength 13+ or Level 4+, Dexterity 13+';
    expect(meetsPrerequisite(either, 4, { str: 10, dex: 14 })).toBe(true);
    expect(meetsPrerequisite(either, 4, { str: 10, dex: 12 })).toBe(false);
    expect(meetsPrerequisite('Level 4+, Spellcasting feature', 4, {})).toBe(true);
    expect(meetsPrerequisite('Strength 13+', 1, { str: 13 })).toBe(true);
    expect(meetsPrerequisite('Strength 13+', 1, { str: null })).toBe(false);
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
