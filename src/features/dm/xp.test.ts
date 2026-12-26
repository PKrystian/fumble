import { describe, expect, it } from 'vitest';
import {
  crToXp,
  generateEncounter,
  partyBudget,
  pickRandomMonster,
  rateEncounter,
} from './xp';

describe('encounter math', () => {
  it('maps standard challenge ratings to XP', () => {
    expect(crToXp('1/4')).toBe(50);
    expect(crToXp('5')).toBe(1800);
    expect(crToXp('30')).toBe(155000);
    expect(crToXp('unknown')).toBe(0);
  });

  it('combines mixed-level party members using the 2024 budgets', () => {
    expect(
      partyBudget([
        { level: 5, count: 4 },
        { level: 1, count: 2 },
      ]),
    ).toEqual({
      low: 2100,
      moderate: 3150,
      high: 4600,
    });
    expect(
      partyBudget([
        { level: -5, count: 1 },
        { level: 99, count: 1 },
      ]),
    ).toEqual({
      low: 6450,
      moderate: 13275,
      high: 22100,
    });
  });

  it('treats the difficulty budgets as ceilings', () => {
    const budget = { low: 200, moderate: 300, high: 400 };
    expect(rateEncounter(50, budget)).toBe('low');
    expect(rateEncounter(200, budget)).toBe('low');
    expect(rateEncounter(250, budget)).toBe('moderate');
    expect(rateEncounter(300, budget)).toBe('moderate');
    expect(rateEncounter(400, budget)).toBe('high');
    expect(rateEncounter(450, budget)).toBe('overBudget');
  });

  it('rolls only from candidates with positive XP that fit the remainder', () => {
    const candidates = [
      { item: 'zero', xp: 0 },
      { item: 'small', xp: 25 },
      { item: 'exact', xp: 100 },
      { item: 'too strong', xp: 101 },
    ];
    expect(pickRandomMonster(candidates, 100, () => 0)).toBe('small');
    expect(pickRandomMonster(candidates, 100, () => 0.99)).toBe('exact');
    expect(pickRandomMonster(candidates, 24)).toBeUndefined();
    expect(pickRandomMonster(candidates, 0)).toBeUndefined();
  });
});

describe('encounter generator', () => {
  const pool = [
    { item: 'dragon', xp: 1800, kind: 'Dragon (Chromatic)' },
    { item: 'boss', xp: 450, kind: 'Fey (Goblinoid)' },
    { item: 'goblin', xp: 50, kind: 'Fey (Goblinoid)' },
    { item: 'sprite', xp: 50, kind: 'Fey' },
    { item: 'wolf', xp: 50, kind: 'Beast' },
    { item: 'rat', xp: 10 },
    { item: 'nothing', xp: 0, kind: 'Beast' },
  ];
  const first = () => 0;
  const total = (groups: { xp: number; count: number }[]) =>
    groups.reduce((sum, group) => sum + group.xp * group.count, 0);

  it('builds every style within the budget', () => {
    const solo = generateEncounter(pool, 2000, 'solo', first);
    expect(solo).toEqual([{ item: 'dragon', count: 1, xp: 1800 }]);
    const leader = generateEncounter(pool, 1000, 'leader', first);
    expect(leader[0]).toMatchObject({ item: 'boss', count: 1 });
    expect(leader[1]).toMatchObject({ item: 'goblin', count: 6 });
    const horde = generateEncounter(pool, 600, 'horde', first);
    expect(horde.map((group) => group.count)).toEqual([8, 4]);
    for (const style of ['mixed', 'solo', 'leader', 'horde'] as const)
      for (const random of [first, () => 0.99, Math.random])
        expect(total(generateEncounter(pool, 900, style, random))).toBeLessThanOrEqual(
          900,
        );
  });

  it('prefers the same kind, then the related kind, then anything', () => {
    const mixed = generateEncounter(
      [
        { item: 'boss', xp: 450, kind: 'Fey (Goblinoid)' },
        { item: 'sprite', xp: 100, kind: 'Fey' },
        { item: 'wolf', xp: 100, kind: 'Beast' },
      ],
      900,
      'mixed',
      first,
    );
    expect(mixed.map((group) => group.item)).toEqual(['boss', 'sprite', 'wolf']);
    expect(
      generateEncounter(
        [
          { item: 'rat', xp: 10 },
          { item: 'cat', xp: 10 },
        ],
        40,
        'mixed',
        first,
      ).length,
    ).toBe(2);
  });

  it('keeps monsters of different kinds in one habitat', () => {
    const picks = generateEncounter(
      [
        { item: 'yeti', xp: 450, kind: 'Monstrosity', habitats: ['Arctic'] },
        { item: 'camel', xp: 100, kind: 'Beast', habitats: ['Desert'] },
        { item: 'cultist', xp: 100, kind: 'Humanoid', habitats: ['Urban', 'Arctic'] },
      ],
      900,
      'mixed',
      first,
    );
    expect(picks.map((group) => group.item)).toEqual(['yeti', 'cultist', 'camel']);
  });

  it('skips slots nothing fits and returns nothing for an empty pool', () => {
    expect(generateEncounter(pool, 5, 'mixed')).toEqual([]);
    expect(generateEncounter([{ item: 'giant', xp: 700 }], 1000, 'mixed', first)).toEqual(
      [{ item: 'giant', count: 1, xp: 700 }],
    );
  });
});
