import { describe, expect, it } from 'vitest';
import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import { createCharacter } from './model';
import {
  consumableEntry,
  featRow,
  isRepeatable,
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
    _homebrew: true,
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

  it('reads limited martial proficiency by weapon property', () => {
    const weapon = (id: string, ...propertyRefs: string[]) =>
      item({
        id,
        type: 'Melee Weapon',
        weaponCategory: 'martial',
        damage: '1d8 slashing',
        propertyRefs,
      });
    const proficient = (entry: ItemEntry, text: string) =>
      itemRow(entry, 1, text).weapon!.proficient;
    const rogue =
      'Simple weapons, Martial weapons that have the Finesse or Light property';
    expect(proficient(weapon('rapier', 'F|XPHB'), rogue)).toBe(true);
    expect(proficient(weapon('greatsword', 'H|XPHB'), rogue)).toBe(false);
    expect(proficient(weapon('greatsword'), `${rogue}, Martial weapons`)).toBe(true);
    const monk =
      'Bro\u0144 prosta, Bro\u0144 wojskowa o w\u0142a\u015bciwo\u015bci Lekka';
    expect(proficient(weapon('shortsword', 'L|XPHB'), monk)).toBe(true);
    expect(proficient(weapon('rapier', 'F|XPHB'), monk)).toBe(false);
    expect(proficient(weapon('greatsword'), 'Martial weapons')).toBe(true);
  });

  it('knows feats that can be taken again', () => {
    expect(isRepeatable({ entries: ['You can take this feat multiple times.'] })).toBe(
      true,
    );
    expect(
      isRepeatable({ entries: [{ type: 'entries', name: 'Repeatable', entries: [] }] }),
    ).toBe(true);
    expect(isRepeatable({ entries: ['You gain a benefit.'] })).toBe(false);
    expect(isRepeatable({} as FeatEntry)).toBe(false);
  });
});
