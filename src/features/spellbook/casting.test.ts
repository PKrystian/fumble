import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClassEntry, SpellEntry } from '@/data/compendium/types';
import { blankForm, formData, type ClassForm } from '@/features/homebrew/forms';
import {
  casterAbility,
  castingProfile,
  editionSpells,
  englishName,
  findBookSubclass,
  grantedSpells,
  isMulticlassOption,
  isSpellcastingClass,
  onSpellList,
  proficiencyBonus,
  spellcastingSubclasses,
  spellForEdition,
  subclassValue,
  type CastingProfile,
} from './casting';

const read = <T>(name: string) =>
  (
    JSON.parse(readFileSync(join(process.cwd(), 'src/data/generated', name), 'utf8')) as {
      items: T[];
    }
  ).items;
const classes = read<ClassEntry>('classes.json');
const spells = read<SpellEntry>('spells.json');
const cls = (id: string) => classes.find((item) => item.id === id)!;
const sub = (classId: string, name: string, source: string) =>
  cls(classId).subclasses.find((item) => item.name === name && item.source === source);

const homebrewClass = (changes: Partial<ClassForm>) =>
  ({
    ...formData(
      {
        ...(blankForm('class') as ClassForm),
        name: { en: 'Emberwright' },
        primaryAbilities: ['wis'],
        savingThrows: ['wis', 'con'],
        ...changes,
      },
      'en',
      'en',
    ),
    id: 'hb-emberwright',
    source: 'Homebrew',
  }) as unknown as ClassEntry;

describe('spellcasting profiles', () => {
  it('casts with homebrew classes in any edition', () => {
    const half = homebrewClass({
      casting: 'half',
      castingAbility: 'wis',
      spellList: 'Ranger',
    });
    expect(casterAbility(half)).toBe('wis');
    expect(casterAbility(cls('wizard'))).toBe('int');
    expect(casterAbility(homebrewClass({}))).toBeUndefined();
    expect(
      casterAbility({ ...half, spellcastingAbility: 'luck' } as unknown as ClassEntry),
    ).toBeUndefined();
    expect(isSpellcastingClass(half, '2014')).toBe(true);
    expect(isSpellcastingClass(half, '2024')).toBe(true);
    expect(isMulticlassOption(half, '2014')).toBe(true);
    expect(castingProfile(half, undefined, 5, 3, '2024')).toMatchObject({
      ability: 'wis',
      saveDc: 14,
      limit: 6,
      cantrips: 0,
      slots: [4, 2, 0, 0, 0, 0, 0, 0, 0],
      maxSpellLevel: 2,
      listClass: 'Ranger',
      pact: null,
    });
    const pact = homebrewClass({ casting: 'pact', castingAbility: 'cha', cantrips: 2 });
    expect(castingProfile(pact, undefined, 11, 0, '2024')).toMatchObject({
      cantrips: 4,
      limit: 11,
      pact: { count: 3, level: 5, magic: false },
      listClass: 'Wizard',
    });
    expect(castingProfile(homebrewClass({}), undefined, 5, 3, '2024')).toBeNull();
  });

  it('computes proficiency, save DC and attack bonus', () => {
    expect([1, 4, 5, 9, 13, 17, 20].map(proficiencyBonus)).toEqual([2, 2, 3, 4, 5, 6, 6]);
    const profile = castingProfile(cls('wizard'), undefined, 5, 4, '2024')!;
    expect(profile).toMatchObject({
      ability: 'int',
      proficiencyBonus: 3,
      saveDc: 15,
      attackBonus: 7,
      cantrips: 4,
      kind: 'prepared',
      limit: 9,
      spellbookSize: 14,
      maxSpellLevel: 3,
      listClass: 'Wizard',
      pact: null,
    });
    expect(profile.slots).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
  });

  it('uses the 2014 preparation formulas and known spell columns', () => {
    expect(castingProfile(cls('wizard-phb'), undefined, 3, 3, '2014')).toMatchObject({
      kind: 'prepared',
      limit: 6,
      cantrips: 3,
      spellbookSize: 10,
    });
    expect(castingProfile(cls('paladin-phb'), undefined, 5, 2, '2014')).toMatchObject({
      limit: 4,
      cantrips: 0,
      maxSpellLevel: 2,
    });
    expect(castingProfile(cls('paladin-phb'), undefined, 1, 3, '2014')).toMatchObject({
      limit: 0,
      maxSpellLevel: 0,
    });
    expect(castingProfile(cls('cleric-phb'), undefined, 1, -3, '2014')!.limit).toBe(1);
    expect(castingProfile(cls('bard-phb'), undefined, 4, 3, '2014')).toMatchObject({
      kind: 'known',
      limit: 7,
      cantrips: 3,
    });
  });

  it('tracks pact magic and Mystic Arcanum levels', () => {
    expect(castingProfile(cls('warlock'), undefined, 5, 3, '2024')).toMatchObject({
      pact: { count: 2, level: 3 },
      maxSpellLevel: 3,
      slots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(castingProfile(cls('warlock'), undefined, 11, 3, '2024')!.maxSpellLevel).toBe(
      6,
    );
    expect(
      castingProfile(cls('warlock-phb'), undefined, 20, 5, '2014')!.maxSpellLevel,
    ).toBe(9);
  });

  it('supports third casters only with their spellcasting subclass', () => {
    const knight = sub('fighter', 'Eldritch Knight', 'XPHB');
    const trickster = sub('rogue-phb', 'Arcane Trickster', 'PHB');
    expect(castingProfile(cls('fighter'), undefined, 3, 3, '2024')).toBeNull();
    expect(castingProfile(cls('fighter'), knight, 10, 3, '2024')).toMatchObject({
      kind: 'prepared',
      cantrips: 3,
      limit: 7,
      maxSpellLevel: 2,
      listClass: 'Wizard',
    });
    expect(castingProfile(cls('rogue-phb'), trickster, 3, 3, '2014')).toMatchObject({
      kind: 'known',
      cantrips: 2,
      limit: 3,
      slots: [2, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(castingProfile(cls('rogue-phb'), trickster, 2, 3, '2014')).toMatchObject({
      cantrips: 0,
      limit: 0,
      maxSpellLevel: 0,
    });
    expect(castingProfile(cls('barbarian'), undefined, 5, 3, '2024')).toBeNull();
  });

  it('lists supported classes and subclasses per edition', () => {
    const ids = (edition: '2014' | '2024') =>
      classes.filter((item) => isSpellcastingClass(item, edition)).map((item) => item.id);
    expect(ids('2024')).toContain('artificer');
    expect(ids('2024')).not.toContain('wizard-phb');
    expect(ids('2014')).toContain('wizard-phb');
    expect(ids('2014')).not.toContain('spellcaster-sidekick');
    const witch = { ...cls('wizard'), id: 'witch', name: 'Witch', _fumble: true };
    expect(isSpellcastingClass(witch, '2014')).toBe(true);
    expect(isSpellcastingClass(witch, '2024')).toBe(true);
    expect(new Set(spellcastingSubclasses(cls('fighter')).map(englishName))).toEqual(
      new Set(['Eldritch Knight']),
    );
    expect(spellcastingSubclasses(cls('wizard')).length).toBeGreaterThan(1);
    const evoker = sub('wizard', 'Evoker', 'XPHB')!;
    expect(findBookSubclass(cls('wizard'), subclassValue(evoker))).toBe(evoker);
    expect(findBookSubclass(undefined, 'x')).toBeUndefined();
    const localized = {
      ...cls('wizard'),
      subclasses: cls('wizard').subclasses.map((entry) => ({
        ...entry,
        name: `PL ${entry.name}`,
      })),
    };
    expect(findBookSubclass(cls('wizard'), 'PL Evoker|XPHB', localized)).toBe(evoker);
    expect(findBookSubclass(cls('wizard'), 'Nope|XPHB', localized)).toBeUndefined();
  });
});

describe('spell lists', () => {
  const byId = (id: string) => spells.find((spell) => spell.id === id)!;

  it('resolves printings for the edition of the book', () => {
    expect(spellForEdition(byId('fireball'), spells, '2014').id).toBe('fireball-phb');
    expect(spellForEdition(byId('fireball-phb'), spells, '2024').id).toBe('fireball');
    expect(spellForEdition(byId('fireball'), spells, '2024').id).toBe('fireball');
    const missing = {
      ...byId('fireball'),
      otherVersions: [{ id: 'gone', source: 'PHB' }],
    };
    expect(spellForEdition(missing, spells, '2014')).toBe(missing);
    const legacy = editionSpells(spells, '2014').map((spell) => spell.id);
    expect(legacy).toContain('fireball-phb');
    expect(legacy).not.toContain('fireball');
    const modern = editionSpells(spells, '2024').map((spell) => spell.id);
    expect(modern).toContain('fireball');
    expect(modern).toContain('absorb-elements');
  });

  it('matches class and subclass spell lists', () => {
    const lists = (
      listClass: string,
      changes: Partial<Pick<CastingProfile, 'spellList' | 'secretLists'>> = {},
    ) => ({ listClass, spellList: null, secretLists: [], ...changes });
    const own = lists('Witch', { spellList: ['fireball'] });
    expect(onSpellList(byId('fireball'), lists('Wizard'), 'Wizard', undefined)).toBe(
      true,
    );
    expect(onSpellList(byId('fireball'), lists('Cleric'), 'Cleric', undefined)).toBe(
      false,
    );
    expect(onSpellList(byId('fireball'), own, 'Witch', undefined)).toBe(true);
    expect(onSpellList(byId('fireball-phb'), own, 'Witch', undefined)).toBe(true);
    expect(onSpellList(byId('light'), own, 'Witch', undefined)).toBe(false);
    const bare: SpellEntry = { ...byId('fireball') };
    delete bare.classes;
    delete bare.subclasses;
    expect(onSpellList(bare, lists('Wizard'), 'Wizard', 'Evoker')).toBe(false);
  });

  it('widens the list only for subclasses that add spells to choose from', () => {
    const subclassList = (id: string, className: string, subclass: string) =>
      onSpellList(
        byId(id),
        { listClass: className, spellList: null, secretLists: [] },
        className,
        subclass,
      );
    expect(subclassList('fireball', 'Cleric', 'Light Domain')).toBe(false);
    expect(subclassList('fireball', 'Cleric', 'Zeal Domain')).toBe(false);
    expect(subclassList('fireball-phb', 'Warlock', 'The Fiend')).toBe(true);
    expect(subclassList('cure-wounds', 'Sorcerer', 'Divine Soul')).toBe(true);
    expect(subclassList('cure-wounds', 'Sorcerer', 'Draconic Sorcery')).toBe(false);
  });

  it('opens other lists to a bard with Magical Secrets', () => {
    const bard = (level: number, edition: '2014' | '2024') =>
      castingProfile(cls('bard'), undefined, level, 3, edition)!;
    const has = (id: string, level: number, edition: '2014' | '2024' = '2024') =>
      onSpellList(byId(id), bard(level, edition), 'Bard', undefined);
    expect(has('fireball', 9)).toBe(false);
    expect(has('fireball', 10)).toBe(true);
    expect(has('fire-bolt', 10)).toBe(false);
    expect(has('find-steed', 10)).toBe(false);
    expect(has('find-steed-phb', 10, '2014')).toBe(true);
  });

  it('grants class and subclass spells for the edition', () => {
    const life = sub('cleric', 'Life Domain', 'XPHB');
    const granted = grantedSpells(
      cls('cleric'),
      life,
      { level: 3, edition: '2024' },
      spells,
    );
    expect(granted.map(({ spell }) => spell.id)).toEqual(
      expect.arrayContaining(['bless', 'cure-wounds', 'aid', 'lesser-restoration']),
    );
    expect(granted.every(({ origin }) => origin === 'subclass')).toBe(true);
    const legacy = grantedSpells(
      cls('cleric-phb'),
      sub('cleric-phb', 'Life Domain', 'PHB'),
      { level: 1, edition: '2014' },
      spells,
    );
    expect(legacy.map(({ spell }) => spell.id)).toEqual(['bless-phb', 'cure-wounds-phb']);
    const ranger = grantedSpells(
      cls('ranger'),
      undefined,
      { level: 1, edition: '2024' },
      spells,
    );
    expect(ranger).toEqual([
      expect.objectContaining({
        origin: 'class',
        spell: expect.objectContaining({ id: 'hunter-s-mark' }),
      }),
    ]);
    expect(
      grantedSpells(
        cls('warlock-phb'),
        sub('warlock-phb', 'The Fiend', 'PHB'),
        { level: 5, edition: '2014' },
        spells,
      ),
    ).toEqual([]);
    const witch = (
      JSON.parse(
        readFileSync(
          join(process.cwd(), 'src/data/fumble-homebrew/classes.json'),
          'utf8',
        ),
      ) as { items: ClassEntry[] }
    ).items.find((item) => item.id === 'witch')!;
    const claw = witch.subclasses.find((item) => item.name === 'Coven of the Claw');
    const witchSpells = grantedSpells(witch, claw, { level: 5, edition: '2024' }, spells);
    expect(witchSpells.map(({ spell }) => spell.id)).toContain('animal-friendship');
    expect(witchSpells.map(({ spell }) => spell.id)).not.toContain('bane');
    expect(witchSpells.every(({ origin }) => origin === 'subclass')).toBe(true);
    const land = sub('druid', 'Circle of the Land', 'XPHB');
    expect(
      grantedSpells(cls('druid'), land, { level: 3, edition: '2024' }, spells).map(
        ({ spell, origin }) => [spell.id, origin],
      ),
    ).toEqual([['speak-with-animals', 'class']]);
    expect(
      grantedSpells(cls('wizard'), undefined, { level: 5, edition: '2024' }, []),
    ).toEqual([]);
  });
});

describe('edge cases of class data', () => {
  const synthetic = (features: ClassEntry['features'], name = 'Wizard'): ClassEntry => ({
    ...cls('wizard'),
    name,
    table: { headers: ['Level', '1st', 'Cantrips'], rows: [['1', '2']] },
    features,
    subclasses: [],
  });

  it('treats missing table cells and rows as zero', () => {
    expect(castingProfile(synthetic([]), undefined, 1, 0, '2024')).toMatchObject({
      cantrips: 0,
      slots: [2, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(castingProfile(synthetic([]), undefined, 2, 0, '2024')!.maxSpellLevel).toBe(0);
  });

  it('keeps printings without alternatives and picks the newest alternative', () => {
    const homebrew: SpellEntry = { ...spells[0]!, id: 'own', source: 'XPHB' };
    delete homebrew.otherVersions;
    expect(spellForEdition(homebrew, spells, '2014')).toBe(homebrew);
    const legacy = spells.find((spell) => spell.id === 'fireball-phb')!;
    const twice = {
      ...spells.find((spell) => spell.id === 'fireball')!,
      otherVersions: [
        { id: 'fireball-phb', source: 'PHB' },
        { id: 'missing-old', source: 'PHB' },
      ],
    };
    expect(spellForEdition(twice, spells, '2014')).toBe(legacy);
  });

  it('skips unknown and duplicate granted spells', () => {
    const always = (spell: string) => ({
      level: 1,
      name: 'Gift',
      entries: [`You always have the {@spell ${spell}|XPHB} spell prepared.`],
    });
    const cls2 = synthetic([always('Bless'), always('Unknown Spell')]);
    const sub2 = { name: 'Oath', source: 'XPHB', features: [always('Bless')] };
    expect(
      grantedSpells(cls2, sub2, { level: 1, edition: '2024' }, spells).map(
        ({ spell, origin }) => [spell.id, origin],
      ),
    ).toEqual([['bless', 'class']]);
  });
});
