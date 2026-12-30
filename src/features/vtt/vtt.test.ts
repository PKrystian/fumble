import { describe, expect, it } from 'vitest';
import { createCharacter, type Character } from '@/features/character/model';
import { defaultDraft, type MonsterDraft } from '@/features/monsters/model';
import {
  crNumber,
  diceFormula,
  escapeHtml,
  fileSlug,
  foundryId,
  modifier,
  paragraphs,
  parseSenses,
  parseSpeeds,
  roll20Id,
  schoolKey,
  skillIds,
  plainDraft,
} from './common';
import {
  characterToFoundry,
  creatureType,
  monsterSkills,
  monsterToFoundry,
  type CharacterContext,
} from './foundry';
import { characterToRoll20, monsterToRoll20, type Roll20Attribute } from './roll20';

const context: CharacterContext = {
  names: {
    className: (value) => (value === 'wizard' ? 'Wizard' : value),
    species: 'Elf',
    background: 'Sage',
  },
  spells: new Map([['fire-bolt', { school: 'Evocation', description: 'Hurl fire.' }]]),
};

function hero(patch: Partial<Character> = {}): Character {
  return {
    ...createCharacter('Ilya'),
    className: 'wizard',
    subclass: 'Evoker|XPHB',
    level: 3,
    abilities: { str: 8, dex: 14, con: 12, int: 16, wis: 10, cha: 13 },
    savingThrowProficiencies: ['int', 'wis'],
    skillProficiencies: ['arcana', 'history'],
    skillExpertise: ['arcana'],
    spellcastingAbility: 'int',
    languages: 'Common, Elvish',
    weaponProficiencies: 'Daggers',
    armorProficiencies: 'None',
    notes: 'First line\nsecond\n\nNew <part>',
    spells: [
      { id: 's1', name: 'Fire Bolt', level: 0, prepared: false, spellId: 'fire-bolt' },
      { id: 's2', name: 'Shield', level: 1, prepared: true },
    ],
    features: [
      { id: 'f1', name: 'Arcane Recovery', notes: 'Regain slots.', source: 'Wizard' },
    ],
    actions: [{ id: 'a1', name: 'Dash', notes: '' }],
    inventory: [
      { id: 'i1', name: 'Mage Armor Robe', notes: '', quantity: 1 },
      {
        id: 'i2',
        name: 'Leather',
        notes: 'Soft',
        quantity: 1,
        armorType: 'light',
        baseAc: 11,
        equipped: true,
      },
      {
        id: 'i3',
        name: 'Shield',
        notes: '',
        quantity: 1,
        armorType: 'shield',
        equipped: false,
      },
    ],
    ...patch,
  };
}

function monster(patch: Partial<MonsterDraft> = {}): MonsterDraft {
  const base = defaultDraft();
  return {
    ...base,
    name: 'Ash Drake',
    size: 'Large',
    creatureType: 'Dragon (chromatic)',
    alignment: 'Chaotic Evil',
    acNote: 'natural armor',
    speed: '30 ft., fly 60 ft., swim 20 ft., climb 10 ft.',
    skills: 'Perception +4, Skradanie się +3, Nonsense +2, broken',
    senses: 'darkvision 60 ft., blindsight 10 ft., keen smell',
    languages: 'Draconic',
    resistances: 'fire',
    immunities: 'poison',
    vulnerabilities: 'cold',
    conditionImmunities: 'frightened',
    saves: ['dex', 'wis'],
    cr: '2',
    legendaryUses: 2,
    sections: {
      traits: [{ id: 't', name: 'Keen Smell', text: 'Advantage.' }],
      actions: [
        { id: 'a', name: 'Bite', text: 'Melee attack.' },
        { id: 'e', name: '', text: '' },
        { id: 'n', name: '', text: 'Nameless.' },
      ],
      bonusActions: [{ id: 'b', name: 'Leap', text: 'Jumps.' }],
      reactions: [{ id: 'r', name: 'Tail', text: 'Swipes.' }],
      legendaryActions: [{ id: 'l', name: 'Wing', text: 'Beats.' }],
    },
    ...patch,
  };
}

function attr(list: Roll20Attribute[], name: string): Roll20Attribute | undefined {
  return list.find((item) => item.name === name);
}

function rowValues(list: Roll20Attribute[], section: string, field: string): string[] {
  return list
    .filter(
      (item) =>
        item.name.startsWith(`repeating_${section}_`) && item.name.endsWith(`_${field}`),
    )
    .map((item) => item.current);
}

describe('vtt helpers', () => {
  it('makes ids in each tabletop format', () => {
    expect(foundryId()).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(roll20Id()).toMatch(/^-[A-Za-z0-9_-]{19}$/);
  });

  it('escapes text and splits paragraphs', () => {
    expect(escapeHtml('<a href="x">&</a>')).toBe(
      '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;',
    );
    expect(paragraphs('One\ntwo\n\n  \n\nThree')).toBe('<p>One<br />two</p><p>Three</p>');
    expect(paragraphs('')).toBe('');
  });

  it('reads numbers out of stat block text', () => {
    expect(modifier(15)).toBe(2);
    expect(crNumber('1/2')).toBe(0.5);
    expect(diceFormula('11 (2d10)')).toBe('2d10');
    expect(diceFormula('2d10')).toBe('2d10');
    expect(crNumber('5')).toBe(5);
    expect(crNumber('x')).toBe(0);
    expect(schoolKey('Wywoływanie')).toBe('evo');
    expect(schoolKey(undefined)).toBe('');
    expect(
      parseSpeeds('30 ft., lot 60 ft. (hover), climb 20 ft., burrow 5 ft., 40 ft., swim'),
    ).toEqual({
      walk: 30,
      fly: 60,
      swim: null,
      climb: 20,
      burrow: 5,
    });
    expect(parseSenses('widzenie w ciemności 18 m; tremorsense, odd')).toEqual({
      ranges: { darkvision: 18, blindsight: null, tremorsense: null, truesight: null },
      special: 'tremorsense, odd',
    });
    expect(skillIds().get('percepcja')).toBe('perception');
    expect(fileSlug('Żółć Łuk!', 'x')).toBe('zolc-luk');
    expect(fileSlug('***', 'fallback')).toBe('fallback');
  });

  it('reads creature types and monster skills', () => {
    expect(creatureType('Dragon (chromatic)')).toEqual({
      value: 'dragon',
      subtype: 'chromatic',
      custom: '',
      swarm: '',
    });
    expect(creatureType('Bog spirit')).toEqual({
      value: 'custom',
      subtype: '',
      custom: 'Bog spirit',
      swarm: '',
    });
    expect(creatureType('')).toEqual({
      value: '',
      subtype: '',
      custom: '',
      swarm: '',
    });
    expect(creatureType('Swarm of Tiny Fiends (Devil)')).toEqual({
      value: 'fiend',
      subtype: 'Devil',
      custom: '',
      swarm: 'tiny',
    });
    expect(creatureType('Rój Małych Bestii')).toMatchObject({
      value: 'beast',
      swarm: 'sm',
    });
    expect(monsterSkills('Stealth +6, Percepcja + 3', skillIds())).toEqual([
      { id: 'stealth', bonus: 6 },
      { id: 'perception', bonus: 3 },
    ]);
  });
});

describe('Foundry VTT export', () => {
  it('builds a character actor with items', () => {
    const actor = characterToFoundry(hero(), context);
    expect(actor).toMatchObject({ name: 'Ilya', type: 'character' });
    expect(actor.system.abilities.int).toEqual({ value: 16, proficient: 1 });
    expect(actor.system.abilities.str?.proficient).toBe(0);
    expect(actor.system.skills.arc?.value).toBe(2);
    expect(actor.system.details.xp.value).toBe(0);
    expect(actor.system.skills.his?.value).toBe(1);
    expect(actor.system.skills.ste?.value).toBe(0);
    expect(actor.system.attributes.ac).toEqual({ calc: 'flat', flat: 13 });
    expect(actor.system.attributes.movement).toMatchObject({
      walk: '30',
      fly: null,
      units: 'ft',
    });
    expect(actor.system.details.biography.value).toBe(
      '<p>First line<br />second</p><p>New &lt;part&gt;</p>',
    );
    const byType = (type: string) => actor.items.filter((item) => item.type === type);
    expect(byType('class')[0]).toMatchObject({
      name: 'Wizard',
      system: {
        identifier: 'wizard',
        levels: 3,
        hd: { denomination: 'd6' },
        spellcasting: { progression: 'full', ability: 'int' },
      },
    });
    expect(byType('subclass')[0]).toMatchObject({
      name: 'Evoker',
      system: { classIdentifier: 'wizard' },
    });
    expect(byType('race')[0]?.name).toBe('Elf');
    expect(byType('background')[0]?.name).toBe('Sage');
    expect(actor.system.details.race).toBe(byType('race')[0]?._id);
    expect(byType('feat').map((item) => item.name)).toEqual(['Arcane Recovery', 'Dash']);
    expect(byType('spell').map((item) => item.system)).toEqual([
      expect.objectContaining({ level: 0, school: 'evo', method: 'spell', prepared: 0 }),
      expect.objectContaining({ level: 1, school: '', prepared: 1 }),
    ]);
    expect(byType('equipment').map((item) => item.system)).toEqual([
      expect.objectContaining({
        armor: { value: 11 },
        equipped: true,
        type: { value: 'light', baseItem: '' },
      }),
      expect.objectContaining({ armor: { value: 0 }, equipped: false }),
    ]);
    expect(byType('loot')[0]?.system).toMatchObject({ quantity: 1 });
  });

  it('covers multiclass, pact magic, and empty details', () => {
    const actor = characterToFoundry(
      hero({
        name: ' ',
        className: 'warlock',
        subclass: '',
        multiclass: [{ id: 'm1', className: 'Warlock', subclass: '', level: 1 }],
        spellcastingAbility: null,
        speed: { walk: 30, swim: 10, climb: 15, fly: 20 },
        hp: { current: 5, max: 9, temp: 2 },
      }),
      { ...context, names: { ...context.names, species: '', background: '' } },
    );
    expect(actor.name).toBe('Character');
    expect(actor.items.some((item) => item.type === 'race')).toBe(false);
    expect(actor.items.some((item) => item.type === 'background')).toBe(false);
    expect(actor.system.attributes.hp).toEqual({ value: 5, max: 9, temp: 2 });
    expect(actor.system.attributes.movement).toMatchObject({
      swim: '10',
      climb: '15',
      fly: '20',
    });
    const classes = actor.items.filter((item) => item.type === 'class');
    expect(classes.map((item) => item.system)).toEqual([
      expect.objectContaining({
        hd: { denomination: 'd8', spent: 0 },
        spellcasting: { progression: 'pact', ability: '' },
      }),
      expect.objectContaining({ identifier: 'warlock' }),
    ]);
    const spells = actor.items.filter((item) => item.type === 'spell');
    expect(spells.map((item) => item.system.method)).toEqual(['spell', 'pact']);
    expect(actor.system.details.biography).toBeDefined();
  });

  it('treats a character without a class as having no pact magic', () => {
    const actor = characterToFoundry(hero({ className: ' ', multiclass: [] }), context);
    expect(actor.items.filter((item) => item.type === 'class')).toEqual([]);
    expect(actor.system.details.originalClass).toBe('');
    expect(
      actor.items
        .filter((item) => item.type === 'spell')
        .map((item) => item.system.method),
    ).toEqual(['spell', 'spell']);
    const fighter = characterToFoundry(hero({ className: 'fighter' }), context);
    expect(fighter.items.find((item) => item.type === 'class')?.system).toMatchObject({
      hd: { denomination: 'd10' },
      spellcasting: { progression: 'none', ability: '' },
    });
  });

  it('builds an NPC actor from the monster builder', () => {
    const actor = monsterToFoundry(monster());
    expect(actor).toMatchObject({ name: 'Ash Drake', type: 'npc' });
    expect(actor.system.abilities.dex?.proficient).toBe(1);
    expect(actor.system.attributes.movement).toMatchObject({
      walk: '30',
      fly: '60',
      swim: '20',
      climb: '10',
      burrow: null,
    });
    expect(actor.system.attributes.senses).toEqual({
      ranges: { darkvision: 60, blindsight: 10, tremorsense: null, truesight: null },
      special: 'keen smell',
      units: 'ft',
    });
    expect(actor.system.details).toMatchObject({
      alignment: 'Chaotic Evil',
      cr: 2,
      type: { value: 'dragon', subtype: 'chromatic', custom: '', swarm: '' },
    });
    expect(actor.system.details.biography.value).toBe('<p>natural armor</p>');
    expect(actor.system.traits).toMatchObject({
      size: 'lg',
      dr: { value: ['fire'], custom: '' },
      di: { value: ['poison'], custom: '' },
      dv: { value: ['cold'], custom: '' },
      ci: { value: ['frightened'], custom: '' },
    });
    expect(Object.keys(actor.system.skills).sort()).toEqual(['prc', 'ste']);
    expect(actor.system.resources.legact.max).toBe(2);
    expect(actor.items.map((item) => item.name)).toEqual([
      'Keen Smell',
      'Bite',
      '-',
      'Leap',
      'Tail',
      'Wing',
    ]);
  });

  it('writes known names as Foundry keys in both languages', () => {
    const traits = (patch: Partial<MonsterDraft>) =>
      monsterToFoundry(monster(patch)).system.traits;
    expect(
      traits({
        languages: 'Common, Deep Speech, telepathy 60 ft.',
        resistances: 'cold; fire, nonmagical attacks',
      }),
    ).toMatchObject({
      languages: { value: ['common', 'deep'], custom: 'telepathy 60 ft.' },
      dr: { value: ['cold', 'fire'], custom: 'nonmagical attacks' },
    });
    expect(
      traits({
        languages: 'Wspólny, Smoczy',
        immunities: 'trucizna, ogień',
        conditionImmunities: 'Przestraszony',
      }),
    ).toMatchObject({
      languages: { value: ['common', 'draconic'], custom: '' },
      di: { value: ['poison', 'fire'], custom: '' },
      ci: { value: ['frightened'], custom: '' },
    });
  });

  it('keeps expertise and odd skill bonuses of a monster', () => {
    const base = monster();
    const dex = Math.floor((base.abilities.dex - 10) / 2);
    const wis = Math.floor((base.abilities.wis - 10) / 2);
    const { skills } = monsterToFoundry({
      ...base,
      skills: `Stealth +${dex + 4}, Perception +${wis + 3}`,
    }).system;
    expect(skills.ste).toMatchObject({ value: 2 });
    expect(skills.ste).not.toHaveProperty('bonuses');
    expect(skills.prc).toMatchObject({ value: 1, bonuses: { check: '+1' } });
  });

  it('falls back for an empty monster', () => {
    const actor = monsterToFoundry({
      ...defaultDraft(),
      speed: '',
      size: 'Odd' as MonsterDraft['size'],
    });
    expect(actor.name).toBe('Monster');
    expect(actor.system.traits.size).toBe('med');
    expect(actor.system.attributes.movement.walk).toBeNull();
    expect(actor.system.details.biography.value).toBe('');
    expect(actor.items).toEqual([]);
  });
});

describe('Roll20 export', () => {
  it('names the size of a monster in the language of the page', () => {
    const type = (locale?: 'pl') =>
      attr(monsterToRoll20(monster(), locale).character.attribs, 'npc_type')?.current;
    expect(type()).toMatch(/^Large Dragon/);
    expect(type('pl')).toMatch(/^Duży Dragon/);
  });

  it('builds a character for the D&D 5E by Roll20 sheet', () => {
    const file = characterToRoll20(
      hero({
        multiclass: [
          { id: 'm1', className: 'fighter', subclass: 'Champion|XPHB', level: 1 },
        ],
        inspiration: true,
        exhaustion: 1,
        deathSaves: { successes: 2, failures: 1 },
        hp: { current: 10, max: 14, temp: 3 },
      }),
      context,
    );
    expect(file).toMatchObject({ schema_version: 2, type: 'character' });
    expect(file.character.bio).toBe('First line<br>second<br><br>New &lt;part&gt;');
    const list = file.character.attribs;
    expect(attr(list, 'class')?.current).toBe('Wizard');
    expect(attr(list, 'experience')?.current).toBe('0');
    expect(attr(list, 'subclass')?.current).toBe('Evoker');
    expect(attr(list, 'base_level')?.current).toBe('2');
    expect(attr(list, 'multiclass1')?.current).toBe('fighter');
    expect(attr(list, 'multiclass1_subclass')?.current).toBe('Champion');
    expect(attr(list, 'intelligence_mod')?.current).toBe('3');
    expect(attr(list, 'intelligence_save_prof')?.current).toBe('(@{pb})');
    expect(attr(list, 'strength_save_prof')?.current).toBe('0');
    expect(attr(list, 'arcana_type')?.current).toBe('2');
    expect(attr(list, 'history_prof')?.current).toBe('(@{pb}*@{history_type})');
    expect(attr(list, 'sleight_of_hand_prof')?.current).toBe('0');
    expect(attr(list, 'hp')).toMatchObject({ current: '10', max: '14' });
    expect(attr(list, 'hp_temp')?.current).toBe('3');
    expect(attr(list, 'inspiration')?.current).toBe('on');
    expect(attr(list, 'deathsave_succ2')?.current).toBe('on');
    expect(attr(list, 'deathsave_succ3')?.current).toBe('0');
    expect(attr(list, 'deathsave_fail1')?.current).toBe('on');
    expect(attr(list, 'spellcasting_ability')?.current).toBe('@{intelligence_mod}+');
    expect(rowValues(list, 'spell-cantrip', 'spellschool')).toEqual(['evocation']);
    expect(rowValues(list, 'spell-1', 'spelllevel')).toEqual(['1']);
    expect(rowValues(list, 'spell-1', 'spellprepared')).toEqual(['1']);
    expect(rowValues(list, 'traits', 'name')).toEqual(['Arcane Recovery', 'Dash']);
    expect(rowValues(list, 'proficiencies', 'prof_type')).toEqual([
      'LANGUAGE',
      'WEAPON',
      'ARMOR',
    ]);
    expect(rowValues(list, 'inventory', 'equipped')).toEqual(['1', '1', '0']);
    expect(rowValues(list, 'inventory', 'itemmodifiers')).toEqual(['AC: 11', 'AC: 0']);
    expect(new Set(list.map((item) => item.id)).size).toBe(list.length);
  });

  it('handles a bare character', () => {
    const file = characterToRoll20(
      hero({
        name: '',
        className: '',
        subclass: '',
        multiclass: [],
        spellcastingAbility: null,
        languages: '',
        weaponProficiencies: '',
        armorProficiencies: '',
        inspiration: false,
      }),
      context,
    );
    const list = file.character.attribs;
    expect(file.character.name).toBe('Character');
    expect(attr(list, 'class')?.current).toBe('');
    expect(attr(list, 'base_level')?.current).toBe('3');
    expect(attr(list, 'inspiration')?.current).toBe('0');
    expect(attr(list, 'hp_temp')?.current).toBe('');
    expect(attr(list, 'spellcasting_ability')).toBeUndefined();
    expect(rowValues(list, 'proficiencies', 'name')).toEqual([]);
  });

  it('builds an NPC with every section', () => {
    const list = monsterToRoll20(monster()).character.attribs;
    expect(attr(list, 'npc')?.current).toBe('1');
    expect(attr(list, 'npc_type')?.current).toBe(
      'Large Dragon (chromatic), Chaotic Evil',
    );
    expect(attr(list, 'npc_hpformula')?.current).toBe('2d10');
    expect(attr(list, 'npc_xp')?.current).toBe('450');
    expect(attr(list, 'npc_dex_save')?.current).toBe('+2');
    expect(attr(list, 'npc_skills')?.current).toContain('Perception +4');
    expect(rowValues(list, 'npctrait', 'name')).toEqual(['Keen Smell']);
    expect(rowValues(list, 'npcaction', 'name')).toEqual(['Bite', '', '']);
    expect(rowValues(list, 'npcbonusaction', 'name')).toEqual(['Leap']);
    expect(rowValues(list, 'npcreaction', 'name')).toEqual(['Tail']);
    expect(rowValues(list, 'npcaction-l', 'name')).toEqual(['Wing']);
    expect(attr(list, 'npc_legendary_actions')?.current).toBe('2');
    expect(attr(list, 'npcreactionsflag')?.current).toBe('1');
    expect(attr(list, 'npcbonusactionsflag')?.current).toBe('1');
  });

  it('leaves optional NPC parts out', () => {
    const list = monsterToRoll20(defaultDraft()).character.attribs;
    expect(attr(list, 'npc_name')?.current).toBe('Monster');
    expect(attr(list, 'npc_type')?.current).toBe('Medium');
    expect(attr(list, 'npc_saving_flag')).toBeUndefined();
    expect(attr(list, 'npc_skills_flag')).toBeUndefined();
    expect(attr(list, 'npcreactionsflag')).toBeUndefined();
    expect(attr(list, 'npc_legendary_actions')).toBeUndefined();
  });

  it('exports mythic actions', () => {
    const base = defaultDraft();
    const draft = {
      ...base,
      sections: {
        ...base.sections,
        mythicActions: [{ id: 'm', name: 'Chaotic Rift', text: 'Boom.' }],
      },
    };
    const list = monsterToRoll20(draft).character.attribs;
    expect(attr(list, 'npc_mythic_actions')?.current).toBe('1');
    expect(rowValues(list, 'npcaction-m', 'name')).toEqual(['Chaotic Rift']);
    expect(plainDraft(draft, 'en').sections.mythicActions).toHaveLength(1);
    expect(JSON.stringify(monsterToFoundry(draft))).toContain('Chaotic Rift');
  });
});
