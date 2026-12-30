import { describe, expect, it } from 'vitest';
import {
  hasLairVariant,
  isMonsterCombat,
  lairCombatant,
  monsterCombat,
  monsterCombatant,
  monsterInitiativeBonus,
  monsterInitiativeMode,
  monsterSaves,
  sizeSpaces,
  withMonsterCombat,
} from './monsterCombatant';

describe('initiative from a stat block', () => {
  it('uses the published initiative score and average hit points', () => {
    expect(
      monsterCombatant({
        name: 'Wight',
        initiative: '+4 (14)',
        dex: 14,
        hp: '82 (11d8 + 33)',
        ac: '14',
      }),
    ).toEqual({
      name: 'Wight',
      initiative: 14,
      ac: 14,
      hpCurrent: 82,
      hpMax: 82,
      conditions: '',
      isPlayer: false,
      initiativeBonus: 4,
      initiativeMode: 'normal',
      saves: { dex: 2 },
    });
  });

  it('detects advantage on initiative and raises the fixed score by 5', () => {
    const row = monsterCombatant({
      name: 'Decaton',
      initiative: '+1 (11)',
      dex: 12,
      hp: '93',
      ac: '15',
      traits: [
        { name: 'Table', entries: [{ type: 'table' } as never] },
        {
          name: 'Combat Ready',
          entries: ['The decaton has advantage on initiative rolls.'],
        },
      ],
    });
    expect(row).toMatchObject({
      initiative: 16,
      initiativeBonus: 1,
      initiativeMode: 'advantage',
    });
    expect(
      monsterInitiativeMode([
        {
          name: 'Ambush',
          entries: [
            'If the shade is near a mirror, it has advantage on its initiative roll.',
            'Jeśli klosz jest blisko powierzchni, np. lustra, ma przewagę w rzucie na inicjatywę.',
            'Maggie and allies within 30 feet of her have advantage on initiative rolls.',
          ],
        },
      ]),
    ).toBe('normal');
    expect(
      monsterInitiativeMode([
        { name: 'Gotowość', entries: ['Dekaton ma przewagę na rzuty inicjatywy.'] },
      ]),
    ).toBe('advantage');
    expect(monsterInitiativeMode(undefined)).toBe('normal');
    expect(monsterInitiativeMode([{ name: 'Broken' } as never])).toBe('normal');
  });

  it('reads the initiative modifier, falls back to Dexterity, and drops absurd values', () => {
    expect(monsterInitiativeBonus('-2 (8)', 10)).toBe(-2);
    expect(monsterInitiativeBonus('', 15)).toBe(2);
    expect(monsterInitiativeBonus(undefined, undefined)).toBeNull();
    expect(monsterInitiativeBonus('+500', 10)).toBeNull();
    expect(
      monsterCombatant({
        name: 'Blob',
        initiative: '',
        dex: undefined as never,
        hp: '',
        ac: '',
      }),
    ).toMatchObject({ initiative: null, initiativeBonus: null });
  });

  it('uses the initiative modifier, falling back to Dexterity, and handles special armor or hit points', () => {
    const entry = { name: 'Creature', initiative: '', dex: 7, hp: 'Special', ac: '-' };
    expect(monsterCombatant(entry)).toMatchObject({
      initiative: 8,
      hpMax: null,
      ac: null,
    });
    expect(monsterCombatant({ ...entry, initiative: '+5' }).initiative).toBe(15);
    expect(
      monsterCombatant({ ...entry, hp: '20 (Air) or 30 (Land)', ac: '11 + spell level' }),
    ).toMatchObject({ hpMax: null, ac: null });
  });

  it('reads saving throws in English and Polish with ability fallbacks', () => {
    const scores = { str: 18, dex: 12, con: 15, int: 8, wis: 10, cha: 7 };
    expect(monsterSaves('Str +7, Wis +3, Luck +9, Cha', scores)).toEqual({
      str: 7,
      dex: 1,
      con: 2,
      int: -1,
      wis: 3,
      cha: -2,
    });
    expect(monsterSaves('Sił +2, Zrc -1, Kon +5, Mdr +4, Zręczność +60', {})).toEqual({
      str: 2,
      dex: -1,
      con: 5,
      wis: 4,
    });
    expect(monsterSaves(undefined, { str: Number.NaN, dex: 200 })).toEqual({});
  });

  it('reads legendary actions, Legendary Resistance and lair actions', () => {
    const dragon = monsterCombat({
      saves: 'Dex +6',
      _englishSaves: 'Dex +6, Wis +7',
      wis: 10,
      legendaryActions: [{ name: 'Bite', entries: [] }],
      legendaryIntro: 'Legendary Action Uses: 3 (4 in Lair). Immediately after...',
      traits: [
        { name: 'Amphibious', entries: [] },
        { name: 'Legendary Resistance (3/Day, or 4/Day in Lair)', entries: [] },
      ],
      lairActions: [],
    });
    expect(dragon).toEqual({
      saves: { dex: 6, wis: 7 },
      legendary: 3,
      legendaryLair: 4,
      resistance: 3,
      resistanceLair: 4,
      lairActions: false,
    });
    expect(hasLairVariant(dragon)).toBe(true);
    const old = monsterCombat({
      legendaryActions: [{ name: 'Tail', entries: [] }],
      legendaryIntro: 'The dragon can take legendary actions.',
      traits: [{ name: 'Legendarna Odporność (2/Dzień)', entries: [] }],
      lairActions: ['On initiative count 20...'],
    });
    expect(old).toMatchObject({
      legendary: 3,
      legendaryLair: 3,
      resistance: 2,
      resistanceLair: 2,
      lairActions: true,
    });
    expect(hasLairVariant(old)).toBe(true);
    const strike = [{ name: 'Strike', entries: [] }];
    expect(
      [
        'Adam can take 2 legendary actions, choosing from the options below.',
        'It can take two legendary actions.',
        'Potwór może wykonać 1 akcję legendarną.',
      ].map(
        (legendaryIntro) =>
          monsterCombat({ legendaryActions: strike, legendaryIntro }).legendary,
      ),
    ).toEqual([2, 2, 1]);
    const plain = monsterCombat({ legendaryIntro: 'Uses: 5', traits: [{} as never] });
    expect(plain).toMatchObject({ legendary: 0, resistance: 0, lairActions: false });
    expect(hasLairVariant(plain)).toBe(false);
    expect(
      monsterCombat({
        legendaryActions: [{ name: 'Strike', entries: [] }],
        legendaryIntro: 'Uses: 99',
      }),
    ).toMatchObject({ legendary: 20, legendaryLair: 20 });
    expect(
      monsterCombat({ legendaryActions: [{ name: 'Strike', entries: [] }] }).legendary,
    ).toBe(3);
  });

  it('adds combat data, lair entries and validates stored combat data', () => {
    const row = {
      name: 'Goblin',
      initiative: 12,
      ac: 15,
      hpCurrent: 7,
      hpMax: 7,
      conditions: '',
      isPlayer: false,
    };
    const combat = {
      saves: { dex: 2 },
      legendary: 3,
      legendaryLair: 4,
      resistance: 0,
      resistanceLair: 1,
      lairActions: true,
    };
    expect(withMonsterCombat(row, undefined, true)).toBe(row);
    expect(withMonsterCombat(row, combat, false)).toMatchObject({
      saves: { dex: 2 },
      legendary: { max: 3, used: 0 },
    });
    expect(withMonsterCombat(row, combat, false)).not.toHaveProperty('resistance');
    expect(withMonsterCombat(row, { ...combat, saves: {} }, true)).toMatchObject({
      legendary: { max: 4, used: 0 },
      resistance: { max: 1, used: 0 },
    });
    expect(withMonsterCombat(row, { ...combat, saves: {} }, true)).not.toHaveProperty(
      'saves',
    );
    expect(lairCombatant('Lair actions: Lich')).toEqual({
      name: 'Lair actions: Lich',
      initiative: 20,
      ac: null,
      hpCurrent: null,
      hpMax: null,
      conditions: '',
      isPlayer: false,
      lair: true,
      hidden: true,
    });
    expect(lairCombatant('Lair actions: Lich', 'lich')).toMatchObject({ lairOf: 'lich' });
    expect(isMonsterCombat(combat)).toBe(true);
    expect(isMonsterCombat(null)).toBe(false);
    expect(isMonsterCombat([])).toBe(false);
    expect(isMonsterCombat({ ...combat, saves: [] })).toBe(false);
    expect(isMonsterCombat({ ...combat, saves: null })).toBe(false);
    expect(isMonsterCombat({ ...combat, saves: { luck: 1 } })).toBe(false);
    expect(isMonsterCombat({ ...combat, saves: { dex: 99 } })).toBe(false);
    expect(isMonsterCombat({ ...combat, legendary: 21 })).toBe(false);
    expect(isMonsterCombat({ ...combat, resistance: -1 })).toBe(false);
    expect(isMonsterCombat({ ...combat, lairActions: 'yes' })).toBe(false);
  });

  it('reads how many squares a creature takes in both languages', () => {
    expect(
      [
        'Tiny',
        'Medium',
        'Large',
        'Du\u017cy',
        'Huge',
        'Wielki',
        'Gargantuan',
        undefined,
      ].map(sizeSpaces),
    ).toEqual([1, 1, 2, 2, 3, 3, 4, 1]);
    expect(monsterCombatant({ name: 'Ogre', size: 'Large' } as never)).toMatchObject({
      size: 2,
    });
  });

  it('reads advantage and disadvantage listed with the initiative', () => {
    const row = (initiative: string) =>
      monsterCombatant({ name: 'Modron', initiative, dex: 12, hp: '10', ac: '15' });
    expect(row('+1 (16), Advantage')).toMatchObject({
      initiative: 16,
      initiativeBonus: 1,
      initiativeMode: 'advantage',
    });
    expect(row('+1 (6), utrudnienie')).toMatchObject({
      initiative: 6,
      initiativeMode: 'disadvantage',
    });
  });

  it('counts legendary spellcasting', () => {
    expect(
      monsterCombat({
        spellcasting: [{ name: 'Lesser Magic', entries: [], displayAs: 'legendary' }],
      }).legendary,
    ).toBe(3);
  });
});
