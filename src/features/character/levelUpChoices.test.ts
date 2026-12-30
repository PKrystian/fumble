import { describe, expect, it, vi } from 'vitest';
import type { ClassEntry } from '@/data/compendium/types';
import { loadCreatorData } from '@/features/creator/data';
import { castingProfile } from '@/features/spellbook/casting';
import { generatedItems } from '@/features/spellbook/testCatalog';
import {
  levelUpGains,
  levelUpGroups,
  swapOptions,
  withoutSwapped,
  type LevelUpInput,
  type LevelUpPicks,
} from './levelUpChoices';
import { createCharacter, type Character } from './model';

vi.mock('@/features/compendium/categories', () => ({
  getCategory: (id: string) => ({ id, load: async () => generatedItems(id) }),
}));

const data = await loadCreatorData('en');
const cls = (id: string) =>
  (generatedItems('classes') as ClassEntry[]).find((entry) => entry.id === id)!;
const labels = {
  mastery: 'Mastery',
  order: 'Order',
  proficiencies: 'Tools',
  arcanum: 'Arcanum',
};

function input(
  id: string,
  to: number,
  options: {
    joining?: boolean;
    picks?: LevelUpPicks;
    character?: Partial<Character>;
    swaps?: LevelUpInput['swaps'];
    gained?: string[];
  } = {},
): LevelUpInput {
  const entry = cls(id);
  const profile = (level: number) =>
    level > 0 ? castingProfile(entry, undefined, level, 3, '2024') : null;
  return {
    character: { ...createCharacter('Vex'), ...options.character },
    data,
    cls: entry,
    localClass: entry,
    subclass: undefined,
    from: to - 1,
    to,
    joining: options.joining ?? false,
    before: profile(to - 1),
    after: profile(to),
    picks: options.picks ?? {},
    swaps: options.swaps ?? {},
    gained: options.gained ?? [],
    locale: 'en',
    visible: () => true,
    skillName: (skill) => skill,
    orderName: (order) => order,
  };
}

const summary = (value: LevelUpInput) =>
  levelUpGroups(value).map(({ kind, max }) => [kind, max]);

describe('level up choices', () => {
  it('asks a new Bard for a skill, an instrument, and spells', () => {
    const bard = input('bard', 1, {
      joining: true,
      character: { skillProficiencies: ['stealth'] },
    });
    const groups = levelUpGroups(bard);
    expect(groups.map(({ kind, max }) => [kind, max])).toEqual([
      ['skill', 1],
      ['tool', 1],
      ['cantrip', 2],
      ['spell', 4],
    ]);
    expect(groups[0]!.options).toHaveLength(17);
    expect(groups[1]!.options.map((option) => option.name)).toContain('Lute');
    const lute = groups[1]!.options.find((option) => option.name === 'Lute')!.id;
    const [cantrip] = groups[2]!.spells!;
    const [spell] = groups[3]!.spells!;
    const gains = levelUpGains(
      {
        ...bard,
        character: { ...bard.character, spellcastingAbility: 'int' },
        picks: {
          skill: ['arcana', 'unknown'],
          tool: [lute],
          cantrip: [cantrip!.id],
          spell: [spell!.id],
        },
      },
      groups,
      'Bard 1',
      labels,
    );
    expect(gains.skills).toEqual(['arcana']);
    expect(gains.features).toMatchObject([
      { name: 'Tools', source: 'Bard 1', grants: { tools: ['Lute'] } },
    ]);
    expect(gains.spells).toMatchObject([
      { spellId: cantrip!.id, prepared: true, source: 'Bard', ability: 'cha' },
      { spellId: spell!.id, prepared: true, source: 'Bard', ability: 'cha' },
    ]);
  });

  it('asks for masteries, strikes, expertise, orders, and class skills', () => {
    expect(summary(input('fighter', 1, { joining: true }))).toEqual([['mastery', 3]]);
    const fighter = input('fighter', 4, {
      character: {
        features: [
          {
            id: 'm',
            name: 'Mastery',
            source: '',
            notes: '',
            grants: { masteries: ['longsword'] },
          },
        ],
      },
      picks: { mastery: ['greatsword'] },
    });
    const mastery = levelUpGroups(fighter);
    expect(mastery).toMatchObject([{ kind: 'mastery', max: 1 }]);
    expect(mastery[0]!.options.map((option) => option.id)).not.toContain('longsword');
    expect(levelUpGains(fighter, mastery, 'Fighter 4', labels).features).toMatchObject([
      { name: 'Mastery: Greatsword', grants: { masteries: ['greatsword'] } },
    ]);

    const cleric = input('cleric', 1, { picks: { order: ['protector'] } });
    const order = levelUpGroups(cleric);
    expect(order[0]).toMatchObject({ kind: 'order', max: 1 });
    expect(levelUpGains(cleric, order, 'Cleric 1', labels).features[0]!.name).toBe(
      'Order: protector',
    );
    const strike = input('cleric', 7, { picks: { strike: ['divine-strike'] } });
    const strikes = levelUpGroups(strike);
    expect(strikes[0]).toMatchObject({ kind: 'strike', max: 1 });
    expect(levelUpGains(strike, strikes, 'Cleric 7', labels).features[0]).toMatchObject({
      name: 'Divine Strike',
    });

    const rogue = input('rogue', 1, {
      joining: true,
      character: { skillProficiencies: ['perception'], skillExpertise: ['stealth'] },
      picks: { skill: ['acrobatics'], expertise: ['acrobatics'] },
    });
    const expertise = levelUpGroups(rogue).find((group) => group.kind === 'expertise')!;
    expect(expertise.options.map((option) => option.id)).toEqual([
      'acrobatics',
      'perception',
    ]);
    expect(levelUpGains(rogue, [expertise], 'Rogue 1', labels).expertise).toEqual([
      'acrobatics',
    ]);
    expect(summary(input('barbarian', 3))).toEqual([['skill', 1]]);
  });

  it('adds the cantrip of a Thaumaturge or Magician', () => {
    const cantrips = (id: string, order?: string) =>
      levelUpGroups(
        input(id, 1, { joining: true, picks: order ? { order: [order] } : {} }),
      ).find((group) => group.kind === 'cantrip')!.max;
    expect(cantrips('cleric')).toBe(3);
    expect(cantrips('cleric', 'thaumaturge')).toBe(4);
    expect(cantrips('cleric', 'protector')).toBe(3);
    expect(cantrips('druid', 'magician')).toBe(3);
  });

  it('asks for invocations, metamagic, and the Mystic Arcanum', () => {
    const warlock = input('warlock', 2, {
      character: {
        features: [
          {
            id: 'i',
            name: 'Armor of Shadows',
            source: '',
            notes: '',
            optionalFeatureId: 'armor-of-shadows',
          },
        ],
      },
    });
    const invocation = levelUpGroups(warlock).find(
      (group) => group.kind === 'invocation',
    )!;
    expect(invocation.max).toBe(2);
    expect(invocation.options.map((option) => option.id)).not.toContain(
      'armor-of-shadows',
    );
    const id = invocation.options[0]!.id;
    expect(
      levelUpGains({ ...warlock, picks: { invocation: [id] } }, [invocation], 'x', labels)
        .features,
    ).toMatchObject([{ optionalFeatureId: id }]);
    expect(summary(input('sorcerer', 2))).toContainEqual(['metamagic', 2]);

    const arcanum = input('warlock', 11, { character: { spellcastingAbility: 'int' } });
    const group = levelUpGroups(arcanum).find((item) => item.kind === 'arcanum')!;
    expect(group).toMatchObject({ max: 1, arcanum: 6 });
    expect(group.spells!.every((spell) => spell.level === 6)).toBe(true);
    const pick = { ...arcanum, picks: { arcanum: [group.spells![0]!.id] } };
    expect(levelUpGains(pick, [group], 'x', labels).spells).toMatchObject([
      { source: 'Arcanum', extra: true, ability: 'cha' },
    ]);
    const own = { ...pick, character: { ...pick.character, spellcastingAbility: null } };
    expect(levelUpGains(own, [group], 'x', labels).spells[0]).not.toHaveProperty(
      'ability',
    );
  });

  it('adds Wizard spells to the book and prepares only the new limit', () => {
    const wizard = input('wizard', 1);
    const spells = levelUpGroups(wizard).find((group) => group.kind === 'spell')!;
    expect(spells.max).toBe(6);
    const picks = { spell: spells.spells!.slice(0, 6).map((spell) => spell.id) };
    const gains = levelUpGains({ ...wizard, picks }, [spells], 'Wizard 1', labels);
    expect(gains.spells.filter((spell) => spell.prepared)).toHaveLength(4);
    expect(summary(input('wizard', 1, { character: { spellbookId: 'book' } }))).toEqual(
      [],
    );
    expect(
      summary(
        input('wizard', 2, {
          character: { skillProficiencies: ['arcana'] },
        }),
      ),
    ).toEqual([
      ['expertise', 1],
      ['spell', 2],
    ]);
  });

  it('leaves 2014 classes and levels without choices alone', () => {
    expect(levelUpGroups(input('bard-phb', 1))).toEqual([]);
    const fighter = input('fighter', 5);
    expect(levelUpGroups(fighter)).toEqual([]);
    expect(levelUpGains(fighter, [], 'Fighter 5', labels)).toEqual({
      features: [],
      skills: [],
      expertise: [],
      spells: [],
    });
  });

  it('gives a specialist Wizard school spells and never asks for granted spells', () => {
    const wizard = cls('wizard');
    const evoker = wizard.subclasses!.find((entry) => entry.name === 'Evoker')!;
    const specialist = (from: number, picks: LevelUpPicks = {}) => {
      const base = input('wizard', from, { picks });
      const profile = (level: number) => castingProfile(wizard, evoker, level, 3, '2024');
      return {
        ...base,
        subclass: evoker,
        before: profile(from - 1),
        after: profile(from),
      };
    };
    const groups = levelUpGroups(specialist(3));
    const school = groups.find((group) => group.kind === 'school')!;
    expect(school.max).toBe(2);
    expect(school.spells!.every((spell) => spell.school === 'Evocation')).toBe(true);
    const [first] = school.spells!;
    const taken = levelUpGroups(specialist(3, { school: [first!.id] }));
    expect(
      taken.find((group) => group.kind === 'spell')!.spells!.map((spell) => spell.id),
    ).not.toContain(first!.id);
    const gains = levelUpGains(
      specialist(3, { school: [first!.id] }),
      groups,
      'Wizard 3',
      labels,
    );
    expect(gains.spells).toMatchObject([{ spellId: first!.id, prepared: false }]);
    expect(levelUpGroups(specialist(4)).some((group) => group.kind === 'school')).toBe(
      false,
    );

    const paladin = cls('paladin');
    const vengeance = paladin.subclasses!.find(
      (entry) => entry.name === 'Oath of Vengeance',
    )!;
    const profile = (level: number) =>
      castingProfile(paladin, vengeance, level, 3, '2024');
    const oath = levelUpGroups({
      ...input('paladin', 5),
      subclass: vengeance,
      before: profile(4),
      after: profile(5),
    }).find((group) => group.kind === 'spell')!;
    const ids = oath.spells!.map((spell) => spell.name);
    for (const name of ["Hunter's Mark", 'Bane', 'Divine Smite', 'Find Steed'])
      expect(ids).not.toContain(name);
    expect(ids).toContain('Bless');
  });

  it('offers a repeatable invocation again and numbers the next copy', () => {
    const owned = {
      id: 'i',
      name: 'Agonizing Blast',
      source: '',
      notes: '',
      optionalFeatureId: 'agonizing-blast',
    };
    const warlock = input('warlock', 5, {
      character: { features: [owned] },
      picks: { invocation: ['agonizing-blast#2'] },
    });
    const group = levelUpGroups(warlock).find((item) => item.kind === 'invocation')!;
    const named = group.options.filter(({ id }) => id.startsWith('agonizing-blast'));
    expect(named).toMatchObject([
      { id: 'agonizing-blast#2', name: 'Agonizing Blast (2)' },
      { id: 'agonizing-blast#3', name: 'Agonizing Blast (3)' },
    ]);
    expect(group.options.every((option) => option.entries!.length > 0)).toBe(true);
    expect(levelUpGains(warlock, [group], 'x', labels).features).toMatchObject([
      { name: 'Agonizing Blast', optionalFeatureId: 'agonizing-blast' },
    ]);
  });

  it('lists only weapons in the mastery choice', () => {
    const [mastery] = levelUpGroups(input('fighter', 1, { joining: true }));
    const ids = mastery!.options.map((option) => option.id);
    expect(ids).toContain('quarterstaff');
    expect(ids).toContain('longsword');
    for (const id of ids) expect(id).not.toMatch(/psychic|staff-|wooden|orb|wand/);
  });
});

describe('level up replacements', () => {
  const option = (id: string, name = id): Character['features'][number] => ({
    id: `f-${id}`,
    name,
    source: '',
    notes: '',
    optionalFeatureId: id,
  });
  const spell = (
    id: string,
    level: number,
    patch: Partial<Character['spells'][number]> = {},
  ): Character['spells'][number] => ({
    id: `s-${id}`,
    spellId: id,
    name: id,
    level,
    prepared: true,
    ...patch,
  });
  const warlock = input('warlock', 6, {
    character: {
      features: [
        option('pact-of-the-blade'),
        option('thirsting-blade'),
        option('armor-of-shadows', 'Armor of Shadows'),
        { id: 'plain', name: 'Pact Magic', source: '', notes: '' },
      ],
      spells: [
        spell('eldritch-blast', 0),
        spell('hex', 1),
        spell('charm-person', 1, { auto: true }),
        spell('mage-armor', 1, { extra: true, source: 'Armor of Shadows' }),
        spell('cure-wounds', 1),
        { id: 'own', name: 'Own', level: 1, prepared: true },
      ],
    },
  });
  const ids = (options: ReturnType<typeof swapOptions>) =>
    Object.fromEntries(
      Object.entries(options).map(([kind, list]) => [kind, list.map((item) => item.id)]),
    );

  it('lists what a class can give up', () => {
    expect(ids(swapOptions(warlock))).toEqual({
      cantrip: ['eldritch-blast'],
      spell: ['hex'],
      invocation: ['armor-of-shadows', 'thirsting-blade'],
    });
    expect(
      ids(
        swapOptions({
          ...warlock,
          character: { ...warlock.character, spellbookId: 'book' },
        }),
      ),
    ).toEqual({ invocation: ['armor-of-shadows', 'thirsting-blade'] });
    const cleric = input('cleric', 3, {
      character: { spells: [spell('light', 0), spell('bless', 1)] },
    });
    expect(ids(swapOptions(cleric))).toEqual({ cantrip: ['light'] });
    const wizard = input('wizard', 3, { character: { spells: [spell('light', 0)] } });
    expect(swapOptions(wizard)).toEqual({});
    const sorcerer = input('sorcerer', 4, {
      character: { features: [option('quickened-spell')] },
    });
    expect(ids(swapOptions(sorcerer))).toEqual({ metamagic: ['quickened-spell'] });
    expect(swapOptions(input('warlock', 1))).toEqual({});
    expect(swapOptions(input('warlock-phb', 6))).toEqual({});
  });

  it('gives one more pick for each replacement and hides the old one', () => {
    const swaps = {
      cantrip: 'eldritch-blast',
      spell: 'hex',
      invocation: 'armor-of-shadows',
    };
    const swapped = { ...warlock, swaps };
    const max = (value: LevelUpInput) =>
      new Map(levelUpGroups(value).map((g) => [g.kind, g]));
    const before = max(warlock);
    const after = max(swapped);
    expect(after.get('cantrip')!.max).toBe((before.get('cantrip')?.max ?? 0) + 1);
    expect(after.get('spell')!.max).toBe(before.get('spell')!.max + 1);
    expect(after.get('invocation')!.max).toBe((before.get('invocation')?.max ?? 0) + 1);
    expect(after.get('spell')!.spells!.map((item) => item.id)).not.toContain('hex');
    expect(after.get('invocation')!.options.map((item) => item.id)).not.toContain(
      'armor-of-shadows',
    );
  });

  it('removes only what was replaced', () => {
    const left = withoutSwapped(warlock.character, {
      spell: 'hex',
      invocation: 'armor-of-shadows',
    });
    expect(left.spells.map((item) => item.name)).toEqual([
      'eldritch-blast',
      'charm-person',
      'cure-wounds',
      'Own',
    ]);
    expect(left.features.map((item) => item.name)).toEqual([
      'pact-of-the-blade',
      'thirsting-blade',
      'Pact Magic',
    ]);
    expect(withoutSwapped(warlock.character, {})).toBe(warlock.character);
    expect(withoutSwapped(warlock.character, { metamagic: 'none' })).toBe(
      warlock.character,
    );
  });
});
