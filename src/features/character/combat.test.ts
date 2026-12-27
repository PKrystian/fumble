import { describe, expect, it } from 'vitest';
import classesData from '@/data/generated/classes.json';
import speciesData from '@/data/generated/species.json';
import itemsData from '@/data/generated/items.json';
import type { ClassEntry, ItemEntry, SpeciesEntry } from '@/data/compendium/types';
import { itemRow } from './compendiumRows';
import { syncClassFeatures } from './compendiumSync';
import {
  abilityScore,
  armorClass,
  armorClassBreakdown,
  castingSources,
  createCharacter,
  grantedResistances,
  longRestHitDice,
  proficiencyBonus,
  savingThrowBonus,
  skillBonus,
  SKILLS,
  spellAttackBonus,
  spellSaveDc,
  spellStats,
  unarmedStrike,
  weaponAttack,
  type Character,
  type FeatureItem,
  type InventoryItem,
} from './model';
import { lineageResistance } from './trainingRules';

const items = new Map(
  (itemsData as unknown as { items: ItemEntry[] }).items.map((item) => [item.id, item]),
);
const classes = (classesData as unknown as { items: ClassEntry[] }).items;
const species = (speciesData as unknown as { items: SpeciesEntry[] }).items;
const cls = (id: string) => classes.find((entry) => entry.id === id)!;
const kind = (id: string) => species.find((entry) => entry.id === id)!;

const own = (id: string, changes: Partial<InventoryItem> = {}): InventoryItem => ({
  ...itemRow(items.get(id)!, 1, 'Simple, Martial'),
  attuned: true,
  ...changes,
});
const feat = (id: string): FeatureItem => ({
  id,
  name: id,
  source: '',
  notes: '',
  featId: id,
});
const hero = (changes: Partial<Character> = {}): Character => ({
  ...createCharacter('Mira'),
  ...changes,
  abilities: { ...createCharacter().abilities, ...changes.abilities },
});
const scores = (changes: Partial<Character['abilities']>) => ({
  ...createCharacter().abilities,
  ...changes,
});
const synced = (
  character: Character,
  classId?: string,
  speciesId?: string,
): Character => ({
  ...character,
  ...syncClassFeatures(
    character,
    classId ? cls(classId) : undefined,
    undefined,
    speciesId ? kind(speciesId) : undefined,
    undefined,
  ),
});
const attackWith = (character: Character, id: string) => {
  const item = character.inventory.find((entry) => entry.itemId === id)!;
  return weaponAttack(character, item.weapon!, item.bonuses);
};

describe('Unarmed Strikes', () => {
  it('uses Martial Arts dice and Dexterity for monks', () => {
    const base = hero({ level: 5, abilities: scores({ dex: 18 }) });
    expect(unarmedStrike(synced(base, 'monk'))).toMatchObject({
      ability: 'dex',
      toHit: 7,
      damage: '1d8+4',
      critical: '2d8+4',
    });
    expect(unarmedStrike(synced(base, 'monk-phb')).damage).toBe('1d6+4');
    expect(unarmedStrike(synced({ ...base, level: 17 }, 'monk')).damage).toBe('1d12+4');
    const armored = { ...base, inventory: [own('leather-armor')] };
    expect(unarmedStrike(synced(armored, 'monk'))).toMatchObject({
      ability: 'str',
      damage: '1',
    });
  });

  it('counts feats, styles, natural weapons, and magic wraps', () => {
    const base = hero({ abilities: scores({ str: 16 }) });
    expect(unarmedStrike(base).damage).toBe('4');
    expect(unarmedStrike({ ...base, features: [feat('tavern-brawler')] }).damage).toBe(
      '1d4+3',
    );
    const fighter = { ...base, features: [feat('unarmed-fighting')] };
    expect(unarmedStrike(fighter).damage).toBe('1d8+3');
    expect(unarmedStrike({ ...fighter, inventory: [own('shield')] }).damage).toBe(
      '1d6+3',
    );
    expect(unarmedStrike(synced(base, undefined, 'tabaxi'))).toMatchObject({
      damage: '1d6+3',
      damageType: 'slashing',
    });
    expect(
      unarmedStrike({ ...base, inventory: [own('2-wraps-of-unarmed-power')] }),
    ).toMatchObject({ toHit: 7, damage: '6' });
  });

  it('lets monks use Dexterity and the larger die with simple weapons', () => {
    const base = hero({
      level: 11,
      abilities: scores({ dex: 18 }),
      inventory: [own('quarterstaff'), own('greatsword'), own('shortsword')],
    });
    const monk = synced(base, 'monk');
    expect(attackWith(monk, 'quarterstaff')).toMatchObject({
      ability: 'dex',
      damage: '1d10+4',
      versatile: { damage: '1d10+4' },
    });
    expect(attackWith(monk, 'greatsword')).toMatchObject({ ability: 'str' });
    expect(attackWith(monk, 'shortsword').damage).toBe('1d10+4');
    const older = synced(base, 'monk-phb');
    expect(attackWith(older, 'quarterstaff').damage).toBe('1d8+4');
    expect(attackWith(older, 'shortsword').damage).toBe('1d6+4');
  });
});

describe('fighting styles and armor feats', () => {
  it('adds Archery and Dueling to the right attacks', () => {
    const character = hero({
      abilities: scores({ str: 16, dex: 14 }),
      features: [feat('archery'), { ...feat('x'), optionalFeatureId: 'dueling' }],
      inventory: [own('longbow'), own('longsword'), own('greatsword')],
    });
    expect(attackWith(character, 'longbow')).toMatchObject({
      toHit: 6,
      damage: '1d8+2',
      sources: ['archery'],
    });
    expect(attackWith(character, 'longsword')).toMatchObject({
      toHit: 5,
      damage: '1d8+5',
      versatile: { damage: '1d10+3', critical: '2d10+3' },
    });
    expect(attackWith(character, 'greatsword').damage).toBe('2d6+3');
  });

  it('adds Defense, Medium Armor Master, and Dual Wielder to Armor Class', () => {
    const character = hero({ abilities: scores({ dex: 16 }) });
    const scale = own('scale-mail');
    expect(armorClass({ ...character, inventory: [scale] })).toBe(16);
    expect(
      armorClass({
        ...character,
        inventory: [scale],
        features: [feat('defense'), feat('medium-armor-master')],
      }),
    ).toBe(18);
    expect(armorClass({ ...character, features: [feat('defense')] })).toBe(13);
    const paired = {
      ...character,
      features: [feat('dual-wielder-phb')],
      inventory: [own('shortsword'), own('dagger')],
    };
    expect(armorClassBreakdown(paired)).toMatchObject({ total: 14 });
    expect(armorClass({ ...paired, inventory: [own('shortsword')] })).toBe(13);
  });
});

describe('magic items', () => {
  it('raises ability scores while the item works', () => {
    const base = hero({
      level: 4,
      abilities: scores({ str: 10, con: 14, int: 8 }),
      hp: { current: 20, max: 20, temp: 0 },
    });
    const wearing = {
      ...base,
      inventory: [
        own('belt-of-fire-giant-strength'),
        own('belt-of-dwarvenkind'),
        own('headband-of-intellect', { attuned: false }),
      ],
    };
    expect(abilityScore(wearing, 'str')).toBe(25);
    expect(abilityScore(wearing, 'con')).toBe(16);
    expect(abilityScore(wearing, 'int')).toBe(8);
    expect(savingThrowBonus(wearing, 'str')).toBe(7);
    expect(abilityScore({ ...wearing, abilities: scores({ con: 20 }) }, 'con')).toBe(20);
    const patch = syncClassFeatures(
      wearing,
      cls('fighter'),
      undefined,
      undefined,
      undefined,
    );
    expect(patch.hp).toMatchObject({
      featureBonus: 4,
      featureSources: ['Belt of Dwarvenkind'],
    });
  });

  it('counts spell, check, save, and proficiency bonuses', () => {
    const character = hero({
      level: 5,
      spellcastingAbility: 'cha',
      abilities: scores({ cha: 16 }),
      inventory: [
        own('1-rod-of-the-pact-keeper'),
        own('stone-of-good-luck'),
        own('chronolometer'),
        own('ioun-stone-mastery'),
      ],
    });
    expect(proficiencyBonus(character)).toBe(4);
    expect(spellSaveDc(character)).toBe(16);
    expect(spellAttackBonus(character)).toBe(8);
    expect(savingThrowBonus(character, 'int')).toBe(2);
    expect(savingThrowBonus(character, 'wis')).toBe(1);
    expect(skillBonus(character, SKILLS[0]!)).toBe(1);
  });

  it('ignores Armor Class bonuses that need no armor or shield', () => {
    const base = hero({ inventory: [own('bracers-of-defense')] });
    expect(armorClass(base)).toBe(12);
    expect(armorClass({ ...base, inventory: [...base.inventory, own('shield')] })).toBe(
      12,
    );
    const badge = hero({ inventory: [own('badge-of-the-watch'), own('leather-armor')] });
    expect(armorClass(badge)).toBe(13);
  });
});

describe('spellcasting by class', () => {
  it('gives each class its own save DC and attack', () => {
    const character = hero({
      level: 6,
      spellcastingAbility: 'wis',
      abilities: scores({ wis: 20, int: 14 }),
      multiclass: [{ id: 'w', className: 'Wizard', subclass: '', level: 1 }],
      inventory: [own('1-arcane-grimoire')],
    });
    const wizard = { level: 1, cls: cls('wizard'), subclass: undefined };
    const patch = syncClassFeatures(
      character,
      cls('cleric'),
      undefined,
      undefined,
      undefined,
      { multiclass: [wizard] },
    );
    expect(patch.casting).toEqual([
      { name: 'Cleric', ability: 'wis', classId: 'cleric' },
      { name: 'Wizard', ability: 'int', classId: 'wizard' },
    ]);
    const both = { ...character, ...patch };
    expect(castingSources(both)).toEqual([
      { name: 'Cleric', ability: 'wis', dc: 16, attack: 8 },
      { name: 'Wizard', ability: 'int', dc: 14, attack: 6 },
    ]);
    expect(spellSaveDc(both)).toBe(16);
    expect(castingSources({ ...both, spellcastingAbility: 'cha' })).toHaveLength(1);
    expect(castingSources({ ...both, spellcastingAbility: null })).toEqual([]);
    expect(spellStats(both, 'cha')).toMatchObject({ ability: 'cha', dc: 12 });
  });

  it('counts fighters and rogues only with a spellcasting subclass', () => {
    const fighter = cls('fighter');
    const knight = fighter.subclasses.find((sub) => sub.name === 'Eldritch Knight')!;
    const character = hero({ level: 3 });
    expect(
      syncClassFeatures(character, fighter, undefined, undefined, undefined).casting,
    ).toBeUndefined();
    expect(
      syncClassFeatures(character, fighter, knight, undefined, undefined).casting,
    ).toEqual([{ name: 'Fighter', ability: 'int', classId: 'fighter' }]);
  });

  it('attacks with any ability the player picks', () => {
    const character = hero({
      abilities: scores({ cha: 18 }),
      inventory: [own('longsword')],
    });
    const { weapon } = character.inventory[0]!;
    expect(weaponAttack(character, { ...weapon!, ability: 'cha' })).toMatchObject({
      ability: 'cha',
      toHit: 6,
      damage: '1d8+4',
    });
  });
});

describe('rests and resistances', () => {
  it('returns half the Hit Dice with 2014 classes and all of them with 2024 classes', () => {
    const tired = hero({ level: 5, hitDiceUsed: 5 });
    expect(longRestHitDice(synced(tired, 'fighter'))).toBe(5);
    const older = synced(tired, 'fighter-phb');
    expect(older.edition).toBe('2014');
    expect(longRestHitDice(older)).toBe(2);
    expect(longRestHitDice({ ...older, level: 1, hitDiceUsed: 1 })).toBe(1);
  });

  it('lists resistances from the species and the lineage', () => {
    expect(grantedResistances(synced(hero(), undefined, 'dwarf-phb'))).toEqual([
      { type: 'poison', source: kind('dwarf-phb').name },
    ]);
    expect(grantedResistances(hero())).toEqual([]);
    expect(lineageResistance('dragonborn', 'Red / Fire')).toBe('fire');
    expect(lineageResistance('tiefling', 'Abyssal')).toBe('poison');
    expect(lineageResistance('elf-xphb', 'Drow')).toBeUndefined();
  });
});
