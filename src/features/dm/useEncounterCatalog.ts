import { useMemo } from 'react';
import { applyContentMode } from '@/features/compendium/contentFilter';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import { useFumbleVisible } from '@/features/homebrew/fumbleHomebrewStore';
import { useContentFilter } from '@/features/campaign/store';
import {
  creatureHabitats,
  creatureSearchNames,
  encounterCreature,
} from './encounterModel';

const bestiary = getCategory('bestiary');

export function useEncounterCatalog(selectedId: string | undefined, retryKey: number) {
  const mode = useContentFilter();
  const fumbleVisible = useFumbleVisible();
  const { items, status } = useCategoryItems(
    bestiary,
    true,
    selectedId,
    undefined,
    retryKey,
  );
  const visible = useMemo(
    () => applyContentMode(items, mode, (id) => fumbleVisible(id) || id === selectedId),
    [items, mode, fumbleVisible, selectedId],
  );
  const rows = useMemo(
    () =>
      visible.map((item) => ({
        creature: encounterCreature(item),
        names: creatureSearchNames(item),
        habitats: creatureHabitats(item),
        kind: (item as { creatureType?: string }).creatureType ?? '',
      })),
    [visible],
  );
  return { items, rows, status, mode };
}
