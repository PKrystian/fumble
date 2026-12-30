import { placeSpellcasting } from '@/data/compendium/spellPlaces';
import type { MonsterEntry } from '@/data/compendium/types';
import { getCategory } from '@/features/compendium/categories';
import { useCategoryItems } from '@/features/compendium/useCategoryItems';
import type { Companion } from './model';

const bestiary = getCategory('bestiary');

export function useFormActions(form: Companion | undefined) {
  const id = form?.monsterId;
  const { items } = useCategoryItems(bestiary, Boolean(id), id);
  const entry = items.find((item) => item.id === id) as MonsterEntry | undefined;
  const monster = entry && placeSpellcasting(entry);
  return [...(monster?.actions ?? []), ...(monster?.bonusActions ?? [])];
}
