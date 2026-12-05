import { useCallback } from 'react';
import type { CompendiumEntryBase } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { classLevel, type Character } from './model';

function resolveName(items: CompendiumEntryBase[], value: string): string {
  const term = value.trim();
  if (!term) return '';
  const lower = term.toLowerCase();
  const match =
    items.find((item) => item.id === term) ??
    items.find(
      (item) =>
        item.name.toLowerCase() === lower || item.englishName?.toLowerCase() === lower,
    );
  return match?.name ?? term;
}

export interface CharacterLabels {
  className: string;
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
        species: resolveName(species, character.species),
        background: resolveName(backgrounds, character.background),
        englishClass: classLabel((value) => englishOf(classes, value)),
        englishSpecies: englishOf(species, character.species),
      };
    },
    [classes, species, backgrounds],
  );
}
