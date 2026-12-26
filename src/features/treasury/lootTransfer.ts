import type { CompendiumEntryBase, ItemEntry } from '@/data/compendium/types';
import { itemRow, variantRow } from '@/features/character/compendiumRows';
import { uid, type InventoryItem } from '@/features/character/model';
import type { LootItem, LootResult } from '@/features/dm/lootData';
import { noCoins, type LootBundle } from './model';

function rowFor(
  item: LootItem,
  catalog: Map<string, CompendiumEntryBase>,
): InventoryItem {
  const entry = catalog.get(item.id) as ItemEntry | undefined;
  return entry
    ? itemRow(entry)
    : {
        id: uid(),
        name: item.name,
        quantity: 1,
        notes: [item.type, item.rarity].filter(Boolean).join(' - '),
        itemId: item.id,
        ...(item.attunement ? { attunement: true } : {}),
      };
}

export function lootBundle(
  result: LootResult,
  catalog: Map<string, CompendiumEntryBase>,
  gems: (value: number) => string,
): Omit<LootBundle, 'name'> {
  const coins = { ...noCoins(), gp: Math.round(result.gold) };
  const items: InventoryItem[] = result.items.map(({ item, base }) => {
    const row = rowFor(item, catalog);
    return base ? variantRow(row, rowFor(base, catalog)) : row;
  });
  if (result.gemCount > 0)
    items.unshift({
      id: uid(),
      name: gems(result.gemValue),
      quantity: result.gemCount,
      notes: '',
    });
  return { coins, items };
}
