import { describe, expect, it } from 'vitest';
import type { FeatureItem, InventoryItem } from './model';
import {
  abilityScore,
  activeForm,
  armorClass,
  createCharacter,
  damageCharacter,
  ownShape,
  takeForm,
  wildShapeUses,
  type Character,
  type Companion,
} from './model';
import { keepsConcentration, walkingSpeed, wearItem } from './situations';

const wolf: Companion = {
  id: 'wolf',
  name: 'Wolf',
  kind: 'form',
  monsterId: 'wolf',
  ac: 12,
  hpCurrent: 11,
  hpMax: 11,
  speed: '40 ft.',
  initiativeBonus: 2,
  notes: '',
  abilities: { str: 14, dex: 15, con: 12 },
};

const tracker = {
  id: 'ws',
  key: 'wild-shape',
  name: 'Wild Shape',
  used: 0,
  max: 2,
  reset: 'short' as const,
};

const druid = (patch: Partial<Character> = {}): Character => ({
  ...createCharacter('Kira'),
  className: 'Druid',
  level: 6,
  abilities: { str: 8, dex: 12, con: 14, int: 10, wis: 18, cha: 10 },
  companions: [wolf],
  hp: { current: 30, max: 40, temp: 0 },
  ...patch,
});

describe('Wild Shape forms', () => {
  it('finds the form that is taken and leaves other companions alone', () => {
    expect(activeForm(druid())).toBeUndefined();
    expect(activeForm(druid({ activeForm: 'wolf' }))).toBe(wolf);
    expect(
      activeForm(druid({ activeForm: 'wolf', companions: [{ ...wolf, kind: 'mount' }] })),
    ).toBeUndefined();
    const own = druid();
    expect(ownShape(own)).toBe(own);
    expect(ownShape(druid({ activeForm: 'wolf' })).activeForm).toBeNull();
  });

  it('gives temporary hit points in the 2024 rules and none in the 2014 rules', () => {
    expect(takeForm(druid(), wolf)).toEqual({
      activeForm: 'wolf',
      hp: { current: 30, max: 40, temp: 6 },
    });
    const moon = druid({ subclass: 'Circle of the Moon' });
    expect(takeForm(moon, wolf).hp?.temp).toBe(18);
    expect(
      takeForm(druid({ hp: { current: 30, max: 40, temp: 9 } }), wolf).hp?.temp,
    ).toBe(9);
    expect(takeForm(druid({ className: 'Wizard' }), wolf).hp?.temp).toBe(11);
    const hurt = { ...wolf, hpCurrent: 3 };
    const bear = { ...wolf, id: 'bear', hpCurrent: 1 };
    expect(takeForm(druid({ edition: '2014', companions: [bear, hurt] }), hurt)).toEqual({
      activeForm: 'wolf',
      companions: [bear, wolf],
    });
  });

  it.each(['2014', '2024'] as const)('spends a Wild Shape use in %s', (edition) => {
    const uses = (used: number) => [
      { ...tracker, id: 'ki', key: 'focus' },
      { ...tracker, used },
    ];
    const ready = druid({ edition, resources: uses(1) });
    expect(wildShapeUses(ready)).toMatchObject({ used: 1, max: 2 });
    expect(takeForm(ready, wolf).resources).toEqual(uses(2));
    expect(takeForm(druid({ edition, resources: uses(2) }), wolf).resources).toEqual(
      uses(2),
    );
    const spell = takeForm(ready, wolf, 'other');
    expect(spell).not.toHaveProperty('resources');
    expect(spell.hp?.temp).toBe(edition === '2024' ? 11 : undefined);
    expect(wildShapeUses({ ...ready, className: 'Wizard' })).toBeUndefined();
  });

  it('ends the form when the character drops to 0 hit points', () => {
    const shaped = druid({ activeForm: 'wolf' });
    expect(damageCharacter(shaped, 30)).toMatchObject({
      activeForm: null,
      hp: { current: 0 },
    });
    expect(damageCharacter(shaped, 29)).not.toHaveProperty('activeForm');
    expect(damageCharacter(druid(), 30)).not.toHaveProperty('activeForm');
  });

  it('uses the abilities, armor class, and speed of the form', () => {
    const shaped = druid({ activeForm: 'wolf' });
    expect(abilityScore(shaped, 'str')).toBe(14);
    expect(abilityScore(shaped, 'wis')).toBe(18);
    expect(armorClass(shaped)).toBe(12);
    expect(walkingSpeed(shaped)).toBe(40);
    expect(armorClass({ ...shaped, subclass: 'Circle of the Moon' })).toBe(17);
    expect(
      armorClass({ ...shaped, edition: '2014', subclass: 'Circle of the Moon' }),
    ).toBe(12);
    const plain = { ...shaped, companions: [{ ...wolf, ac: null, speed: '' }] };
    expect(armorClass(plain)).toBe(12);
    expect(walkingSpeed(plain)).toBe(30);
  });

  it('takes 2014 damage from the form first and carries the rest over', () => {
    const shaped = druid({ edition: '2014', activeForm: 'wolf' });
    const hurt = damageCharacter(shaped, 5);
    expect(hurt.companions?.[0]?.hpCurrent).toBe(6);
    expect(hurt.hp).toEqual(shaped.hp);
    expect(hurt).not.toHaveProperty('activeForm');
    const broken = damageCharacter(shaped, 15);
    expect(broken).toMatchObject({ activeForm: null, hp: { current: 26 } });
    expect(broken.companions?.[0]?.hpCurrent).toBe(0);
    const buffered = damageCharacter({ ...shaped, hp: { ...shaped.hp, temp: 3 } }, 5);
    expect(buffered.hp?.temp).toBe(0);
    expect(buffered.companions?.[0]?.hpCurrent).toBe(9);
    const two = {
      ...shaped,
      companions: [{ ...wolf, id: 'bear', name: 'Bear' }, wolf],
    };
    expect(damageCharacter(two, 2).companions?.map((item) => item.hpCurrent)).toEqual([
      11, 9,
    ]);
    expect(damageCharacter({ ...shaped, edition: '2024' }, 5).hp?.current).toBe(25);
  });
});

describe('equipment and concentration', () => {
  const item = (patch: Partial<InventoryItem>): InventoryItem => ({
    id: 'a',
    name: 'Item',
    notes: '',
    quantity: 1,
    ...patch,
  });

  it('takes off the armor or the shield that the new one replaces', () => {
    const bag = [
      item({ id: 'leather', armorType: 'light', equipped: true }),
      item({ id: 'plate', armorType: 'heavy', equipped: true }),
      item({ id: 'shield', armorType: 'shield', equipped: true }),
      item({ id: 'rope' }),
    ];
    expect(wearItem(bag, 'plate').map(({ equipped }) => equipped ?? null)).toEqual([
      false,
      true,
      true,
      null,
    ]);
    expect(wearItem(bag, 'shield').map(({ equipped }) => equipped ?? null)).toEqual([
      true,
      true,
      true,
      null,
    ]);
    expect(wearItem(bag, 'rope')).toEqual(bag);
    expect(wearItem(bag, 'gone')).toEqual(bag);
  });

  it('knows the feats and invocations that steady concentration', () => {
    const feature = (patch: Partial<FeatureItem>): FeatureItem => ({
      id: 'f',
      name: 'Feature',
      notes: '',
      source: '',
      ...patch,
    });
    const having = (patch: Partial<FeatureItem>) =>
      keepsConcentration({ ...createCharacter('Kira'), features: [feature(patch)] });
    expect(having({})).toBe(false);
    expect(having({ featId: 'war-caster' })).toBe(true);
    expect(having({ optionalFeatureId: 'eldritch-mind' })).toBe(true);
  });
});
