import { describe, expect, it } from 'vitest';
import { placeSpellcasting } from './spellPlaces';
import { localizeEntry } from './localize';
import type { CompendiumEntryBase, StatBlockSection } from './types';

const section = (name: string, displayAs?: StatBlockSection['displayAs']) => ({
  name,
  entries: [],
  ...(displayAs ? { displayAs } : {}),
});

describe('spellcasting places', () => {
  it('moves spellcasting to the part of the stat block it belongs to', () => {
    const placed = placeSpellcasting({
      actions: [section('Bite')],
      spellcasting: [
        section('Trait'),
        section('Cast', 'action'),
        section('Step', 'bonus'),
        section('Shield', 'reaction'),
        section('Bolt', 'legendary'),
        section('Doom', 'mythic'),
      ],
    } as Parameters<typeof placeSpellcasting>[0] & { mythicActions?: unknown });
    const names = (list?: StatBlockSection[]) => list?.map((item) => item.name);
    expect(names(placed.spellcasting)).toEqual(['Trait']);
    expect(names(placed.actions)).toEqual(['Bite', 'Cast']);
    expect(names(placed.bonusActions)).toEqual(['Step']);
    expect(names(placed.reactions)).toEqual(['Shield']);
    expect(names(placed.legendaryActions)).toEqual(['Bolt']);
    expect(names(placed.mythicActions)).toEqual(['Doom']);
  });

  it('leaves other stat blocks as they are', () => {
    const plain = { spellcasting: [section('Trait')] };
    expect(placeSpellcasting(plain)).toBe(plain);
    const empty: { spellcasting?: StatBlockSection[] } = {};
    expect(placeSpellcasting(empty)).toBe(empty);
  });

  it('keeps the place in a translated entry', () => {
    const base = {
      id: 'mage',
      name: 'Mage',
      source: 'XMM',
      srd: true,
      spellcasting: [section('Trait'), section('Cast', 'action')],
    } as unknown as CompendiumEntryBase;
    const local = localizeEntry(base, {
      mage: { name: 'Mag', spellcasting: [section('Cecha'), section('Rzucanie')] },
    }) as unknown as { spellcasting: StatBlockSection[] };
    expect(local.spellcasting).toEqual([section('Cecha'), section('Rzucanie', 'action')]);
  });
});
