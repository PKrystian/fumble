import { loadLocalizedItems } from '@/data/compendium/overlay';
import type {
  BackgroundEntry,
  ClassEntry,
  CompendiumEntryBase,
  FeatEntry,
  ItemEntry,
  SpeciesEntry,
  SpellEntry,
} from '@/data/compendium/types';
import type { DdbCatalog } from '@/features/character/ddbImport';
import { getCategory } from '@/features/compendium/categories';

export async function loadCatalog(locale?: string): Promise<DdbCatalog> {
  const load = <T extends CompendiumEntryBase>(id: string) => {
    const category = getCategory(id)!;
    return (
      locale ? loadLocalizedItems(id, category.load, locale) : category.load()
    ) as Promise<T[]>;
  };
  const [classes, species, backgrounds, feats, items, spells] = await Promise.all([
    load<ClassEntry>('classes'),
    load<SpeciesEntry>('species'),
    load<BackgroundEntry>('backgrounds'),
    load<FeatEntry>('feats'),
    load<ItemEntry>('items'),
    load<SpellEntry>('spells'),
  ]);
  return { classes, species, backgrounds, feats, items, spells };
}
