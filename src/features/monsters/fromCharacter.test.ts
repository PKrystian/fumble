import { describe, expect, it } from 'vitest';
import {
  createCharacter,
  type Character,
  type WeaponStats,
} from '@/features/character/model';
import {
  attackCount,
  averageDamage,
  characterStatblock,
  spellDamage,
} from './fromCharacter';
import { hitPoints } from './model';

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const weapon = (patch: Partial<WeaponStats> = {}): WeaponStats => ({
  damage: '1d8',
  damageType: 'slashing',
  ability: 'auto',
  ranged: false,
  finesse: false,
  proficient: true,
  range: '',
  properties: '',
  mastery: '',
  ...patch,
});

function hero(patch: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Vex'),
    level: 5,
    abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 },
    hp: { current: 44, max: 44, temp: 0 },
    ...patch,
  };
}

describe('character to stat block', () => {
  it('averages damage and counts extra attacks', () => {
    expect(averageDamage('1d8+3')).toBe(7);
    expect(averageDamage('2d6 - 1')).toBe(6);
    expect(averageDamage('d4')).toBe(2);
    expect(averageDamage('-1d4')).toBe(1);
    expect(averageDamage('0')).toBe(1);
    const feature = (name: string) => ({ id: name, name, source: '', notes: '' });
    expect(attackCount(hero())).toBe(1);
    expect(attackCount(hero({ features: [feature('Extra Attack')] }))).toBe(2);
    expect(attackCount(hero({ features: [feature('Dwa dodatkowe ataki')] }))).toBe(3);
    expect(attackCount(hero({ features: [feature('Three Extra Attacks')] }))).toBe(4);
  });

  it('builds a fighter with armor, weapons, skills, and features', () => {
    const draft = characterStatblock(
      hero({
        savingThrowProficiencies: ['str', 'con', 'str'],
        skillProficiencies: ['athletics'],
        skillExpertise: ['perception'],
        speed: { walk: 30, swim: 15, climb: 0, fly: 20 },
        languages: 'Common',
        defenses: 'Fire',
        features: [
          { id: 'f', name: 'Extra Attack', source: '', notes: 'Twice.' },
          { id: 'g', name: ' ', source: '', notes: 'Hidden' },
        ],
        inventory: [
          {
            id: 'a',
            name: 'Chain Mail',
            quantity: 1,
            notes: '',
            armorType: 'heavy',
            baseAc: 16,
            equipped: true,
          },
          {
            id: 'b',
            name: ' ',
            quantity: 1,
            notes: '',
            armorType: 'shield',
            equipped: true,
          },
          {
            id: 'c',
            name: 'Glaive',
            quantity: 1,
            notes: '',
            weapon: weapon({ damage: '1d10', properties: 'Heavy, Reach' }),
          },
          {
            id: 'd',
            name: '',
            quantity: 1,
            notes: '',
            weapon: weapon({ ranged: true, range: '80/320', damageType: 'piercing' }),
          },
          {
            id: 'e',
            name: 'Club',
            quantity: 1,
            notes: '',
            weapon: weapon({ ranged: true, damage: '1d4' }),
          },
          {
            id: 'f',
            name: 'Twin',
            quantity: 1,
            notes: '',
            weapon: weapon({ damage: '1d12', properties: 'Heavy, Reach' }),
          },
        ],
      }),
      { species: 'Human' },
      t,
    );
    expect(draft).toMatchObject({
      name: 'Vex',
      size: 'Medium',
      creatureType: 'npcStatblock.humanoidOf {"species":"Human"}',
      acNote: 'Chain Mail',
      ac: 18,
      hitDice: 5,
      saves: ['str', 'con'],
      resistances: 'Fire',
      languages: 'Common',
      senses: 'npcStatblock.passive {"value":17}',
    });
    expect(hitPoints(draft).average).toBe(44);
    expect(draft.speed).toBe(
      'npcStatblock.speed.walk {"value":30}, npcStatblock.speed.swim {"value":15}, npcStatblock.speed.fly {"value":20}',
    );
    expect(draft.skills).toBe(
      'character.sheet.skillNames.athletics +6, character.sheet.skillNames.perception +7',
    );
    const actions = draft.sections.actions;
    expect(actions.map((section) => section.name)).toEqual([
      'npcStatblock.multiattack',
      'Glaive',
      'monsterBuilder.attack.defaultName',
      'Club',
      'Twin',
    ]);
    expect(actions[1]!.text).toContain('"distance":"10"');
    expect(actions[1]!.text).toContain('"average":8,"dice":"1d10 + 3"');
    expect(actions[2]!.text).toContain('rangedText');
    expect(actions[2]!.text).toContain('"distance":"80/320"');
    expect(actions[3]!.text).toContain('"distance":"30"');
    expect(draft.sections.traits.map((section) => section.name)).toEqual([
      'Extra Attack',
    ]);
    expect(draft.calc).toMatchObject({ dpr: 18, attack: 6, flying: true });
    expect(draft.cr).toBe('3');
  });

  it('falls back to an unarmed strike and lists spells by level', () => {
    const draft = characterStatblock(
      hero({
        name: ' ',
        level: 0,
        abilities: { str: 8, dex: 10, con: 40, int: 18, wis: 10, cha: 10 },
        hp: { current: 0, max: 0, temp: 0 },
        spellcastingAbility: 'int',
        spellSlots: [
          {
            level: 1,
            longRestMax: 4,
            usedLongRest: 0,
            shortRestMax: 0,
            usedShortRest: 0,
          },
        ],
        spells: [
          { id: '1', name: 'Fire Bolt', level: 0, prepared: true, source: '' },
          { id: '2', name: 'Shield', level: 1, prepared: true, source: '' },
          { id: '3', name: 'Fireball', level: 3, prepared: true, source: '' },
          { id: '4', name: ' ', level: 2, prepared: true, source: '' },
        ],
      }),
      { species: '' },
      t,
    );
    expect(draft.name).toBe('character.unnamed');
    expect(draft.creatureType).toBe('npcStatblock.humanoid');
    expect(draft.abilities.con).toBe(30);
    expect(draft.hitDice).toBe(1);
    expect(draft.acNote).toBe('');
    expect(draft.sections.actions).toEqual([
      expect.objectContaining({ name: 'npcStatblock.unarmed' }),
    ]);
    expect(draft.sections.actions[0]!.text).toContain('"bonus":0,"average":1');
    const spellcasting = draft.sections.traits[0]!;
    expect(spellcasting.name).toBe('npcStatblock.spellcasting');
    expect(spellcasting.text.split('\n\n')).toEqual([
      'npcStatblock.spellcastingText {"name":"character.unnamed","ability":"character.sheet.abilities.int","dc":13,"bonus":5}',
      'npcStatblock.cantrips {"list":"Fire Bolt"}',
      'npcStatblock.spellLevelSlots {"level":1,"slots":4,"list":"Shield"}',
      'npcStatblock.spellLevel {"level":3,"slots":0,"list":"Fireball"}',
    ]);
    expect(draft.calc.saveDc).toBe(13);
  });

  it('shortens long traits and leaves out bare build choices', () => {
    const feature = (name: string, notes: string) => ({
      id: name,
      name,
      source: '',
      notes,
    });
    const sentence = `${'Word '.repeat(60).trim()}. `;
    const { traits } = characterStatblock(
      hero({
        features: [
          feature('Short', 'You see in the dark.'),
          feature('Long', sentence.repeat(3)),
          feature('Wall', 'word '.repeat(200)),
          feature('Subclass', ''),
          feature('Ability Score Improvement', 'Strength +2'),
          feature('Zwiększenie Wartości Cech', 'Siła +2'),
        ],
      }),
      { species: '' },
      t,
    ).sections;
    expect(traits.map((trait) => trait.name)).toEqual(['Short', 'Long', 'Wall']);
    expect(traits[0]!.text).toBe('You see in the dark.');
    expect(traits[1]!.text).toBe(sentence.trim());
    expect(traits[2]!.text).toMatch(/word\.\.\.$/);
    expect(traits[2]!.text.length).toBeLessThanOrEqual(403);
  });

  it('rates a caster by its strongest spell slots', () => {
    const slot = (level: number, longRestMax: number, shortRestMax = 0) => ({
      level,
      longRestMax,
      usedLongRest: 0,
      shortRestMax,
      usedShortRest: 0,
    });
    const caster = hero({
      spellcastingAbility: 'int',
      spellSlots: [slot(1, 4), slot(2, 3), slot(3, 2)],
      spells: [{ id: '1', name: 'Fireball', level: 3, prepared: true, source: '' }],
    });
    expect(spellDamage(caster)).toBe(Math.floor((27 + 27 + 16) / 3));
    expect(spellDamage({ ...caster, spellSlots: [slot(5, 0, 2)] })).toBe(29);
    expect(spellDamage({ ...caster, spells: [] })).toBe(0);
    expect(spellDamage({ ...caster, spellcastingAbility: null })).toBe(0);
    expect(characterStatblock(caster, { species: '' }, t).calc).toMatchObject({
      dpr: 23,
      useSave: true,
    });
  });
});
