import { describe, expect, it } from 'vitest';
import type { FeatEntry, ItemEntry, SpellEntry } from '@/data/compendium/types';
import { createCharacter } from './model';
import { featRow, itemRow, ownedEntry, spellRow } from './compendiumRows';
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
