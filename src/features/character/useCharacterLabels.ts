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
import { ownNameFor } from './ownContent';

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

interface LabelSource {
  items: CompendiumEntryBase[];
  status: string;
}

function resolveName(
  { items, status }: LabelSource,
  value: string,
  names: Character['ownNames'],
): string {
  const name = value.trim();
  const known = findEntry(items, value)?.name ?? ownNameFor(name, names);
  if (known) return known;
  return status === 'loading' && /^[a-z0-9-]+$/.test(name) ? '' : name;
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
  const { items: classes, status: classStatus } = useCategoryItems(
    getCategory('classes'),
    true,
  );
  const { items: species, status: speciesStatus } = useCategoryItems(
    getCategory('species'),
    true,
  );
  const { items: backgrounds, status: backgroundStatus } = useCategoryItems(
    getCategory('backgrounds'),
    true,
  );

  return useCallback(
    (character: Character): CharacterLabels => {
      const englishOf = (items: CompendiumEntryBase[], value: string) => {
        const match = items.find((item) => item.id === value.trim());
        return (
          match?.englishName ??
          match?.name ??
          ownNameFor(value.trim(), character.ownNames) ??
          value
        );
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
              .map(([value, level]) => [resolve(value), level] as const)
              .filter(([name]) => name)
              .map(([name, level]) => `${name} ${level}`)
              .join(' / ')
          : resolve(character.className);
      return {
        className: classLabel((value) =>
          resolveName({ items: classes, status: classStatus }, value, character.ownNames),
        ),
        subclass: [
          { className: character.className, subclass: character.subclass },
          ...character.multiclass,
        ]
          .map(({ className, subclass }) => {
            const found = findEntry(classes, className);
            const entry =
              found && 'subclasses' in found ? (found as ClassEntry) : undefined;
            const known = findSubclass(entry, subclass)?.name;
            return (
              known ?? (classStatus === 'loading' ? '' : subclass.replace(/\|.*$/, ''))
            );
          })
          .filter(Boolean)
          .join(' / '),
        size:
          (findEntry(species, character.species) as SpeciesEntry | undefined)?.size ?? '',
        species: resolveName(
          { items: species, status: speciesStatus },
          character.species,
          character.ownNames,
        ),
        background: resolveName(
          { items: backgrounds, status: backgroundStatus },
          character.background,
          character.ownNames,
        ),
        englishClass: classLabel((value) => englishOf(classes, value)),
        englishSpecies: englishOf(species, character.species),
      };
    },
    [classes, classStatus, species, speciesStatus, backgrounds, backgroundStatus],
  );
}
