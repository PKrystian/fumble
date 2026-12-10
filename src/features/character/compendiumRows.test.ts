import { describe, expect, it } from 'vitest';
import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import { createCharacter } from './model';
import {
  consumableEntry,
  featRow,
  itemRow,
  ownedEntry,
  spellRow,
} from './compendiumRows';
import { conditionSummary } from './conditionSummary';

const item = (changes: Partial<ItemEntry>) =>
  ({
    id: 'ring',
    name: 'Ring of Protection',
    type: 'Ring',
    rarity: 'rare',
    attunement: 'requires attunement',
    ac: '',
    ...changes,
  }) as ItemEntry;

describe('compendium rows', () => {
  it('marks items that are used up', () => {
    expect(itemRow(item({ id: 'potion-of-healing', type: 'Potion' }))).toMatchObject({
      consumable: true,
    });
    expect(itemRow(item({}))).not.toHaveProperty('consumable');
    expect(consumableEntry(item({ id: 'spell-scroll-level-1', type: 'Zwój' }))).toBe(
      true,
    );
    expect(consumableEntry(item({ id: 'torch-phb', type: 'Adventuring Gear' }))).toBe(
      true,
    );
    expect(consumableEntry(item({ id: 'rations', type: 'Ekwipunek podróżny' }))).toBe(
      true,
    );
    expect(consumableEntry(item({ id: 'rope', type: 'Adventuring Gear' }))).toBe(false);
    expect(
      consumableEntry(item({ id: 'candle-of-invocation', type: 'Wondrous Item' })),
    ).toBe(false);
    expect(
      itemRow(
        item({
          id: 'potion-of-many',
          type: 'Potion',
          charges: { max: 3, reset: 'none' },
        }),
      ),
    ).not.toHaveProperty('consumable');
  });

  it('builds sheet rows from compendium entries', () => {
    expect(
      spellRow({
        id: 'bless',
        name: 'Bless',
        level: 1,
        concentration: true,
      } as SpellEntry),
    ).toMatchObject({
      name: 'Bless',
      level: 1,
      prepared: false,
      spellId: 'bless',
      concentration: true,
    });
    expect(itemRow(item({}), 2)).toMatchObject({
      name: 'Ring of Protection',
      quantity: 2,
      notes: 'Ring - rare',
      itemId: 'ring',
      attunement: true,
    });
    const shield = itemRow(
      item({ id: 'shield', type: 'Shield', rarity: '', attunement: '', ac: '2' }),
    );
    expect(shield).toMatchObject({ armorType: 'shield', equipped: true, baseAc: 2 });
    expect(shield).not.toHaveProperty('attunement');
    expect(featRow({ id: 'alert', name: 'Alert' } as FeatEntry, 'Feat')).toMatchObject({
      name: 'Alert',
      source: 'Feat',
      featId: 'alert',
      notes: '',
    });
  });

  it('prefers explicit item bonuses and charges over the description', () => {
    const ring = itemRow(
      item({
        bonuses: { ac: 2, save: 1, attack: 0 },
        charges: { max: 5, reset: 'long', regain: '1d4' },
        entries: ['You gain a +1 bonus to Armor Class. It has 3 charges.'],
      }),
    );
    expect(ring).toMatchObject({
      equipped: true,
      bonuses: { ac: 2, save: 1 },
      charges: { max: 5, used: 0, reset: 'long', regain: '1d4' },
    });
    expect(ring.bonuses).not.toHaveProperty('attack');
    const fallback = itemRow(
      item({
        bonuses: { ac: 11 },
        charges: { max: 0, reset: 'dawn' },
        entries: ['You gain a +1 bonus to Armor Class. It has 3 charges.'],
      }),
    );
    expect(fallback).toMatchObject({ bonuses: { ac: 1 }, charges: { max: 3 } });
    for (const charges of [
      { max: 101, reset: 'dawn' },
      { max: 2.5, reset: 'dawn' },
      { max: 2, reset: 'week' },
    ])
      expect(itemRow(item({ charges } as never))).not.toHaveProperty('charges');
    expect(
      itemRow(item({ charges: { max: 2, reset: 'none', regain: '' } })).charges,
    ).toEqual({ max: 2, used: 0, reset: 'none' });
  });

  it('finds entries already on the sheet', () => {
    const character = createCharacter('Mira');
    expect(ownedEntry(character, 'spells', 'bless')).toBeNull();
    expect(ownedEntry(character, 'feats', 'alert')).toBeNull();
    expect(ownedEntry(character, 'items', 'ring')).toBeNull();
    character.spells = [
      { id: 'a', name: 'Bless', level: 1, prepared: false, spellId: 'bless' },
    ];
    character.features = [
      { id: 'b', name: 'Alert', source: '', notes: '', featId: 'alert' },
    ];
    character.inventory = [
      { id: 'c', name: 'Ring', quantity: 2, notes: '', itemId: 'ring' },
      { id: 'd', name: 'Ring', quantity: 1, notes: '', itemId: 'ring' },
    ];
    expect(ownedEntry(character, 'spells', 'bless')).toEqual({ count: 1 });
    expect(ownedEntry(character, 'feats', 'alert')).toEqual({ count: 1 });
    expect(ownedEntry(character, 'items', 'ring')).toEqual({ count: 3 });
  });

  it('summarizes conditions, exhaustion and other effects', () => {
    const t = (key: string, vars?: Record<string, string | number>) =>
      vars ? `${key}:${vars.level}` : key;
    const character = createCharacter('Mira');
    expect(conditionSummary(character, t)).toBe('');
    character.conditionIds = ['prone'];
    character.exhaustion = 2;
    character.conditions = ' Bane ';
    expect(conditionSummary(character, t)).toBe(
      'character.sheet.conditionNames.prone, character.sheet.effects.exhaustion:2, Bane',
    );
  });
});
