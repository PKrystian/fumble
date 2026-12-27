import { describe, expect, it } from 'vitest';
import {
  categoryOf,
  crafterDays,
  isConsumable,
  magicItemPlan,
  nonmagicalPlan,
  priceInGp,
  rarityOf,
  spellScrollPlan,
} from './model';

describe('crafting rules', () => {
  it('reads purchase prices in any coin', () => {
    expect(priceInGp('1500 gp')).toBe(1500);
    expect(priceInGp('2,000 GP')).toBe(2000);
    expect(priceInGp('5 sp')).toBe(0.5);
    expect(priceInGp('2 cp')).toBe(0.02);
    expect(priceInGp('1 ep')).toBe(0.5);
    expect(priceInGp('3 pp')).toBe(30);
    expect(priceInGp('7 mz')).toBe(7);
    expect(priceInGp('4 ms')).toBe(0.4);
    expect(priceInGp('9 mm')).toBe(0.09);
    expect(priceInGp('2 me')).toBe(1);
    expect(priceInGp('1 mp')).toBe(10);
    expect(priceInGp('')).toBeNull();
    expect(priceInGp(undefined)).toBeNull();
    expect(priceInGp('1.2.3 gp')).toBeNull();
  });

  it('works out the days and materials of the 2024 rules', () => {
    expect(nonmagicalPlan(1500)).toEqual({ days: 150, cost: 750 });
    expect(nonmagicalPlan(50)).toEqual({ days: 5, cost: 25 });
    expect(nonmagicalPlan(0.5)).toEqual({ days: 1, cost: 0.25 });
    expect(nonmagicalPlan(15)).toEqual({ days: 2, cost: 7.5 });
    expect(magicItemPlan('rare', false)).toEqual({ days: 50, cost: 2000 });
    expect(magicItemPlan('common', true)).toEqual({ days: 3, cost: 25 });
    expect(spellScrollPlan(0)).toEqual({ days: 1, cost: 15 });
    expect(spellScrollPlan(9)).toEqual({ days: 120, cost: 50000 });
    expect(spellScrollPlan(12)).toEqual({ days: 120, cost: 50000 });
    expect(spellScrollPlan(-1)).toEqual({ days: 1, cost: 15 });
    expect(crafterDays(150, 2)).toBe(75);
    expect(crafterDays(5, 2)).toBe(3);
    expect(crafterDays(5, 0)).toBe(5);
    expect(crafterDays(100, 50)).toBe(10);
  });

  it('reads the rarity, category and consumable status of items', () => {
    expect(rarityOf('Very Rare')).toBe('veryRare');
    expect(rarityOf('uncommon')).toBe('uncommon');
    expect(rarityOf('Bardzo rzadka')).toBe('veryRare');
    expect(rarityOf('Legendarna')).toBe('legendary');
    expect(rarityOf('Artifact')).toBeNull();
    expect(rarityOf(undefined)).toBeNull();
    expect(categoryOf('Heavy Armor')).toBe('armor');
    expect(categoryOf('Tarcza')).toBe('armor');
    expect(categoryOf('Potion')).toBe('potion');
    expect(categoryOf('Pierścień')).toBe('ring');
    expect(categoryOf('Rod')).toBe('rod');
    expect(categoryOf('Scroll')).toBe('scroll');
    expect(categoryOf('Staff')).toBe('staff');
    expect(categoryOf('Różdżka')).toBe('wand');
    expect(categoryOf('Ammunition')).toBe('weapon');
    expect(categoryOf('Wondrous Item')).toBe('wondrous');
    expect(categoryOf(undefined)).toBe('wondrous');
    expect(isConsumable('Potion')).toBe(true);
    expect(isConsumable('Zwój')).toBe(true);
    expect(isConsumable('Ring')).toBe(false);
    expect(isConsumable(undefined)).toBe(false);
  });
});
