import { TIERS } from '@/features/dm/loot';
import { useInitiativeStore } from '@/features/initiative/store';
import { useTreasuryStore } from '@/features/treasury/store';
import type { Locale } from '@/i18n/locales';
import { loadDictionary, translate } from '@/i18n/translate';
import { loadLocaleCatalog, relocalizeItem, type LocaleCatalog } from './relocalize';

const NUMBERED = /^(.*?)( \d+)?$/s;

const lairName = (locale: Locale, name: string) =>
  translate(locale, 'initiative.lairName', { name });

const gemName = (locale: Locale, value: number) =>
  translate(locale, 'treasury.gems', { value: value.toLocaleString(locale) });

function spellNames(from: LocaleCatalog, to: LocaleCatalog): Map<string, string> {
  return new Map(
    [...from.entries.spells].flatMap(([id, spell]) => {
      const local = to.entries.spells.get(id);
      return local ? [[spell.name.toLowerCase(), local.name] as const] : [];
    }),
  );
}

async function relocalizeCombat(from: Locale, to: Locale): Promise<void> {
  const { combatants, updateCombatants } = useInitiativeStore.getState();
  const rows = combatants.filter(
    (row) => row.monsterId || row.lair || row.concentration?.trim(),
  );
  if (!rows.length) return;
  const wanted = ['bestiary', 'spells'] as const;
  const [old, next] = await Promise.all([
    loadLocaleCatalog(from, wanted),
    loadLocaleCatalog(to, wanted),
  ]);
  const spells = spellNames(old, next);
  const creature = (id: string | undefined) => ({
    known: old.entries.bestiary.get(id ?? '')?.name,
    local: next.entries.bestiary.get(id ?? '')?.name,
  });
  const nameOf = (row: (typeof rows)[number]) => {
    if (row.lair) {
      if (row.name === translate(from, 'initiative.lairManualName'))
        return translate(to, 'initiative.lairManualName');
      const { known, local } = creature(row.lairOf);
      return known && local && row.name === lairName(from, known)
        ? lairName(to, local)
        : row.name;
    }
    const [, name, number = ''] = NUMBERED.exec(row.name)!;
    const { known, local } = creature(row.monsterId);
    return local && known === name ? local + number : row.name;
  };
  updateCombatants(
    Object.fromEntries(
      rows.flatMap((row) => {
        const name = nameOf(row);
        const spell = row.concentration
          ? spells.get(row.concentration.trim().toLowerCase())
          : undefined;
        const patch = {
          ...(name === row.name ? {} : { name }),
          ...(spell && spell !== row.concentration ? { concentration: spell } : {}),
        };
        return Object.keys(patch).length ? [[row.id, patch]] : [];
      }),
    ),
  );
}

async function relocalizeTreasury(from: Locale, to: Locale): Promise<void> {
  const { items, updateItem } = useTreasuryStore.getState();
  const gems = new Map(
    TIERS.map(({ gemValue }) => [gemName(from, gemValue), gemName(to, gemValue)]),
  );
  for (const { id, item } of items) {
    const name = item.itemId ? undefined : gems.get(item.name);
    if (name) updateItem(id, { item: { ...item, name } });
  }
  const goods = items.filter(({ item }) => item.itemId);
  if (!goods.length) return;
  const [old, next] = await Promise.all([
    loadLocaleCatalog(from, ['items']),
    loadLocaleCatalog(to, ['items']),
  ]);
  for (const { id, item } of goods)
    updateItem(id, { item: relocalizeItem(item, old, next) });
}

export async function relocalizeSaved(from: Locale, to: Locale): Promise<void> {
  await Promise.all([loadDictionary(from), loadDictionary(to)]);
  await relocalizeCombat(from, to);
  await relocalizeTreasury(from, to);
}
