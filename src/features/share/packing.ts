import { loadLocalizedItems } from '@/data/compendium/overlay';
import type {
  CompendiumEntryBase,
  FeatEntry,
  ItemEntry,
  OptionalFeatureEntry,
  SpellEntry,
} from '@/data/compendium/types';
import { itemRow, spellRow, variantRow } from '@/features/character/compendiumRows';
import { uid, type InventoryItem } from '@/features/character/model';
import { getCategory } from '@/features/compendium/categories';
import { noteText } from '@/features/compendium/plainText';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, type Locale } from '@/i18n/locales';

export const PACKED_KEYS = [
  'name',
  'notes',
  'source',
  'level',
  'quantity',
  'itemId',
  'spellId',
  'prepared',
  'concentration',
  'extra',
  'ability',
  'grants',
  'featId',
  'optionId',
  'optionalFeatureId',
  'boonId',
  'equipped',
  'weapon',
  'damage',
  'damageType',
  'ranged',
  'finesse',
  'proficient',
  'range',
  'properties',
  'mastery',
  'versatile',
  'codes',
  'category',
  'weight',
  'rules',
  'baseItemId',
  'armorType',
  'baseAc',
  'attunement',
  'attuned',
  'containerId',
  'container',
  'weightless',
  'consumable',
  'charges',
  'max',
  'used',
  'reset',
  'regain',
  'bonuses',
  'bonusWhen',
  'saveAbility',
  'spellClasses',
  'abilityBonuses',
  'value',
  'set',
  'strength',
  'stealth',
  'className',
  'subclass',
  'multiclass',
  'species',
  'background',
  'portrait',
  'accent',
  'backdrop',
  'role',
  'folder',
  'tags',
  'abilities',
  'str',
  'dex',
  'con',
  'int',
  'wis',
  'cha',
  'savingThrowProficiencies',
  'skillProficiencies',
  'skillExpertise',
  'proficiencyBonusOverride',
  'ac',
  'acOverride',
  'unarmoredDefense',
  'base',
  'allowShield',
  'overArmor',
  'initiativeOverride',
  'speed',
  'walk',
  'swim',
  'climb',
  'fly',
  'hp',
  'current',
  'temp',
  'maxBonus',
  'featureBonus',
  'featureSources',
  'hitDice',
  'hitDiceUsed',
  'deathSaves',
  'successes',
  'failures',
  'inspiration',
  'xp',
  'spellcastingAbility',
  'casting',
  'classId',
  'edition',
  'spellSlots',
  'longRestMax',
  'usedLongRest',
  'shortRestMax',
  'usedShortRest',
  'spells',
  'autoSyncFeatures',
  'syncSignature',
  'manualFields',
  'currency',
  'cp',
  'sp',
  'ep',
  'gp',
  'pp',
  'actions',
  'inventory',
  'features',
  'weaponProficiencies',
  'armorProficiencies',
  'toolProficiencies',
  'languages',
  'defenses',
  'conditions',
  'conditionIds',
  'exhaustion',
  'effects',
  'active',
  'modifiers',
  'target',
  'scope',
  'bonus',
  'dice',
  'roll',
  'resources',
  'key',
  'companions',
  'kind',
  'monsterId',
  'hpCurrent',
  'hpMax',
  'initiativeBonus',
  'activeForm',
  'downtime',
  'days',
  'done',
  'cost',
  'added',
  'contentLocale',
  'circleLand',
  'skillAbility',
  'skills',
  'cantrips',
  'masteries',
  'tools',
  'toolChoice',
  'armor',
  'weapons',
  'weaponNames',
  'saves',
  'walkSpeed',
  'when',
  'initiative',
  'proficiency',
  'halfProficiency',
  'unarmed',
  'die',
  'monk',
  'resist',
  'sturdy',
  'powerful',
  'acBonus',
  'ref',
  'drop',
  'more',
  'locale',
  'classes',
  'price',
  'group',
  'rarity',
  'school',
  'lines',
  'keeper',
  'trait',
  'description',
  'settings',
  'settlement',
  'theme',
  'prices',
  'tavern',
  'patrons',
  'rumors',
  'entertainment',
  'original',
  'cr',
  'lairXp',
  'initiativeMode',
  'combat',
  'legendary',
  'legendaryLair',
  'resistance',
  'resistanceLair',
  'lairActions',
  'count',
  'inLair',
  'party',
  'monsters',
  'rows',
  'text',
  'linked',
  'levels',
  'subclasses',
  'modifier',
  'bonusCantrips',
  'hiddenGranted',
  'slotsUsed',
  'pactUsed',
  'slotBonus',
  'pactBonus',
  'lucky',
  'attacks',
  'riders',
  'mode',
  'critMin',
  'critExtra',
  'miss',
  'dc',
  'half',
  'targets',
  'rule',
  'size',
  'creatureType',
  'alignment',
  'acNote',
  'vulnerabilities',
  'resistances',
  'immunities',
  'conditionImmunities',
  'senses',
  'hpExtra',
  'legendaryUses',
  'sections',
  'traits',
  'bonusActions',
  'reactions',
  'legendaryActions',
  'calc',
  'dpr',
  'attack',
  'saveDc',
  'useSave',
  'defense',
  'flying',
  'magicResistance',
  'legendaryResistance',
  'color',
  'leader',
  'goal',
  'standing',
  'renown',
  'ranks',
  'members',
  'note',
  'clocks',
  'segments',
  'filled',
  'log',
  'date',
  'at',
  'ratings',
  'custom',
  'label',
  'location',
  'status',
  'attitude',
  'appearance',
  'voice',
  'personality',
  'motivation',
  'secret',
  'statblock',
  'statblockName',
  'meetings',
  'coins',
  'items',
  'time',
  'hours',
  'title',
  'campaign',
  'place',
  'plan',
  'recap',
  'sources',
  'extras',
  'extraCategories',
  'blocked',
  'ownNames',
  'unarmored',
  'saveBonus',
  'optionalFeatures',
] as const;

const CODES = new Map<string, string>(
  PACKED_KEYS.map((key, index) => [key, index.toString(36)]),
);

export type Row = Record<string, unknown>;

function mapKeys(value: unknown, rename: (key: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => mapKeys(item, rename));
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [rename(key), mapKeys(item, rename)]),
  );
}

const packKey = (key: string) => CODES.get(key) ?? `_${key}`;

function unpackKey(code: string): string {
  if (code.startsWith('_')) return code.slice(1);
  const key = PACKED_KEYS[parseInt(code, 36)];
  if (key === undefined) throw new Error('share-key');
  return key;
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const without = (row: object, fields: ReadonlySet<string>): Row =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !fields.has(key)));

export const position = (
  rows: readonly { id: string }[],
  id: string | null | undefined,
) => {
  const index = rows.findIndex((row) => row.id === id);
  return index < 0 ? undefined : index;
};

const REFERENCE_CATEGORIES = ['items', 'spells', 'feats', 'optionalfeatures'] as const;

export interface ShareCatalog {
  locale: Locale;
  items: ReadonlyMap<string, ItemEntry>;
  spells: ReadonlyMap<string, SpellEntry>;
  feats: ReadonlyMap<string, FeatEntry>;
  optionalfeatures: ReadonlyMap<string, OptionalFeatureEntry>;
}

export async function loadShareCatalog(
  locale: Locale,
  categories: readonly (typeof REFERENCE_CATEGORIES)[number][] = REFERENCE_CATEGORIES,
): Promise<ShareCatalog> {
  const lists = await Promise.all(
    categories.map((id) =>
      loadLocalizedItems<CompendiumEntryBase>(id, getCategory(id)!.load, locale),
    ),
  );
  return {
    locale,
    ...Object.fromEntries(
      categories.map((id, index) => [
        id,
        new Map(lists[index]!.map((entry) => [entry.id, entry])),
      ]),
    ),
  } as unknown as ShareCatalog;
}

export const contentLocale = (value: unknown): Locale =>
  SUPPORTED_LOCALES.find(({ code }) => code === value)?.code ?? DEFAULT_LOCALE;

const OPTION_MARK = '+';
const VARIANT_MARK = '+';

export interface Reference {
  id: (row: Row) => string | undefined;
  base: (catalog: ShareCatalog, id: string, proficiencies: string) => Row | undefined;
  unknown: (id: string) => Row;
}

export const REFERENCES: Record<'inventory' | 'spells' | 'features', Reference> = {
  inventory: {
    id: ({ itemId, baseItemId }) =>
      itemId === undefined
        ? undefined
        : [itemId, baseItemId].filter(Boolean).join(VARIANT_MARK),
    base: ({ items }, ref, proficiencies) => {
      const [id, baseId] = ref.split(VARIANT_MARK) as [string, string?];
      const entry = items.get(id);
      const base = baseId === undefined ? undefined : items.get(baseId);
      if (!entry || (baseId !== undefined && !base)) return undefined;
      const row = itemRow(entry, 1, proficiencies);
      return { ...(base ? variantRow(row, itemRow(base, 1, proficiencies)) : row) };
    },
    unknown: (ref) => {
      const [itemId, baseItemId] = ref.split(VARIANT_MARK) as [string, string?];
      return {
        name: itemId,
        notes: '',
        quantity: 1,
        itemId,
        ...(baseItemId === undefined ? {} : { baseItemId }),
      };
    },
  },
  spells: {
    id: (row) => row.spellId as string | undefined,
    base: ({ spells }, id) => {
      const entry = spells.get(id);
      if (!entry) return undefined;
      const { concentration, ...row } = spellRow(entry);
      return { ...row, prepared: true, ...(concentration ? { concentration } : {}) };
    },
    unknown: (spellId) => ({ name: spellId, level: 0, prepared: true, spellId }),
  },
  features: {
    id: (row) =>
      row.optionalFeatureId === undefined
        ? (row.featId as string | undefined)
        : `${OPTION_MARK}${String(row.optionalFeatureId)}`,
    base: ({ feats, optionalfeatures, locale }, id) => {
      const option = id.startsWith(OPTION_MARK) ? id.slice(1) : undefined;
      const entry = option === undefined ? feats.get(id) : optionalfeatures.get(option);
      return (
        entry && {
          name: entry.name,
          notes: noteText(entry.entries, locale),
          ...(option === undefined ? { featId: id } : { optionalFeatureId: option }),
        }
      );
    },
    unknown: (id) => ({
      name: id.replace(OPTION_MARK, ''),
      notes: '',
      ...(id.startsWith(OPTION_MARK)
        ? { optionalFeatureId: id.slice(1) }
        : { featId: id }),
    }),
  },
};

export function packRow(row: Row, ref: string, base: Row): Row {
  const packed: Row = { ref };
  for (const [key, value] of Object.entries(row)) {
    const known = base[key];
    if (value === undefined || same(value, known)) continue;
    if (key === 'notes' && known && (value as string).startsWith(known as string))
      packed.more = (value as string).slice((known as string).length);
    else packed[key] = value;
  }
  const drop = Object.keys(base).filter((key) => row[key] === undefined);
  return drop.length ? { ...packed, drop } : packed;
}

export function unpackRow(packed: Row, base: Row): Row {
  const { drop, more, ...row } = packed;
  delete row.ref;
  return without(
    {
      ...base,
      ...row,
      ...(more === undefined ? {} : { notes: `${String(base.notes)}${String(more)}` }),
    },
    new Set(drop as string[] | undefined),
  );
}

export function linkContainers(rows: readonly Row[]): Row[] {
  const items = rows as unknown as InventoryItem[];
  return items.map((item) => ({
    ...item,
    containerId: position(items, item.containerId),
  }));
}

export function restoreContainers(rows: readonly Row[]): Row[] {
  const items = rows.map((row): Row => ({ ...row, id: uid() }));
  return items.map((item) =>
    item.containerId === undefined
      ? item
      : { ...item, containerId: items[item.containerId as number]?.id },
  );
}

export const packKeys = (value: unknown) => mapKeys(value, packKey);
export const unpackKeys = (value: unknown) => mapKeys(value, unpackKey) as Row;
