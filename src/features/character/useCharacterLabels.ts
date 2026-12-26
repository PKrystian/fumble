import { useCallback } from 'react';
import type {
  ClassEntry,
  CompendiumEntryBase,
  SpeciesEntry,
} from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { findSubclass } from './compendiumSync';
import { classLevel, type Character } from './model';

function findEntry(
  items: CompendiumEntryBase[],
  value: string,
): CompendiumEntryBase | undefined {
  const term = value.trim();
  if (!term) return undefined;
  const lower = term.toLowerCase();
  return (
    items.find((item) => item.id === term) ??
    items.find(
      (item) =>
        item.name.toLowerCase() === lower || item.englishName?.toLowerCase() === lower,
    )
  );
}

function resolveName(items: CompendiumEntryBase[], value: string): string {
  const name = value.trim();
  if (!items.length && /^[a-z0-9-]+$/.test(name)) return '';
  return findEntry(items, value)?.name ?? name;
}

export interface CharacterLabels {
  className: string;
  subclass: string;
  size: string;
  species: string;
  background: string;
  englishClass: string;
  englishSpecies: string;
}

export function useCharacterLabels() {
  const classes = useCategoryItems(getCategory('classes'), true).items;
  const species = useCategoryItems(getCategory('species'), true).items;
  const backgrounds = useCategoryItems(getCategory('backgrounds'), true).items;

  return useCallback(
    (character: Character): CharacterLabels => {
      const englishOf = (items: CompendiumEntryBase[], value: string) => {
        const match = items.find((item) => item.id === value.trim());
        return match?.englishName ?? match?.name ?? value;
      };
      const classLabel = (resolve: (value: string) => string) =>
        character.multiclass.length
          ? [
              [character.className, classLevel(character)] as const,
              ...character.multiclass.map(
                (entry) => [entry.className, entry.level] as const,
              ),
            ]
              .filter(([value]) => value.trim())
              .map(([value, level]) => `${resolve(value)} ${level}`)
              .join(' / ')
          : resolve(character.className);
      return {
        className: classLabel((value) => resolveName(classes, value)),
        subclass: [
          { className: character.className, subclass: character.subclass },
          ...character.multiclass,
        ]
          .map(({ className, subclass }) => {
            const found = findEntry(classes, className);
            const entry =
              found && 'subclasses' in found ? (found as ClassEntry) : undefined;
            return findSubclass(entry, subclass)?.name ?? subclass.replace(/\|.*$/, '');
          })
          .filter(Boolean)
          .join(' / '),
        size:
          (findEntry(species, character.species) as SpeciesEntry | undefined)?.size ?? '',
        species: resolveName(species, character.species),
        background: resolveName(backgrounds, character.background),
        englishClass: classLabel((value) => englishOf(classes, value)),
        englishSpecies: englishOf(species, character.species),
      };
    },
    [classes, species, backgrounds],
  );
}
