import { describe, expect, it } from 'vitest';
import type {
  BackgroundEntry,
  ClassEntry,
  FeatEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { generatedItems, polishItems } from '@/features/spellbook/testCatalog';
import { characterToFoundry } from '@/features/vtt/foundry';
import { characterToRoll20 } from '@/features/vtt/roll20';
import { spellRow } from './compendiumRows';
import { subclassKey, syncClassFeatures } from './compendiumSync';
import type { DdbCatalog } from './ddbImport';
import { createCharacter, type Character } from './model';
import { fromVtt, missingNames, readVttJson } from './vttImport';

function catalogOf(read: (category: string) => unknown[]): DdbCatalog {
  return {
    classes: read('classes') as ClassEntry[],
    species: read('species') as SpeciesEntry[],
    backgrounds: read('backgrounds') as BackgroundEntry[],
    feats: read('feats') as FeatEntry[],
    items: read('items') as ItemEntry[],
    spells: read('spells') as SpellEntry[],
  };
}

const english = catalogOf(generatedItems);
const polish = catalogOf(polishItems);
const byId = <T extends { id: string }>(list: readonly T[], id: string) =>
  list.find((entry) => entry.id === id)!;

function synced(character: Character, catalog: DdbCatalog): Character {
  const pick = (from: DdbCatalog) => {
    const cls = byId(from.classes, character.className);
    return {
      cls,
      subclass: cls.subclasses.find((entry) => subclassKey(entry) === character.subclass),
      species: byId(from.species, character.species),
      background: byId(from.backgrounds, character.background),
    };
  };
  const own = pick(catalog);
  return {
    ...character,
    ...syncClassFeatures(
      character,
      own.cls,
      own.subclass,
      own.species,
      own.background,
      pick(english),
    ),
  };
}

const EXPORTS = { foundry: characterToFoundry, roll20: characterToRoll20 } as const;

function roundTrip(format: keyof typeof EXPORTS, hero: Character, catalog: DdbCatalog) {
  const text = JSON.stringify(
    EXPORTS[format](hero, {
      names: {
        className: (id: string) => byId(catalog.classes, id).name,
        species: byId(catalog.species, hero.species).name,
        background: byId(catalog.backgrounds, hero.background).name,
      },
      spells: new Map(),
    }),
  );
  return fromVtt(readVttJson(text)!, catalog, 'Feat', english);
}

const CLASSES = english.classes.filter((entry) => entry.source === 'XPHB');

describe('imported characters', () => {
  it.each(['foundry', 'roll20'] as const)(
    'does not repeat class, species, and background features from %s',
    (format) => {
      for (const [language, catalog] of [
        ['en', english],
        ['pl', polish],
      ] as const)
        for (const { id, subclasses } of CLASSES) {
          const hero = synced(
            {
              ...createCharacter('Ash'),
              className: id,
              subclass: subclassKey(subclasses.find((entry) => entry.source === 'XPHB')!),
              level: 5,
              species: 'elf-xphb',
              background: 'sage',
            },
            catalog,
          );
          const { character, warnings } = roundTrip(format, hero, catalog);
          expect(warnings, `${language} ${id}`).toEqual([]);
          expect(character.subclass, `${language} ${id}`).toBe(hero.subclass);
          const names = (value: Character) =>
            value.features.map((feature) => feature.name).sort();
          expect(names(synced(character, catalog)), `${language} ${id}`).toEqual(
            names(hero),
          );
        }
    },
  );

  it('reads slots, uses, and feature levels of a Polish sheet', () => {
    const hero = synced(
      {
        ...createCharacter('Ash'),
        className: 'cleric',
        subclass: 'Life Domain|XPHB',
        level: 5,
        species: 'elf-xphb',
        background: 'sage',
        features: [{ id: 'f', name: 'Lucky Pebble', notes: 'Shiny', source: 'Foundry' }],
      },
      polish,
    );
    const { character } = roundTrip('foundry', hero, polish);
    expect(character.features).toEqual([
      expect.objectContaining({ name: 'Lucky Pebble' }),
      expect.objectContaining({ source: 'Kapłan 4' }),
    ]);
    expect(character.spellSlots.map((slot) => [slot.level, slot.longRestMax])).toEqual([
      [1, 4],
      [2, 3],
      [3, 2],
    ]);
    expect(character.resources.map((resource) => resource.key)).toContain(
      'channel-divinity',
    );
  });

  it('finds the language of a file by the names in it', () => {
    const file = (from: DdbCatalog) =>
      readVttJson(
        JSON.stringify(
          characterToFoundry(
            {
              ...createCharacter('Ash'),
              className: 'bard',
              spells: [
                { ...spellRow(byId(from.spells, 'fireball')), prepared: true },
                { id: 'own', name: 'My Own Spell', level: 1, prepared: true },
              ],
            },
            {
              names: {
                className: () => byId(from.classes, 'bard').name,
                species: byId(from.species, 'elf-xphb').name,
                background: '',
              },
              spells: new Map(),
            },
          ),
        ),
      )!;
    expect(missingNames(file(polish), polish)).toBe(1);
    expect(missingNames(file(polish), english)).toBe(2);
    expect(missingNames(file(english), english)).toBe(1);
    expect(missingNames(file(english), polish)).toBe(2);
  });
});
