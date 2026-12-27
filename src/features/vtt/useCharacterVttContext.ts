import { useMemo } from 'react';
import { useSpellIndex } from '@/features/character/compendiumSync';
import { entriesToPlainText } from '@/features/compendium/plainText';
import type { Character } from '@/features/character/model';
import { useCharacterLabels } from '@/features/character/useCharacterLabels';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import type { CharacterContext } from './foundry';

export function useCharacterVttContext(character: Character): {
  ready: boolean;
  context: CharacterContext;
} {
  const labels = useCharacterLabels();
  const classes = useCategoryItems(getCategory('classes'), true).items;
  const spells = useSpellIndex();
  const context = useMemo<CharacterContext>(() => {
    const label = labels(character);
    const spellMap = new Map(
      character.spells.flatMap((known) => {
        const spell = known.spellId ? spells.index.get(known.spellId) : undefined;
        return spell
          ? [
              [
                spell.id,
                { school: spell.school, description: entriesToPlainText(spell.entries) },
              ] as const,
            ]
          : [];
      }),
    );
    return {
      names: {
        className: (value) => classes.find((item) => item.id === value)?.name ?? value,
        species: label.species,
        background: label.background,
      },
      spells: spellMap,
    };
  }, [character, labels, classes, spells.index]);
  const needsSpells = character.spells.some((spell) => spell.spellId);
  return { ready: !needsSpells || spells.ready, context };
}
