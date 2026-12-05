import type { CompendiumEntryBase, ItemEntry } from '@/data/compendium/types';
import { itemRow } from '@/features/character/compendiumRows';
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
    if (!base) return row;
    const baseRow = rowFor(base, catalog);
    return {
      ...baseRow,
      ...(row.bonuses ? { bonuses: row.bonuses } : {}),
      ...(row.charges ? { charges: row.charges } : {}),
      ...(row.attunement ? { attunement: true } : {}),
      id: row.id,
      name: `${row.name} (${baseRow.name})`,
      notes: row.notes,
      itemId: row.itemId!,
    };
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
