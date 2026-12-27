import type { Entry } from '@/data/compendium/entry';
import { entriesToPlainText } from '@/features/compendium/plainText';
import type { Locale } from '@/i18n/locales';

export const LINEAGE_KEYS: Readonly<Record<string, string>> = {
  Drow: 'drow',
  'High Elf': 'highElf',
  'Wood Elf': 'woodElf',
  Abyssal: 'abyssal',
  Chthonic: 'chthonic',
  Infernal: 'infernal',
  'Forest Gnome': 'forestGnome',
  'Rock Gnome': 'rockGnome',
  Black: 'black',
  Blue: 'blue',
  Brass: 'brass',
  Bronze: 'bronze',
  Copper: 'copper',
  Gold: 'gold',
  Green: 'green',
  Red: 'red',
  Silver: 'silver',
  White: 'white',
  Amethyst: 'amethyst',
  Crystal: 'crystal',
  Emerald: 'emerald',
  Sapphire: 'sapphire',
  Topaz: 'topaz',
  Acid: 'acid',
  Lightning: 'lightning',
  Fire: 'fire',
  Poison: 'poison',
  Cold: 'cold',
  Force: 'force',
  Radiant: 'radiant',
  Psychic: 'psychic',
  Thunder: 'thunder',
  Necrotic: 'necrotic',
  'Cloud Giant': 'cloudGiant',
  'Fire Giant': 'fireGiant',
  'Frost Giant': 'frostGiant',
  'Hill Giant': 'hillGiant',
  'Stone Giant': 'stoneGiant',
  'Storm Giant': 'stormGiant',
  Beasthide: 'beasthide',
  Longtooth: 'longtooth',
  Swiftstride: 'swiftstride',
  Wildhunt: 'wildhunt',
  Craftiness: 'craftiness',
  Defiance: 'defiance',
  'Draconic Sorcery': 'draconicSorcery',
  'Necrotic Shroud': 'necroticShroud',
  'Radiant Consumption': 'radiantConsumption',
  'Radiant Soul': 'radiantSoul',
  Aetherborn: 'aetherborn',
  'Gifted Aetherborn': 'giftedAetherborn',
  Lorwyn: 'lorwyn',
  Shadowmoor: 'shadowmoor',
  Darkvision: 'darkvision',
  'Skill Proficiency': 'skillProficiency',
};

export function lineageLabel(name: string, label: (key: string) => string): string {
  if (LINEAGE_KEYS[name]) return label(LINEAGE_KEYS[name]!);
  return name
    .split(' / ')
    .map((part) => (LINEAGE_KEYS[part] ? label(LINEAGE_KEYS[part]!) : part))
    .join(' / ');
}

type Table = { colLabels?: unknown; rows?: unknown };

function tablesIn(value: unknown): Table[] {
  if (Array.isArray(value)) return value.flatMap(tablesIn);
  if (!value || typeof value !== 'object') return [];
  const node = value as { type?: unknown };
  return node.type === 'table'
    ? [node as Table]
    : Object.values(node).flatMap((item) => tablesIn(item));
}

const TRAIT_OF_LINEAGE: Readonly<Record<string, string>> = {
  'Gifted Aetherborn': 'Gift of the Aetherborn',
  Darkvision: 'Variable Trait',
  'Skill Proficiency': 'Variable Trait',
};

type Path = (string | number)[];

function childrenOf(value: unknown): [string | number, unknown][] {
  if (Array.isArray(value)) return [...value.entries()];
  return value && typeof value === 'object' ? Object.entries(value) : [];
}

function namedPath(value: unknown, name: string): Path | null {
  const own = (value as { name?: unknown } | null)?.name;
  if (typeof own === 'string' && (own === name || own.endsWith(`(${name})`))) return [];
  for (const [key, child] of childrenOf(value)) {
    const path = namedPath(child, name);
    if (path) return [key, ...path];
  }
  return null;
}

function at(value: unknown, path: Path): unknown {
  return path.reduce<unknown>(
    (node, key) => (node as Record<string | number, unknown> | undefined)?.[key],
    value,
  );
}

export function optionNotes(
  english: unknown,
  localized: unknown,
  name: string,
  locale: Locale,
): string {
  const path = namedPath(english, name);
  if (!path) return '';
  const node = (at(localized, path) ?? at(english, path)) as {
    entry?: Entry;
    entries?: Entry[];
  };
  const entries = node.entries ?? (node.entry ? [node.entry] : []);
  return entriesToPlainText(entries, locale).trim();
}

function rowNotes(
  english: Entry[] | undefined,
  localized: Entry[] | undefined,
  name: string,
  locale: Locale,
): string {
  const localTables = tablesIn(localized);
  for (const [index, table] of tablesIn(english).entries()) {
    const rows = Array.isArray(table.rows) ? table.rows : [];
    const row = rows.findIndex((cells) => Array.isArray(cells) && cells[0] === name);
    if (row < 0) continue;
    const local = localTables[index] ?? table;
    const cells = (local.rows as unknown[])?.[row];
    if (!Array.isArray(cells)) return '';
    const labels = Array.isArray(local.colLabels) ? local.colLabels : [];
    return cells
      .slice(1)
      .map((cell, column) => {
        const text = entriesToPlainText([cell as Entry], locale).trim();
        const label = labels[column + 1];
        return typeof label === 'string'
          ? `${entriesToPlainText([label], locale)}: ${text}`
          : text;
      })
      .join('\n');
  }
  return '';
}

export function lineageNotes(
  english: Entry[] | undefined,
  localized: Entry[] | undefined,
  name: string,
  locale: Locale,
): string {
  if (!name) return '';
  return (
    rowNotes(english, localized, name.split(' / ')[0]!, locale) ||
    optionNotes(english, localized, TRAIT_OF_LINEAGE[name] ?? name, locale)
  );
}
